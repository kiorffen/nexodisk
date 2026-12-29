use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Instant, SystemTime};

use chrono::{DateTime, Local};
use plist::Value as PlistValue;
use rayon::prelude::*;

use crate::models::{AppRelatedPart, InstalledAppEntry, InstalledAppsReport};
use crate::rules::{to_display_path, user_home};
use crate::scanner::measure_path;

/// Spotlight 批量查询结果单条元数据
#[derive(Debug, Default, Clone)]
struct SpotlightAppMeta {
    last_used: Option<SystemTime>,
    version: Option<String>,
    bundle_id: Option<String>,
}

/// 批量调用 macOS `mdls -plist` 一次性获取全部 .app 的精确最近打开时间、版本与 Bundle ID
fn query_spotlight_batch(app_paths: &[PathBuf]) -> HashMap<PathBuf, SpotlightAppMeta> {
    let mut map = HashMap::new();
    if app_paths.is_empty() {
        return map;
    }

    // 分片避免超长命令行（每批最多 80 个）
    for chunk in app_paths.chunks(80) {
        let mut cmd = Command::new("mdls");
        cmd.args([
            "-name",
            "kMDItemLastUsedDate",
            "-name",
            "kMDItemVersion",
            "-name",
            "kMDItemCFBundleIdentifier",
            "-plist",
            "-",
        ]);
        for p in chunk {
            cmd.arg(p);
        }

        let output = match cmd.output() {
            Ok(o) if o.status.success() => o,
            _ => continue,
        };

        let parsed = match plist::from_bytes::<PlistValue>(&output.stdout) {
            Ok(v) => v,
            Err(_) => continue,
        };

        if let Some(arr) = parsed.as_array() {
            for (path, item) in chunk.iter().zip(arr.iter()) {
                let mut meta = SpotlightAppMeta::default();
                if let Some(dict) = item.as_dictionary() {
                    if let Some(PlistValue::Date(d)) = dict.get("kMDItemLastUsedDate") {
                        meta.last_used = Some(SystemTime::from(*d));
                    }
                    if let Some(s) = dict.get("kMDItemVersion").and_then(|v| v.as_string()) {
                        if !s.trim().is_empty() {
                            meta.version = Some(s.trim().to_string());
                        }
                    }
                    if let Some(s) = dict
                        .get("kMDItemCFBundleIdentifier")
                        .and_then(|v| v.as_string())
                    {
                        if !s.trim().is_empty() {
                            meta.bundle_id = Some(s.trim().to_string());
                        }
                    }
                }
                map.insert(path.clone(), meta);
            }
        }
    }

    map
}

/// 兜底读取 `.app/Contents/Info.plist` 获取版本号与 Bundle ID
fn read_info_plist(app_path: &Path) -> (Option<String>, Option<String>) {
    let info_path = app_path.join("Contents/Info.plist");
    let value = match plist::from_file::<_, PlistValue>(&info_path) {
        Ok(v) => v,
        Err(_) => return (None, None),
    };
    let dict = match value.as_dictionary() {
        Some(d) => d,
        None => return (None, None),
    };

    let version = dict
        .get("CFBundleShortVersionString")
        .and_then(|v| v.as_string())
        .or_else(|| dict.get("CFBundleVersion").and_then(|v| v.as_string()))
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let bundle_id = dict
        .get("CFBundleIdentifier")
        .and_then(|v| v.as_string())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    (version, bundle_id)
}

/// 格式化最后打开时间为本地可读日期、天数与标签
fn format_last_opened(last_used: Option<SystemTime>) -> (Option<String>, Option<u64>, String) {
    let ts = match last_used {
        Some(t) => t,
        None => return (None, None, "从未打开".to_string()),
    };

    let dt: DateTime<Local> = DateTime::from(ts);
    let formatted = dt.format("%Y-%m-%d %H:%M").to_string();

    let days = SystemTime::now()
        .duration_since(ts)
        .map(|d| d.as_secs() / 86_400)
        .unwrap_or(0);

    let label = match days {
        0 => "今天".to_string(),
        1 => "昨天".to_string(),
        d if d < 30 => format!("{} 天前", d),
        d if d < 90 => format!("{} 天前", d),
        d => format!("{} 天未用", d),
    };

    (Some(formatted), Some(days), label)
}

/// 根据 Bundle ID 与应用名称，自动查找该应用在 `~/Library` 下的关联缓存、应用数据与容器目录
fn find_related_parts(
    app_name: &str,
    bundle_id: &str,
    home: &Path,
    app_id: &str,
) -> Vec<AppRelatedPart> {
    let mut candidates: Vec<(&str, &str, PathBuf)> = Vec::new();

    if !bundle_id.is_empty() {
        candidates.push((
            "cache",
            "应用缓存 (Caches)",
            home.join("Library/Caches").join(bundle_id),
        ));
        candidates.push((
            "cache",
            "网络缓存 (HTTPStorages)",
            home.join("Library/HTTPStorages").join(bundle_id),
        ));
        candidates.push((
            "data",
            "应用数据 (Application Support)",
            home.join("Library/Application Support").join(bundle_id),
        ));
        candidates.push((
            "container",
            "沙盒容器数据 (Containers)",
            home.join("Library/Containers").join(bundle_id),
        ));
    }

    if !app_name.is_empty() {
        candidates.push((
            "cache",
            "应用缓存 (Caches)",
            home.join("Library/Caches").join(app_name),
        ));
        candidates.push((
            "data",
            "应用数据 (Application Support)",
            home.join("Library/Application Support").join(app_name),
        ));
    }

    let mut seen_paths: HashSet<PathBuf> = HashSet::new();
    let mut parts = Vec::new();

    for (idx, (kind, label, path)) in candidates.into_iter().enumerate() {
        if !path.exists() {
            continue;
        }
        let canonical = path.canonicalize().unwrap_or_else(|_| path.clone());
        if !seen_paths.insert(canonical) {
            continue;
        }
        let (size_bytes, _, _, _) = measure_path(&path);
        // 过滤小于 1 MB 的微小配置目录，聚焦真实空间占用
        if size_bytes < 1024 * 1024 {
            continue;
        }

        parts.push(AppRelatedPart {
            id: format!("{}-part-{}", app_id, idx),
            label: label.to_string(),
            path: path.to_string_lossy().to_string(),
            display_path: to_display_path(&path, home),
            size_bytes,
            kind: kind.to_string(),
        });
    }

    parts.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    parts
}

/// 扫描 `/Applications` 与 `~/Applications` 中所有已安装应用（体积 + 关联数据 + 精确最后打开时间）
pub fn scan_installed_apps_core() -> InstalledAppsReport {
    let start = Instant::now();
    let home = user_home();
    let roots = [PathBuf::from("/Applications"), home.join("Applications")];

    let mut app_paths: Vec<PathBuf> = Vec::new();
    let mut seen: HashSet<PathBuf> = HashSet::new();

    for root in roots.iter().filter(|r| r.is_dir()) {
        if let Ok(rd) = fs::read_dir(root) {
            for entry in rd.flatten() {
                let p = entry.path();
                if p.extension().and_then(|e| e.to_str()) != Some("app") {
                    continue;
                }
                let meta = match fs::symlink_metadata(&p) {
                    Ok(m) => m,
                    Err(_) => continue,
                };
                if meta.file_type().is_symlink() || !meta.is_dir() {
                    continue;
                }
                if seen.insert(p.clone()) {
                    app_paths.push(p);
                }
            }
        }
    }

    // 1. 一次批量 Spotlight 查询获取所有应用的精确最后打开时间（~50ms）
    let spotlight_map = query_spotlight_batch(&app_paths);

    // 2. 并发单遍统计所有应用本体体积与关联残留体积
    let mut apps: Vec<InstalledAppEntry> = app_paths
        .par_iter()
        .filter_map(|app_path| {
            let file_name = app_path.file_name()?.to_string_lossy().to_string();
            let app_name = file_name.trim_end_matches(".app").to_string();
            let sp = spotlight_map.get(app_path);

            let (plist_ver, plist_bid) = if sp
                .map(|m| m.version.is_none() || m.bundle_id.is_none())
                .unwrap_or(true)
            {
                read_info_plist(app_path)
            } else {
                (None, None)
            };

            let version = sp
                .and_then(|m| m.version.clone())
                .or(plist_ver)
                .unwrap_or_else(|| "—".to_string());
            let bundle_id = sp
                .and_then(|m| m.bundle_id.clone())
                .or(plist_bid)
                .unwrap_or_default();

            let (bundle_bytes, _, _, _) = measure_path(app_path);
            let app_id = format!(
                "app-{}",
                if !bundle_id.is_empty() {
                    bundle_id.to_lowercase()
                } else {
                    app_name.to_lowercase().replace(' ', "-")
                }
            );

            let related_parts = find_related_parts(&app_name, &bundle_id, &home, &app_id);
            let related_bytes: u64 = related_parts.iter().map(|p| p.size_bytes).sum();
            let total_bytes = bundle_bytes.saturating_add(related_bytes);

            let (last_opened_at, last_opened_days, last_opened_label) =
                format_last_opened(sp.and_then(|m| m.last_used));

            let mut parts = Vec::with_capacity(related_parts.len() + 1);
            parts.push(AppRelatedPart {
                id: format!("{}-bundle", app_id),
                label: format!("应用程序本体 ({})", file_name),
                path: app_path.to_string_lossy().to_string(),
                display_path: to_display_path(app_path, &home),
                size_bytes: bundle_bytes,
                kind: "bundle".to_string(),
            });
            parts.extend(related_parts);

            Some(InstalledAppEntry {
                id: app_id,
                name: app_name,
                version,
                bundle_id,
                path: app_path.to_string_lossy().to_string(),
                display_path: to_display_path(app_path, &home),
                bundle_bytes,
                related_bytes,
                total_bytes,
                last_opened_at,
                last_opened_days,
                last_opened_label,
                parts,
            })
        })
        .collect();

    apps.sort_by(|a, b| b.total_bytes.cmp(&a.total_bytes));

    let total_bundle_bytes = apps.iter().map(|a| a.bundle_bytes).sum();
    let total_related_bytes = apps.iter().map(|a| a.related_bytes).sum();
    let stale_90_count = apps
        .iter()
        .filter(|a| a.last_opened_days.map(|d| d >= 90).unwrap_or(false))
        .count();
    let never_opened_count = apps.iter().filter(|a| a.last_opened_days.is_none()).count();

    InstalledAppsReport {
        duration_ms: start.elapsed().as_millis() as u64,
        total_bundle_bytes,
        total_related_bytes,
        stale_90_count,
        never_opened_count,
        apps,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn installed_apps_scan_works_and_reads_last_opened() {
        let report = scan_installed_apps_core();
        println!(
            "Installed apps scan finished in {} ms: {} apps, bundle={} MB, related={} MB, stale90={}, never={}",
            report.duration_ms,
            report.apps.len(),
            report.total_bundle_bytes / (1024 * 1024),
            report.total_related_bytes / (1024 * 1024),
            report.stale_90_count,
            report.never_opened_count
        );
        for app in report.apps.iter().take(5) {
            println!(
                "  - {} (v{}) total={} MB (bundle={} MB, related={} MB) lastOpened={}",
                app.name,
                app.version,
                app.total_bytes / (1024 * 1024),
                app.bundle_bytes / (1024 * 1024),
                app.related_bytes / (1024 * 1024),
                app.last_opened_label
            );
        }
        assert!(report.duration_ms < 30_000);
    }
}
