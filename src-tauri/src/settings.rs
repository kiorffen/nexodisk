use std::fs;
use std::path::PathBuf;

use crate::models::AppSettings;

/// 新版稳定持久化配置路径（不随 .app 安装包或 Bundle ID 变更丢失）
pub fn settings_file_path() -> PathBuf {
    let base = dirs::config_dir()
        .or_else(dirs::home_dir)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("nexodisk").join("settings.json")
}

/// 旧版 v0.1.0 初始配置路径（用于无感自动迁移，避免用户重新配置 API Key）
fn legacy_settings_file_path() -> PathBuf {
    let base = dirs::config_dir()
        .or_else(dirs::home_dir)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("com.nexodisk.app").join("settings.json")
}

/// 加载全局设置（自动无缝迁移旧版配置，确保升级永不丢 API Key）
pub fn load_settings() -> AppSettings {
    let primary = settings_file_path();
    if let Ok(content) = fs::read_to_string(&primary) {
        if let Ok(parsed) = serde_json::from_str::<AppSettings>(&content) {
            return parsed;
        }
    }

    // 若新路径尚无配置，自动尝试从旧路径迁移
    let legacy = legacy_settings_file_path();
    if let Ok(content) = fs::read_to_string(&legacy) {
        if let Ok(parsed) = serde_json::from_str::<AppSettings>(&content) {
            let _ = save_settings(&parsed);
            return parsed;
        }
    }

    AppSettings::default()
}

/// 原子写入保存全局设置（写 .tmp 后 rename，避免崩溃损坏）
pub fn save_settings(settings: &AppSettings) -> Result<(), String> {
    let path = settings_file_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("创建配置目录失败：{}", e))?;
    }
    let tmp_path = path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(settings).map_err(|e| format!("序列化配置失败：{}", e))?;
    fs::write(&tmp_path, json).map_err(|e| format!("写入临时配置失败：{}", e))?;
    fs::rename(&tmp_path, &path).map_err(|e| format!("保存配置失败：{}", e))?;
    Ok(())
}
