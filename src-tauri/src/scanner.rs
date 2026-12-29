use std::collections::{HashMap, HashSet};
use std::ffi::CString;
use std::fs;
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::time::{Instant, SystemTime};

/// 全局扫描取消信号（用户点击方案 B 进度弹窗中的「取消扫描」时立刻中止当前遍历）
static SCAN_CANCELLED: AtomicBool = AtomicBool::new(false);

pub fn request_cancel_scan() {
    SCAN_CANCELLED.store(true, Ordering::SeqCst);
}

pub fn reset_cancel_scan() {
    SCAN_CANCELLED.store(false, Ordering::SeqCst);
}

#[inline]
pub fn is_scan_cancelled() -> bool {
    SCAN_CANCELLED.load(Ordering::Relaxed)
}

use jwalk::{Parallelism, WalkDir};
use rayon::prelude::*;
use tauri::{AppHandle, Emitter};

use crate::models::{
    ChildEntry, DiskVolume, EntrySource, RiskLevel, ScanCategory, ScanEntry, ScanProgressEvent,
    ScanReport,
};
use crate::rules::{
    builtin_rules, classify_arbitrary_path, is_hard_protected, to_display_path, user_home,
};

/// macOS APFS 云端占位文件标志 (SF_DATALESS = 0x40000000)
#[cfg(target_os = "macos")]
const SF_DATALESS: u32 = 0x4000_0000;

/// 单目录扫描结果（单遍遍历同时汇总总大小与一级子项大小，避免重复 I/O 与 Rayon 嵌套死锁）
pub struct PathMeasure {
    pub size_bytes: u64,
    pub file_count: u64,
    pub cloud_skipped: u64,
    pub last_modified_days: Option<u64>,
    pub top_children: Vec<ChildEntry>,
}

/// 精确获取单个文件的 APFS 物理块占用大小（并识别 iCloud 云端占位文件不触发下载）
fn file_physical_size(meta: &fs::Metadata) -> (u64, bool) {
    if !meta.is_file() {
        return (0, false);
    }

    #[cfg(target_os = "macos")]
    {
        use std::os::macos::fs::MetadataExt as MacMetadataExt;
        if (meta.st_flags() & SF_DATALESS) != 0 {
            return (0, true);
        }
    }

    let blocks = meta.blocks();
    let logical = meta.size();
    // 物理块为 0 但逻辑大小 > 0，极大概率为云盘占位文件或全稀疏空洞
    if blocks == 0 && logical > 0 {
        return (0, true);
    }
    (blocks.saturating_mul(512), false)
}

/// 计算距离最近修改的天数
fn days_since_modified(meta: &fs::Metadata) -> Option<u64> {
    let modified = meta.modified().ok()?;
    let elapsed = SystemTime::now().duration_since(modified).ok()?;
    Some(elapsed.as_secs() / 86_400)
}

/// 将天数格式化为易读中文标签
pub fn format_last_used(days: Option<u64>) -> String {
    match days {
        None => "未知".to_string(),
        Some(0) => "今天".to_string(),
        Some(1) => "昨天".to_string(),
        Some(d) if d < 30 => format!("{} 天前", d),
        Some(d) if d < 365 => format!("{} 个月前", d / 30),
        Some(d) => format!("{:.1} 年前", d as f64 / 365.0),
    }
}

/// 单遍串行统计目录的 APFS 物理体积 + 一级子项聚合（关键：内部使用 Parallelism::Serial，外层可安全并发，零 Rayon 死锁）
pub fn measure_path_with_children(
    path: &Path,
    child_limit: usize,
    default_risk: RiskLevel,
) -> PathMeasure {
    let meta = match fs::symlink_metadata(path) {
        Ok(m) => m,
        Err(_) => {
            return PathMeasure {
                size_bytes: 0,
                file_count: 0,
                cloud_skipped: 0,
                last_modified_days: None,
                top_children: Vec::new(),
            };
        }
    };

    let root_days = days_since_modified(&meta);

    if meta.is_file() {
        let (sz, is_cloud) = file_physical_size(&meta);
        return PathMeasure {
            size_bytes: sz,
            file_count: 1,
            cloud_skipped: if is_cloud { 1 } else { 0 },
            last_modified_days: root_days,
            top_children: Vec::new(),
        };
    }

    if !meta.is_dir() {
        return PathMeasure {
            size_bytes: 0,
            file_count: 0,
            cloud_skipped: 0,
            last_modified_days: root_days,
            top_children: Vec::new(),
        };
    }

    let mut total_bytes: u64 = 0;
    let mut file_count: u64 = 0;
    let mut cloud_skipped: u64 = 0;
    let mut latest_days: Option<u64> = root_days;
    let mut seen_inodes: HashSet<(u64, u64)> = HashSet::new();

    // 按一级直接子项聚合体积：(name) -> (path, is_dir, size_bytes, latest_days)
    let mut child_agg: HashMap<String, (PathBuf, bool, u64, Option<u64>)> = HashMap::new();

    // 关键修复：必须使用 Parallelism::Serial，绝不在外层 rayon::par_iter 中再次向全局 Rayon 线程池提交任务！
    let mut tick: u64 = 0;
    for entry in WalkDir::new(path)
        .parallelism(Parallelism::Serial)
        .follow_links(false)
        .skip_hidden(false)
        .into_iter()
        .flatten()
    {
        tick += 1;
        if tick % 512 == 0 && is_scan_cancelled() {
            break;
        }
        if entry.depth == 0 || entry.file_type().is_symlink() {
            continue;
        }

        let entry_path = entry.path();

        // 计算归属的一级直接子项名称
        let top_name = if child_limit > 0 {
            entry_path
                .strip_prefix(path)
                .ok()
                .and_then(|rel| rel.components().next())
                .map(|c| c.as_os_str().to_string_lossy().to_string())
        } else {
            None
        };

        if entry.depth == 1 {
            if let Some(ref name) = top_name {
                let is_dir = entry.file_type().is_dir();
                let d = entry.metadata().ok().and_then(|m| days_since_modified(&m));
                child_agg
                    .entry(name.clone())
                    .or_insert_with(|| (entry_path.clone(), is_dir, 0, d));
            }
        }

        if !entry.file_type().is_file() {
            continue;
        }

        if let Ok(m) = entry.metadata() {
            file_count += 1;
            if m.nlink() > 1 {
                let key = (m.dev(), m.ino());
                if !seen_inodes.insert(key) {
                    continue;
                }
            }
            let (sz, is_cloud) = file_physical_size(&m);
            total_bytes = total_bytes.saturating_add(sz);
            if is_cloud {
                cloud_skipped += 1;
            }
            let d = days_since_modified(&m);
            if let Some(days) = d {
                latest_days = Some(match latest_days {
                    Some(curr) => curr.min(days),
                    None => days,
                });
            }

            if let Some(name) = top_name {
                let agg = child_agg.entry(name.clone()).or_insert_with(|| {
                    let direct_path = path.join(&name);
                    let is_dir = entry.depth > 1;
                    (direct_path, is_dir, 0, d)
                });
                agg.2 = agg.2.saturating_add(sz);
                if let Some(days) = d {
                    agg.3 = Some(match agg.3 {
                        Some(curr) => curr.min(days),
                        None => days,
                    });
                }
            }
        }
    }

    let mut top_children = Vec::new();
    if child_limit > 0 {
        top_children = child_agg
            .into_iter()
            .filter(|(_, (_, _, sz, _))| *sz > 0)
            .map(|(name, (child_path, is_dir, sz, days))| {
                let note = if is_dir {
                    format!("子目录 · 最近活跃：{}", format_last_used(days))
                } else {
                    format!("文件 · 最近活跃：{}", format_last_used(days))
                };
                ChildEntry {
                    name,
                    path: child_path.to_string_lossy().to_string(),
                    size_bytes: sz,
                    is_dir,
                    risk: default_risk.clone(),
                    last_modified_days: days,
                    note,
                }
            })
            .collect();
        top_children.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
        top_children.truncate(child_limit);
    }

    PathMeasure {
        size_bytes: total_bytes,
        file_count,
        cloud_skipped,
        last_modified_days: latest_days,
        top_children,
    }
}

/// 轻量只测大小接口（供 cleaner.rs 统计移至废纸篓释放体积）
pub fn measure_path(path: &Path) -> (u64, u64, u64, Option<u64>) {
    let m = measure_path_with_children(path, 0, RiskLevel::Warn);
    (m.size_bytes, m.file_count, m.cloud_skipped, m.last_modified_days)
}

/// 获取指定目录下体积最大的前 N 个直接子项（供 AI 深度分析补充上下文）
pub fn top_direct_children(dir: &Path, limit: usize, default_risk: RiskLevel) -> Vec<ChildEntry> {
    measure_path_with_children(dir, limit, default_risk).top_children
}

/// 通过 `statvfs` 查询路径所在卷的容量信息
fn stat_volume(mount_point: &Path, name: String, is_root: bool) -> Option<DiskVolume> {
    let c_path = CString::new(mount_point.to_string_lossy().as_bytes()).ok()?;
    let mut stat: libc::statvfs = unsafe { std::mem::zeroed() };
    let ret = unsafe { libc::statvfs(c_path.as_ptr(), &mut stat) };
    if ret != 0 {
        return None;
    }

    let block_size = if stat.f_frsize > 0 {
        stat.f_frsize as u64
    } else {
        stat.f_bsize as u64
    };
    let total_bytes = (stat.f_blocks as u64).saturating_mul(block_size);
    let available_bytes = (stat.f_bavail as u64).saturating_mul(block_size);
    let used_bytes = total_bytes.saturating_sub(available_bytes);

    if total_bytes == 0 {
        return None;
    }

    Some(DiskVolume {
        name,
        mount_point: mount_point.to_string_lossy().to_string(),
        total_bytes,
        used_bytes,
        available_bytes,
        is_root,
    })
}

/// 列出 macOS 主卷与 `/Volumes/*` 外置挂载卷
pub fn list_volumes() -> Vec<DiskVolume> {
    let mut volumes = Vec::new();
    let mut seen_mounts: HashSet<PathBuf> = HashSet::new();

    if let Some(root) = stat_volume(Path::new("/"), "Macintosh HD".to_string(), true) {
        seen_mounts.insert(PathBuf::from("/"));
        volumes.push(root);
    }

    if let Ok(rd) = fs::read_dir("/Volumes") {
        for entry in rd.flatten() {
            let path = entry.path();
            let meta = match fs::symlink_metadata(&path) {
                Ok(m) => m,
                Err(_) => continue,
            };
            if meta.file_type().is_symlink() {
                if let Ok(target) = fs::read_link(&path) {
                    if target == Path::new("/") {
                        if let Some(first) = volumes.first_mut() {
                            if let Some(n) = path.file_name() {
                                first.name = n.to_string_lossy().to_string();
                            }
                        }
                        continue;
                    }
                }
                continue;
            }
            if !meta.is_dir() || !seen_mounts.insert(path.clone()) {
                continue;
            }
            let name = path
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "外置卷".to_string());
            if let Some(vol) = stat_volume(&path, name, false) {
                volumes.push(vol);
            }
        }
    }

    volumes
}

/// 检测是否已拥有 macOS「完全磁盘访问权限 (Full Disk Access)」
pub fn check_full_disk_access() -> bool {
    let home = user_home();
    let probes = [
        home.join("Library/Safari"),
        home.join("Library/Mail"),
        home.join("Library/Messages"),
    ];
    for probe in probes {
        if probe.exists() {
            return fs::read_dir(&probe).is_ok();
        }
    }
    true
}

/// 列出 APFS 本地时间机器快照（只读诊断，不执行删除）
pub fn list_local_snapshots() -> Vec<String> {
    let output = Command::new("tmutil")
        .args(["listlocalsnapshots", "/"])
        .output();
    match output {
        Ok(out) if out.status.success() => String::from_utf8_lossy(&out.stdout)
            .lines()
            .map(str::trim)
            .filter(|l| l.starts_with("com.apple."))
            .map(ToString::to_string)
            .collect(),
        _ => Vec::new(),
    }
}

/// 扫描下载目录中的 `.dmg` / `.pkg` / `.xip` 过期安装包
fn scan_downloads_installers(home: &Path) -> Option<ScanEntry> {
    let downloads = home.join("Downloads");
    let rd = fs::read_dir(&downloads).ok()?;
    let mut children = Vec::new();
    let mut total_bytes: u64 = 0;
    let mut latest_days: Option<u64> = None;

    for entry in rd.flatten() {
        let p = entry.path();
        let ext = p
            .extension()
            .map(|s| s.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        if !matches!(ext.as_str(), "dmg" | "pkg" | "xip") {
            continue;
        }
        let meta = match fs::symlink_metadata(&p) {
            Ok(m) if m.is_file() => m,
            _ => continue,
        };
        let (sz, _) = file_physical_size(&meta);
        if sz == 0 {
            continue;
        }
        let days = days_since_modified(&meta);
        total_bytes = total_bytes.saturating_add(sz);
        if let Some(d) = days {
            latest_days = Some(match latest_days {
                Some(curr) => curr.min(d),
                None => d,
            });
        }
        let name = p
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default();
        children.push(ChildEntry {
            name,
            path: p.to_string_lossy().to_string(),
            size_bytes: sz,
            is_dir: false,
            risk: RiskLevel::Safe,
            last_modified_days: days,
            note: format!("下载安装包 · {}", format_last_used(days)),
        });
    }

    if children.is_empty() || total_bytes < 10 * 1024 * 1024 {
        return None;
    }

    children.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    let count = children.len() as u64;

    Some(ScanEntry {
        id: "downloads-installers".to_string(),
        name: format!("下载目录软件安装包 ({} 个 .dmg/.pkg)", count),
        path: downloads.to_string_lossy().to_string(),
        display_path: "~/Downloads/*.{dmg,pkg,xip}".to_string(),
        category: ScanCategory::Junk,
        category_label: "安装包与日志".to_string(),
        size_bytes: total_bytes,
        file_count: count,
        cloud_skipped_count: 0,
        risk: RiskLevel::Safe,
        source: EntrySource::Builtin,
        last_modified_days: latest_days,
        last_used_label: format_last_used(latest_days),
        rebuildable: true,
        summary: "软件安装完成后遗留在「下载」文件夹中的磁盘镜像与安装程序包。".to_string(),
        impact: "完全安全。已安装应用位于 /Applications，可单独删除这些安装包（勾选该项仅删除匹配的安装包文件，不会动其他下载文件）。".to_string(),
        suggested_command: None,
        is_dir: false,
        can_delete: true,
        children,
        ai_verdict: None,
    })
}

/// 扫描常见代码工作区下超过指定天数未修改的休眠 `node_modules` / `target`
fn scan_stale_dev_artifacts(home: &Path, stale_days: u64) -> Vec<ScanEntry> {
    let candidate_roots = [
        home.join("Projects"),
        home.join("projects"),
        home.join("Code"),
        home.join("code"),
        home.join("Work"),
        home.join("work"),
        home.join("Developer"),
        home.join("Workspace"),
    ];

    let mut found_dirs: Vec<PathBuf> = Vec::new();

    for root in candidate_roots.iter().filter(|p| p.is_dir()) {
        for entry in WalkDir::new(root)
            .parallelism(Parallelism::Serial)
            .max_depth(3)
            .follow_links(false)
            .into_iter()
            .flatten()
        {
            if !entry.file_type().is_dir() {
                continue;
            }
            let name = entry.file_name().to_string_lossy();
            if name == "node_modules" || name == "target" || name == ".venv" {
                found_dirs.push(entry.path());
            }
        }
    }

    found_dirs
        .par_iter()
        .filter_map(|dir| {
            let m = measure_path_with_children(dir, 6, RiskLevel::Warn);
            if m.size_bytes < 80 * 1024 * 1024 {
                return None;
            }
            let artifact_name = dir.file_name()?.to_string_lossy().to_string();
            let project_name = dir
                .parent()
                .and_then(|p| p.file_name())
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| "未知项目".to_string());
            let is_stale = m.last_modified_days.unwrap_or(0) >= stale_days;
            let risk = if is_stale { RiskLevel::Safe } else { RiskLevel::Warn };

            Some(ScanEntry {
                id: format!("dev-artifact-{}", uuid::Uuid::new_v4()),
                name: format!("{} / {}", project_name, artifact_name),
                path: dir.to_string_lossy().to_string(),
                display_path: to_display_path(dir, home),
                category: ScanCategory::Dev,
                category_label: "开发者构建".to_string(),
                size_bytes: m.size_bytes,
                file_count: m.file_count,
                cloud_skipped_count: m.cloud_skipped,
                risk,
                source: EntrySource::Builtin,
                last_modified_days: m.last_modified_days,
                last_used_label: format_last_used(m.last_modified_days),
                rebuildable: true,
                summary: format!(
                    "项目「{}」下的 {} 编译/依赖目录（{}）。",
                    project_name,
                    artifact_name,
                    if is_stale {
                        format!("已休眠超 {} 天", stale_days)
                    } else {
                        "近期活跃项目".to_string()
                    }
                ),
                impact: "不影响 git 源代码与配置。移至废纸篓后，若日后恢复开发只需重新执行依赖安装或编译即可恢复。".to_string(),
                suggested_command: None,
                is_dir: true,
                can_delete: true,
                children: m.top_children,
                ai_verdict: None,
            })
        })
        .collect()
}

/// 探测 `~/Library/Application Support` 中未命中内置规则的大型第三方应用目录（纯本地磁盘扫描，无需 API Key）
fn scan_unknown_app_support(
    app: Option<&AppHandle>,
    home: &Path,
    min_bytes: u64,
    known_paths: &HashSet<PathBuf>,
    base_found_bytes: u64,
) -> Vec<ScanEntry> {
    let app_support = home.join("Library/Application Support");
    let rd = match fs::read_dir(&app_support) {
        Ok(r) => r,
        Err(_) => return Vec::new(),
    };

    // 跳过系统核心、虚拟云盘挂载或易卡顿目录
    let skip_names = [
        "Apple",
        "CloudDocs",
        "FileProvider",
        "MobileSync",
        "com.apple.TCC",
        "com.apple.sharedfilelist",
        "Knowledge",
        "AddressBook",
        "CallHistoryDB",
        "Dock",
    ];

    let dirs: Vec<PathBuf> = rd
        .flatten()
        .map(|e| e.path())
        .filter(|p| {
            let meta = match fs::symlink_metadata(p) {
                Ok(m) => m,
                Err(_) => return false,
            };
            if meta.file_type().is_symlink() || !meta.is_dir() {
                return false;
            }
            if known_paths.contains(p) {
                return false;
            }
            let name = p
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default();
            !skip_names.contains(&name.as_str())
        })
        .collect();

    let total_dirs = dirs.len().max(1);
    let done_counter = AtomicUsize::new(0);
    let found_counter = AtomicU64::new(base_found_bytes);

    let mut entries: Vec<ScanEntry> = dirs
        .par_iter()
        .filter_map(|p| {
            if is_scan_cancelled() {
                return None;
            }
            let name = p.file_name()?.to_string_lossy().to_string();
            let m = measure_path_with_children(p, 8, RiskLevel::Warn);
            let done = done_counter.fetch_add(1, Ordering::Relaxed) + 1;
            let total_found = if m.size_bytes >= min_bytes {
                found_counter.fetch_add(m.size_bytes, Ordering::Relaxed) + m.size_bytes
            } else {
                found_counter.load(Ordering::Relaxed)
            };

            // 每完成若干目录推送实时进度，确保 UI 始终流畅反馈
            if let Some(handle) = app {
                if done == 1 || done % 4 == 0 || done == total_dirs {
                    let _ = handle.emit(
                        "scan-progress",
                        ScanProgressEvent {
                            phase: "unknown".to_string(),
                            current_target: format!(
                                "正在本地扫描应用数据 ({}/{})：{}",
                                done, total_dirs, name
                            ),
                            completed: done,
                            total: total_dirs,
                            found_bytes: total_found,
                        },
                    );
                }
            }

            if m.size_bytes < min_bytes {
                return None;
            }

            Some(ScanEntry {
                id: format!("unknown-appsup-{}", name.to_lowercase().replace(' ', "-")),
                name: format!("应用数据 · {}", name),
                path: p.to_string_lossy().to_string(),
                display_path: to_display_path(p, home),
                category: ScanCategory::App,
                category_label: "第三方应用数据".to_string(),
                size_bytes: m.size_bytes,
                file_count: m.file_count,
                cloud_skipped_count: m.cloud_skipped,
                risk: RiskLevel::Warn,
                source: EntrySource::Unknown,
                last_modified_days: m.last_modified_days,
                last_used_label: format_last_used(m.last_modified_days),
                rebuildable: false,
                summary: format!("位于 Application Support 下的第三方应用数据目录「{}」（未命中内置快捷规则）。", name),
                impact: "可能包含该软件的离线缓存、插件或已卸载残留。可直接下钻查看内部文件，或按需使用「AI 深度分析」辅助研判。".to_string(),
                suggested_command: None,
                is_dir: true,
                can_delete: !is_hard_protected(p, home),
                children: m.top_children,
                ai_verdict: None,
            })
        })
        .collect();

    entries.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    entries.truncate(15);
    entries
}

/// 兜底扫描用户主目录 `~/` 下一级非保护大目录及点目录（解决 `~/swift-download/`、`~/.local`、`~/.nvm` 等漏扫盲区）
fn scan_unknown_home_dirs(
    app: Option<&AppHandle>,
    home: &Path,
    min_bytes: u64,
    known_paths: &HashSet<PathBuf>,
    base_found_bytes: u64,
) -> Vec<ScanEntry> {
    let rd = match fs::read_dir(home) {
        Ok(r) => r,
        Err(_) => return Vec::new(),
    };

    // 跳过系统/个人保护根目录、已单独处理的目录，以及易导致重复统计或跨盘挂载的目录
    let skip_names = [
        "Library",
        "Desktop",
        "Documents",
        "Downloads",
        "Pictures",
        "Movies",
        "Music",
        "Public",
        "Applications",
        "Applications (Parallels)",
        "Parallels",
        ".Trash",
        ".ssh",
        ".gnupg",
        ".aws",
        ".mounty",
    ];

    // 收集所有已被内置规则精确覆盖的路径的「主目录一级根名」（如 `.gradle/caches` -> `.gradle`），避免整目录重复计入
    let covered_top_names: HashSet<String> = known_paths
        .iter()
        .filter_map(|p| {
            let rel = p.strip_prefix(home).ok()?;
            let first = rel.components().next()?;
            Some(first.as_os_str().to_string_lossy().to_string())
        })
        .collect();

    let dirs: Vec<PathBuf> = rd
        .flatten()
        .map(|e| e.path())
        .filter(|p| {
            let meta = match fs::symlink_metadata(p) {
                Ok(m) => m,
                Err(_) => return false,
            };
            // 严格跳过软链接，防止把外置硬盘（如 /Volumes/...）误扫入主盘容量
            if meta.file_type().is_symlink() || !meta.is_dir() {
                return false;
            }
            if known_paths.contains(p) {
                return false;
            }
            let name = p
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_default();
            if skip_names.contains(&name.as_str()) || covered_top_names.contains(&name) {
                return false;
            }
            true
        })
        .collect();

    let total_dirs = dirs.len().max(1);
    let done_counter = AtomicUsize::new(0);
    let found_counter = AtomicU64::new(base_found_bytes);

    let mut entries: Vec<ScanEntry> = dirs
        .par_iter()
        .filter_map(|p| {
            if is_scan_cancelled() {
                return None;
            }
            let name = p.file_name()?.to_string_lossy().to_string();
            let m = measure_path_with_children(p, 8, RiskLevel::Warn);
            let done = done_counter.fetch_add(1, Ordering::Relaxed) + 1;
            let total_found = if m.size_bytes >= min_bytes {
                found_counter.fetch_add(m.size_bytes, Ordering::Relaxed) + m.size_bytes
            } else {
                found_counter.load(Ordering::Relaxed)
            };

            if let Some(handle) = app {
                if done == 1 || done % 4 == 0 || done == total_dirs {
                    let _ = handle.emit(
                        "scan-progress",
                        ScanProgressEvent {
                            phase: "home-unknown".to_string(),
                            current_target: format!(
                                "正在扫描主目录大项 ({}/{})：~/{}",
                                done, total_dirs, name
                            ),
                            completed: done,
                            total: total_dirs,
                            found_bytes: total_found,
                        },
                    );
                }
            }

            if m.size_bytes < min_bytes {
                return None;
            }

            let is_dot = name.starts_with('.');
            Some(ScanEntry {
                id: format!("unknown-home-{}", name.to_lowercase().replace(' ', "-")),
                name: format!("主目录{} · {}", if is_dot { "隐藏项" } else { "目录" }, name),
                path: p.to_string_lossy().to_string(),
                display_path: to_display_path(p, home),
                category: if is_dot { ScanCategory::Dev } else { ScanCategory::Large },
                category_label: "主目录大项".to_string(),
                size_bytes: m.size_bytes,
                file_count: m.file_count,
                cloud_skipped_count: m.cloud_skipped,
                risk: RiskLevel::Warn,
                source: EntrySource::Unknown,
                last_modified_days: m.last_modified_days,
                last_used_label: format_last_used(m.last_modified_days),
                rebuildable: false,
                summary: format!(
                    "位于用户主目录下的{}「~/{}」（未命中内置规则，常见于临时下载、本地工具链或独立项目目录）。",
                    if is_dot { "隐藏配置/工具链目录" } else { "文件夹" },
                    name
                ),
                impact: "请先确认用途或下钻查看子项；也可点击「AI 深度分析」判断能否安全移至废纸篓。".to_string(),
                suggested_command: None,
                is_dir: true,
                can_delete: !is_hard_protected(p, home),
                children: m.top_children,
                ai_verdict: None,
            })
        })
        .collect();

    entries.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    entries.truncate(20);
    entries
}

/// 核心纯本地智能扫描逻辑（可被 Tauri 命令和单元测试共用，完全不依赖 API Key）
pub fn run_smart_scan_core(
    app: Option<&AppHandle>,
    min_unknown_mb: u64,
    stale_project_days: u64,
) -> ScanReport {
    reset_cancel_scan();
    let start = Instant::now();
    let home = user_home();
    let rules = builtin_rules();
    let total_rules = rules.len();

    if let Some(handle) = app {
        let _ = handle.emit(
            "scan-progress",
            ScanProgressEvent {
                phase: "builtin".to_string(),
                current_target: "正在并发扫描本地系统缓存、开发者产物与 AI 模型目录...".to_string(),
                completed: 0,
                total: total_rules,
                found_bytes: 0,
            },
        );
    }

    let known_paths: HashSet<PathBuf> = rules.iter().map(|r| home.join(r.rel_path)).collect();
    let done_rules = AtomicUsize::new(0);
    let found_rules_bytes = AtomicU64::new(0);

    // 1. 并发单遍扫描所有内置规则目录（内部 Serial 遍历，零死锁）
    let mut entries: Vec<ScanEntry> = rules
        .par_iter()
        .filter_map(|rule| {
            if is_scan_cancelled() {
                return None;
            }
            let full_path = home.join(rule.rel_path);
            let done = done_rules.fetch_add(1, Ordering::Relaxed) + 1;
            if !full_path.exists() {
                return None;
            }
            let m = measure_path_with_children(&full_path, 8, rule.risk.clone());
            let acc_bytes = if m.size_bytes >= 5 * 1024 * 1024 {
                found_rules_bytes.fetch_add(m.size_bytes, Ordering::Relaxed) + m.size_bytes
            } else {
                found_rules_bytes.load(Ordering::Relaxed)
            };

            if let Some(handle) = app {
                let _ = handle.emit(
                    "scan-progress",
                    ScanProgressEvent {
                        phase: "builtin".to_string(),
                        current_target: format!("正在扫描 ({}/{})：{}", done, total_rules, rule.name),
                        completed: done,
                        total: total_rules,
                        found_bytes: acc_bytes,
                    },
                );
            }

            if m.size_bytes < 5 * 1024 * 1024 {
                return None;
            }

            let can_delete = !is_hard_protected(&full_path, &home)
                && rule.id != "docker-data"
                && rule.id != "wechat-container"
                && rule.id != "trash-bin";

            Some(ScanEntry {
                id: rule.id.to_string(),
                name: rule.name.to_string(),
                path: full_path.to_string_lossy().to_string(),
                display_path: to_display_path(&full_path, &home),
                category: rule.category.clone(),
                category_label: rule.category_label.to_string(),
                size_bytes: m.size_bytes,
                file_count: m.file_count,
                cloud_skipped_count: m.cloud_skipped,
                risk: rule.risk.clone(),
                source: EntrySource::Builtin,
                last_modified_days: m.last_modified_days,
                last_used_label: format_last_used(m.last_modified_days),
                rebuildable: rule.rebuildable,
                summary: rule.summary.to_string(),
                impact: rule.impact.to_string(),
                suggested_command: rule.suggested_command.map(ToString::to_string),
                is_dir: true,
                can_delete,
                children: m.top_children,
                ai_verdict: None,
            })
        })
        .collect();

    let found_so_far: u64 = entries.iter().map(|e| e.size_bytes).sum();
    if let Some(handle) = app {
        let _ = handle.emit(
            "scan-progress",
            ScanProgressEvent {
                phase: "installers".to_string(),
                current_target: "正在排查下载目录安装包与休眠工程构建产物...".to_string(),
                completed: total_rules,
                total: total_rules + 2,
                found_bytes: found_so_far,
            },
        );
    }

    // 2. 扫描下载目录安装包
    if let Some(installers) = scan_downloads_installers(&home) {
        entries.push(installers);
    }

    // 3. 扫描休眠工程构建产物
    let dev_artifacts = scan_stale_dev_artifacts(&home, stale_project_days);
    entries.extend(dev_artifacts);

    // 4. 探测未知 Application Support 大目录（纯本地扫描，绝不调用外部 API）
    let found_before_unknown: u64 = entries.iter().map(|e| e.size_bytes).sum();
    let min_bytes = min_unknown_mb.max(30) * 1024 * 1024;
    let unknown_entries =
        scan_unknown_app_support(app, &home, min_bytes, &known_paths, found_before_unknown);
    entries.extend(unknown_entries);

    // 5. 兜底扫描主目录 `~/` 下一级非保护大目录及点目录（如 ~/swift-download、~/.local、~/.nvm 等）
    let found_before_home: u64 = entries.iter().map(|e| e.size_bytes).sum();
    let home_unknown_entries =
        scan_unknown_home_dirs(app, &home, min_bytes, &known_paths, found_before_home);
    entries.extend(home_unknown_entries);

    // 精确去重：swiftpm-cache 位于 ~/Library/Caches 下，从 user-caches 扣除其大小以免总额虚报
    if let Some((swiftpm_bytes, swiftpm_files)) = entries
        .iter()
        .find(|e| e.id == "swiftpm-cache")
        .map(|e| (e.size_bytes, e.file_count))
    {
        if let Some(caches) = entries.iter_mut().find(|e| e.id == "user-caches") {
            caches.size_bytes = caches.size_bytes.saturating_sub(swiftpm_bytes);
            caches.file_count = caches.file_count.saturating_sub(swiftpm_files);
            caches.children.retain(|c| c.name != "org.swift.swiftpm");
        }
    }

    // 6. 按物理体积降序排列
    entries.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));

    let scanned_files: u64 = entries.iter().map(|e| e.file_count).sum();
    let cloud_skipped_total: u64 = entries.iter().map(|e| e.cloud_skipped_count).sum();
    let local_snapshots = list_local_snapshots();
    let has_full_disk_access = check_full_disk_access();

    if let Some(handle) = app {
        let _ = handle.emit(
            "scan-progress",
            ScanProgressEvent {
                phase: "done".to_string(),
                current_target: "本地扫描完成".to_string(),
                completed: 1,
                total: 1,
                found_bytes: entries.iter().map(|e| e.size_bytes).sum(),
            },
        );
    }

    ScanReport {
        target_path: home.to_string_lossy().to_string(),
        mode: "smart".to_string(),
        duration_ms: start.elapsed().as_millis() as u64,
        scanned_files,
        cloud_skipped_total,
        has_full_disk_access,
        local_snapshots,
        entries,
    }
}

/// 模式 1：智能全盘安全清理扫描入口
pub fn run_smart_scan(
    app: &AppHandle,
    min_unknown_mb: u64,
    stale_project_days: u64,
) -> ScanReport {
    run_smart_scan_core(Some(app), min_unknown_mb, stale_project_days)
}

/// 模式 2：任意目录深度透视扫描（支持外置盘、项目目录或智能扫描中点击「下钻」）
pub fn run_directory_scan(app: &AppHandle, target_dir: &str) -> Result<ScanReport, String> {
    reset_cancel_scan();
    let start = Instant::now();
    let home = user_home();
    let root = PathBuf::from(target_dir);

    if !root.exists() {
        return Err(format!("目标路径不存在：{}", target_dir));
    }
    if !root.is_dir() {
        return Err(format!("目标路径不是目录：{}", target_dir));
    }

    let rd = fs::read_dir(&root).map_err(|e| format!("无法读取目录（可能缺少权限）：{}", e))?;
    let direct_paths: Vec<PathBuf> = rd
        .flatten()
        .map(|e| e.path())
        .filter(|p| {
            fs::symlink_metadata(p)
                .map(|m| !m.file_type().is_symlink())
                .unwrap_or(false)
        })
        .collect();

    let total = direct_paths.len().max(1);
    let done_counter = AtomicUsize::new(0);
    let found_counter = AtomicU64::new(0);

    let _ = app.emit(
        "scan-progress",
        ScanProgressEvent {
            phase: "directory".to_string(),
            current_target: format!("正在并发统计 {} 下 {} 个条目...", target_dir, direct_paths.len()),
            completed: 0,
            total,
            found_bytes: 0,
        },
    );

    let mut entries: Vec<ScanEntry> = direct_paths
        .par_iter()
        .filter_map(|p| {
            if is_scan_cancelled() {
                return None;
            }
            let meta = fs::symlink_metadata(p).ok()?;
            let is_dir = meta.is_dir();
            let name = p
                .file_name()
                .map(|s| s.to_string_lossy().to_string())
                .unwrap_or_else(|| p.to_string_lossy().to_string());

            let m = measure_path_with_children(p, if is_dir { 6 } else { 0 }, RiskLevel::Warn);
            let done = done_counter.fetch_add(1, Ordering::Relaxed) + 1;
            let total_found = found_counter.fetch_add(m.size_bytes, Ordering::Relaxed) + m.size_bytes;

            if done == 1 || done % 4 == 0 || done == total {
                let _ = app.emit(
                    "scan-progress",
                    ScanProgressEvent {
                        phase: "directory".to_string(),
                        current_target: format!("正在扫描 ({}/{})：{}", done, total, name),
                        completed: done,
                        total,
                        found_bytes: total_found,
                    },
                );
            }

            if m.size_bytes == 0 && m.cloud_skipped == 0 {
                return None;
            }

            let (risk, category, category_label, rebuildable, summary, impact) =
                classify_arbitrary_path(p, &home, m.last_modified_days);
            let can_delete = risk != RiskLevel::Protected && !is_hard_protected(p, &home);

            Some(ScanEntry {
                id: format!("dir-{}", uuid::Uuid::new_v4()),
                name,
                path: p.to_string_lossy().to_string(),
                display_path: to_display_path(p, &home),
                category,
                category_label: category_label.to_string(),
                size_bytes: m.size_bytes,
                file_count: m.file_count,
                cloud_skipped_count: m.cloud_skipped,
                risk,
                source: EntrySource::Custom,
                last_modified_days: m.last_modified_days,
                last_used_label: format_last_used(m.last_modified_days),
                rebuildable,
                summary,
                impact,
                suggested_command: None,
                is_dir,
                can_delete,
                children: m.top_children,
                ai_verdict: None,
            })
        })
        .collect();

    entries.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    let scanned_files: u64 = entries.iter().map(|e| e.file_count).sum();
    let cloud_skipped_total: u64 = entries.iter().map(|e| e.cloud_skipped_count).sum();

    let _ = app.emit(
        "scan-progress",
        ScanProgressEvent {
            phase: "done".to_string(),
            current_target: "目录扫描完成".to_string(),
            completed: total,
            total,
            found_bytes: entries.iter().map(|e| e.size_bytes).sum(),
        },
    );

    Ok(ScanReport {
        target_path: target_dir.to_string(),
        mode: "directory".to_string(),
        duration_ms: start.elapsed().as_millis() as u64,
        scanned_files,
        cloud_skipped_total,
        has_full_disk_access: check_full_disk_access(),
        local_snapshots: Vec::new(),
        entries,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn smart_scan_completes_without_deadlock() {
        let report = run_smart_scan_core(None, 150, 30);
        println!(
            "Smart scan finished in {} ms, entries={}, files={}",
            report.duration_ms,
            report.entries.len(),
            report.scanned_files
        );
        for e in report.entries.iter().take(15) {
            println!(
                "  - [{}] {} ({:.1} MB) -> {}",
                match e.source {
                    EntrySource::Builtin => "builtin",
                    EntrySource::Unknown => "unknown",
                    EntrySource::Ai => "ai",
                    EntrySource::Custom => "custom",
                },
                e.name,
                e.size_bytes as f64 / (1024.0 * 1024.0),
                e.display_path
            );
        }
        assert!(report.duration_ms < 60_000, "智能扫描耗时不应超过 60 秒");
    }
}
