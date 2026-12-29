mod ai;
mod apps;
mod cleaner;
mod models;
mod rules;
mod scanner;
mod settings;

use tauri::AppHandle;

use crate::models::{
    AiBatchItemResult, AiConfig, AiScanTarget, AiTestResult, AppSettings, CleanResult, DiskVolume,
    InstalledAppsReport, RuntimeEnvInfo, ScanReport,
};

/// 获取所有挂载卷（主盘 + 外置硬盘）
#[tauri::command]
fn get_volumes() -> Vec<DiskVolume> {
    scanner::list_volumes()
}

/// 检查是否拥有完全磁盘访问权限
#[tauri::command]
fn check_permissions() -> bool {
    scanner::check_full_disk_access()
}

/// 智能扫描主入口（在后台线程池运行避免阻塞主 UI）
#[tauri::command]
async fn scan_smart(
    app: AppHandle,
    min_unknown_mb: Option<u64>,
    stale_project_days: Option<u64>,
) -> Result<ScanReport, String> {
    let min_mb = min_unknown_mb.unwrap_or(150);
    let stale_days = stale_project_days.unwrap_or(30);
    tokio::task::spawn_blocking(move || scanner::run_smart_scan(&app, min_mb, stale_days))
        .await
        .map_err(|e| format!("扫描线程异常：{}", e))
}

/// 指定任意目录深度透视扫描（支持下钻或扫描外置硬盘）
#[tauri::command]
async fn scan_directory(app: AppHandle, path: String) -> Result<ScanReport, String> {
    tokio::task::spawn_blocking(move || scanner::run_directory_scan(&app, &path))
        .await
        .map_err(|e| format!("目录扫描线程异常：{}", e))?
}

/// 扫描已安装应用（/Applications & ~/Applications 本体体积 + 关联数据 + 精确最近打开时间）
#[tauri::command]
async fn scan_installed_apps() -> Result<InstalledAppsReport, String> {
    tokio::task::spawn_blocking(apps::scan_installed_apps_core)
        .await
        .map_err(|e| format!("已装应用扫描线程异常：{}", e))
}

/// 立即取消正在进行的扫描
#[tauri::command]
fn cancel_scan() {
    scanner::request_cancel_scan();
}

/// 获取当前运行环境信息（用于区分 .app 正式包与 tauri:dev 开发模式）
#[tauri::command]
fn get_runtime_env() -> RuntimeEnvInfo {
    let sp = settings::settings_file_path().to_string_lossy().to_string();
    cleaner::detect_runtime_env(sp)
}

/// 在 Finder 中高亮定位 NexoDisk.app（方便拖入「完全磁盘访问权限」列表）
#[tauri::command]
fn reveal_app_bundle() -> Result<String, String> {
    let sp = settings::settings_file_path().to_string_lossy().to_string();
    cleaner::reveal_app_bundle(sp)
}

/// 将指定文件/目录安全移至 macOS 废纸篓
#[tauri::command]
async fn trash_paths(paths: Vec<String>) -> Result<CleanResult, String> {
    tokio::task::spawn_blocking(move || cleaner::move_paths_to_trash(paths))
        .await
        .map_err(|e| format!("清理线程异常：{}", e))
}

/// 在 Finder 中定位目标
#[tauri::command]
fn reveal_in_finder(path: String) -> Result<(), String> {
    cleaner::reveal_in_finder(&path)
}

/// 在 NexoTerm 或系统终端中打开目录
#[tauri::command]
fn open_in_terminal(path: String) -> Result<(), String> {
    cleaner::open_in_terminal(&path)
}

/// 一键打开完全磁盘访问权限系统设置
#[tauri::command]
fn open_full_disk_access_settings() -> Result<(), String> {
    cleaner::open_full_disk_access_settings()
}

/// 调起系统原生目录选择器
#[tauri::command]
async fn pick_directory() -> Result<Option<String>, String> {
    tokio::task::spawn_blocking(cleaner::pick_directory)
        .await
        .map_err(|e| format!("选择器线程异常：{}", e))?
}

/// 加载持久化应用设置
#[tauri::command]
fn get_settings() -> AppSettings {
    settings::load_settings()
}

/// 保存持久化应用设置（含 AI API Key 配置）
#[tauri::command]
fn save_settings(config: AppSettings) -> Result<(), String> {
    settings::save_settings(&config)
}

/// 测试用户配置的 AI API 连通性
#[tauri::command]
async fn test_ai_connection(ai_config: AiConfig) -> AiTestResult {
    ai::test_connection(ai_config).await
}

/// 使用 AI 对扫描条目进行深度安全分析
#[tauri::command]
async fn ai_analyze_entries(
    ai_config: AiConfig,
    targets: Vec<AiScanTarget>,
) -> Result<Vec<AiBatchItemResult>, String> {
    ai::analyze_targets(ai_config, targets).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_volumes,
            check_permissions,
            scan_smart,
            scan_directory,
            scan_installed_apps,
            cancel_scan,
            get_runtime_env,
            reveal_app_bundle,
            trash_paths,
            reveal_in_finder,
            open_in_terminal,
            open_full_disk_access_settings,
            pick_directory,
            get_settings,
            save_settings,
            test_ai_connection,
            ai_analyze_entries,
        ])
        .run(tauri::generate_context!())
        .expect("NexoDisk 启动失败");
}
