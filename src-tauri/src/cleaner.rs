use std::path::Path;
use std::process::Command;

use crate::models::{CleanFailure, CleanResult};
use crate::rules::{is_hard_protected, user_home};
use crate::scanner::measure_path;

/// 将指定路径列表安全移至 macOS 废纸篓（执行前强制复核硬保护白名单）
pub fn move_paths_to_trash(paths: Vec<String>) -> CleanResult {
    let home = user_home();
    let mut trashed_paths = Vec::new();
    let mut freed_bytes: u64 = 0;
    let mut failed = Vec::new();

    for raw in paths {
        let p = Path::new(&raw);
        if !p.exists() {
            failed.push(CleanFailure {
                path: raw,
                reason: "路径已不存在".to_string(),
            });
            continue;
        }
        if is_hard_protected(p, &home) {
            failed.push(CleanFailure {
                path: raw,
                reason: "命中系统核心保护白名单，已被底层安全拦截".to_string(),
            });
            continue;
        }

        let (size_bytes, _, _, _) = measure_path(p);
        match trash::delete(p) {
            Ok(_) => {
                freed_bytes = freed_bytes.saturating_add(size_bytes);
                trashed_paths.push(raw);
            }
            Err(e) => {
                failed.push(CleanFailure {
                    path: raw,
                    reason: format!("移至废纸篓失败：{}", e),
                });
            }
        }
    }

    CleanResult {
        trashed_paths,
        freed_bytes,
        failed,
    }
}

/// 在 macOS Finder 中高亮显示目标文件或目录
pub fn reveal_in_finder(path: &str) -> Result<(), String> {
    let status = Command::new("open")
        .args(["-R", path])
        .status()
        .map_err(|e| format!("启动 Finder 失败：{}", e))?;
    if status.success() {
        Ok(())
    } else {
        Err("Finder 定位失败，路径可能不存在".to_string())
    }
}

/// 在终端中打开目录（优先使用 NexoTerm，如未安装则自动回退到系统 Terminal）
pub fn open_in_terminal(path: &str) -> Result<(), String> {
    let p = Path::new(path);
    let dir = if p.is_dir() {
        p
    } else {
        p.parent().unwrap_or(p)
    };
    let dir_str = dir.to_string_lossy();

    // 尝试兄弟应用 NexoTerm
    let nexoterm_try = Command::new("open")
        .args(["-a", "NexoTerm", &dir_str])
        .status();
    if matches!(nexoterm_try, Ok(s) if s.success()) {
        return Ok(());
    }

    let status = Command::new("open")
        .args(["-a", "Terminal", &dir_str])
        .status()
        .map_err(|e| format!("打开终端失败：{}", e))?;
    if status.success() {
        Ok(())
    } else {
        Err("无法在终端中打开该目录".to_string())
    }
}

/// 一键打开 macOS「完全磁盘访问权限」系统设置页
pub fn open_full_disk_access_settings() -> Result<(), String> {
    let status = Command::new("open")
        .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles")
        .status()
        .map_err(|e| format!("打开系统设置失败：{}", e))?;
    if status.success() {
        Ok(())
    } else {
        Err("无法调起系统设置".to_string())
    }
}

/// 检测当前运行环境（是否运行在 .app 包中，以及可定位给用户拖拽授权的 NexoDisk.app 路径）
pub fn detect_runtime_env(settings_path: String) -> crate::models::RuntimeEnvInfo {
    let exe = std::env::current_exe().unwrap_or_default();
    let exe_str = exe.to_string_lossy().to_string();

    // 若位于 *.app/Contents/MacOS/<bin>，回溯得到 .app 路径
    let mut bundle_path: Option<String> = None;
    let mut is_app_bundle = false;
    for ancestor in exe.ancestors() {
        if let Some(ext) = ancestor.extension() {
            if ext == "app" {
                is_app_bundle = true;
                bundle_path = Some(ancestor.to_string_lossy().to_string());
                break;
            }
        }
    }

    // 开发模式下若 /Applications/NexoDisk.app 或项目 release/bundle/macos/NexoDisk.app 存在，提供便捷定位
    if bundle_path.is_none() {
        let candidates = [
            std::path::PathBuf::from("/Applications/NexoDisk.app"),
            exe.parent()
                .and_then(|p| p.parent())
                .map(|t| t.join("release/bundle/macos/NexoDisk.app"))
                .unwrap_or_default(),
        ];
        for c in candidates {
            if c.exists() {
                bundle_path = Some(c.to_string_lossy().to_string());
                break;
            }
        }
    }

    crate::models::RuntimeEnvInfo {
        is_app_bundle,
        app_bundle_path: bundle_path,
        exe_path: exe_str,
        settings_path,
    }
}

/// 在 Finder 中高亮定位 NexoDisk.app（方便用户直接拖入 macOS「完全磁盘访问权限」列表）
pub fn reveal_app_bundle(settings_path: String) -> Result<String, String> {
    let env = detect_runtime_env(settings_path);
    let target = env.app_bundle_path.unwrap_or(env.exe_path);
    reveal_in_finder(&target)?;
    Ok(target)
}

/// 调起 macOS 原生文件夹选择弹窗
pub fn pick_directory() -> Result<Option<String>, String> {
    let output = Command::new("osascript")
        .args([
            "-e",
            "POSIX path of (choose folder with prompt \"选择要深度扫描的目录\")",
        ])
        .output()
        .map_err(|e| format!("调起目录选择对话框失败：{}", e))?;

    if !output.status.success() {
        // 用户点击取消属于正常情况
        return Ok(None);
    }

    let selected = String::from_utf8_lossy(&output.stdout)
        .trim()
        .trim_end_matches('/')
        .to_string();
    if selected.is_empty() {
        Ok(None)
    } else {
        Ok(Some(selected))
    }
}
