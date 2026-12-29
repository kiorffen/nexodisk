use serde::{Deserialize, Serialize};

/// 安全风险等级：safe（安全可删）、warn（谨慎评估）、protected（系统核心保护禁止删除）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum RiskLevel {
    Safe,
    Warn,
    Protected,
}

/// 扫描条目来源：builtin（内置规则命中）、unknown（未知大目录，适合 AI 识别）、ai（已由 AI 深度研判）、custom（自定义目录浏览）
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum EntrySource {
    Builtin,
    Unknown,
    Ai,
    Custom,
}

/// 逻辑分类
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ScanCategory {
    Cache,
    Dev,
    Ai,
    Junk,
    App,
    System,
    Large,
}

/// 单个内部子项明细
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChildEntry {
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub is_dir: bool,
    pub risk: RiskLevel,
    pub last_modified_days: Option<u64>,
    pub note: String,
}

/// AI 研判结果结构
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiVerdict {
    pub risk: RiskLevel,
    pub what_it_is: String,
    pub delete_impact: String,
    pub rebuildable: bool,
    pub advice: String,
    pub confidence: String,
    pub model: String,
    pub analyzed_at: String,
}

/// 扫描结果主条目
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanEntry {
    pub id: String,
    pub name: String,
    pub path: String,
    pub display_path: String,
    pub category: ScanCategory,
    pub category_label: String,
    pub size_bytes: u64,
    pub file_count: u64,
    pub cloud_skipped_count: u64,
    pub risk: RiskLevel,
    pub source: EntrySource,
    pub last_modified_days: Option<u64>,
    pub last_used_label: String,
    pub rebuildable: bool,
    pub summary: String,
    pub impact: String,
    pub suggested_command: Option<String>,
    pub is_dir: bool,
    pub can_delete: bool,
    pub children: Vec<ChildEntry>,
    pub ai_verdict: Option<AiVerdict>,
}

/// 挂载卷信息
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskVolume {
    pub name: String,
    pub mount_point: String,
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub available_bytes: u64,
    pub is_root: bool,
}

/// 整次扫描汇总报告
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanReport {
    pub target_path: String,
    pub mode: String, // "smart" | "directory"
    pub duration_ms: u64,
    pub scanned_files: u64,
    pub cloud_skipped_total: u64,
    pub has_full_disk_access: bool,
    pub local_snapshots: Vec<String>,
    pub entries: Vec<ScanEntry>,
}

/// 扫描实时进度事件
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgressEvent {
    pub phase: String,
    pub current_target: String,
    pub completed: usize,
    pub total: usize,
    pub found_bytes: u64,
}

/// 清理执行结果
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanResult {
    pub trashed_paths: Vec<String>,
    pub freed_bytes: u64,
    pub failed: Vec<CleanFailure>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanFailure {
    pub path: String,
    pub reason: String,
}

/// AI API 协议类型
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum AiProtocol {
    Openai,
    Anthropic,
}

/// AI 配置结构（持久化到应用配置目录；加 #[serde(default)] 保证后续版本新增字段时旧配置平滑升级）
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AiConfig {
    pub enabled: bool,
    pub protocol: AiProtocol,
    pub provider_preset: String,
    pub base_url: String,
    pub api_key: String,
    pub model: String,
    pub mask_username: bool,
    pub max_batch_items: usize,
}

impl Default for AiConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            protocol: AiProtocol::Openai,
            provider_preset: "openai".to_string(),
            base_url: "https://api.openai.com/v1".to_string(),
            api_key: String::new(),
            model: "gpt-4o-mini".to_string(),
            mask_username: true,
            max_batch_items: 15,
        }
    }
}

/// 应用全局持久化设置
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub theme_id: String,
    pub min_unknown_mb: u64,
    pub stale_project_days: u64,
    pub ai: AiConfig,
}

/// 运行环境信息（用于区分 .app 正式包与 tauri:dev 开发模式，辅助完全磁盘访问权限引导）
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeEnvInfo {
    pub is_app_bundle: bool,
    pub app_bundle_path: Option<String>,
    pub exe_path: String,
    pub settings_path: String,
}

/// 单个已安装应用的构成部件（本体 / 缓存 / 应用数据 / 容器）
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRelatedPart {
    pub id: String,
    pub label: String,
    pub path: String,
    pub display_path: String,
    pub size_bytes: u64,
    pub kind: String, // "bundle" | "cache" | "data" | "container"
}

/// 已安装应用占用与最近打开时间条目
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledAppEntry {
    pub id: String,
    pub name: String,
    pub version: String,
    pub bundle_id: String,
    pub path: String,
    pub display_path: String,
    pub bundle_bytes: u64,
    pub related_bytes: u64,
    pub total_bytes: u64,
    pub last_opened_at: Option<String>,
    pub last_opened_days: Option<u64>,
    pub last_opened_label: String,
    pub parts: Vec<AppRelatedPart>,
}

/// 已安装应用扫描汇总报告
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledAppsReport {
    pub duration_ms: u64,
    pub total_bundle_bytes: u64,
    pub total_related_bytes: u64,
    pub stale_90_count: usize,
    pub never_opened_count: usize,
    pub apps: Vec<InstalledAppEntry>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme_id: "midnight-aurora".to_string(),
            min_unknown_mb: 150,
            stale_project_days: 30,
            ai: AiConfig::default(),
        }
    }
}

/// AI 连通性测试结果
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiTestResult {
    pub ok: bool,
    pub latency_ms: u64,
    pub message: String,
    pub reply_preview: Option<String>,
}

/// 单项或批量 AI 扫描的输入摘要
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiScanTarget {
    pub id: String,
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub file_count: u64,
    pub last_modified_days: Option<u64>,
    pub current_risk: RiskLevel,
    pub top_children: Vec<String>,
}

/// 批量 AI 扫描响应项
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiBatchItemResult {
    pub id: String,
    pub verdict: AiVerdict,
}
