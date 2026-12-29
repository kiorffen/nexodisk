export type RiskLevel = "safe" | "warn" | "protected";

export type EntrySource = "builtin" | "unknown" | "ai" | "custom";

export type ScanCategory = "cache" | "dev" | "ai" | "junk" | "app" | "system" | "large";

export type AiProtocol = "openai" | "anthropic";

export type NavTab = "overview" | "safe" | "warn" | "dev" | "unknown" | "apps";

export type SortKey = "size" | "risk" | "stale";

export type AppFilterKey = "all" | "stale90" | "never" | "large";

export type AppSortKey = "total" | "unused" | "bundle";

export interface ChildEntry {
  name: string;
  path: string;
  sizeBytes: number;
  isDir: boolean;
  risk: RiskLevel;
  lastModifiedDays: number | null;
  note: string;
}

export interface AiVerdict {
  risk: RiskLevel;
  whatItIs: string;
  deleteImpact: string;
  rebuildable: boolean;
  advice: string;
  confidence: string;
  model: string;
  analyzedAt: string;
}

export interface ScanEntry {
  id: string;
  name: string;
  path: string;
  displayPath: string;
  category: ScanCategory;
  categoryLabel: string;
  sizeBytes: number;
  fileCount: number;
  cloudSkippedCount: number;
  risk: RiskLevel;
  source: EntrySource;
  lastModifiedDays: number | null;
  lastUsedLabel: string;
  rebuildable: boolean;
  summary: string;
  impact: string;
  suggestedCommand: string | null;
  isDir: boolean;
  canDelete: boolean;
  children: ChildEntry[];
  aiVerdict: AiVerdict | null;
}

export interface DiskVolume {
  name: string;
  mountPoint: string;
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  isRoot: boolean;
}

export interface ScanReport {
  targetPath: string;
  mode: "smart" | "directory";
  durationMs: number;
  scannedFiles: number;
  cloudSkippedTotal: number;
  hasFullDiskAccess: boolean;
  localSnapshots: string[];
  entries: ScanEntry[];
}

export interface ScanProgressEvent {
  phase: string;
  currentTarget: string;
  completed: number;
  total: number;
  foundBytes: number;
}

export interface CleanFailure {
  path: string;
  reason: string;
}

export interface CleanResult {
  trashedPaths: string[];
  freedBytes: number;
  failed: CleanFailure[];
}

export interface AiConfig {
  enabled: boolean;
  protocol: AiProtocol;
  providerPreset: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  maskUsername: boolean;
  maxBatchItems: number;
}

export interface AppSettings {
  themeId: string;
  minUnknownMb: number;
  staleProjectDays: number;
  ai: AiConfig;
}

export interface AiTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
  replyPreview: string | null;
}

export interface AiScanTarget {
  id: string;
  name: string;
  path: string;
  sizeBytes: number;
  fileCount: number;
  lastModifiedDays: number | null;
  currentRisk: RiskLevel;
  topChildren: string[];
}

export interface AiBatchItemResult {
  id: string;
  verdict: AiVerdict;
}

export interface RuntimeEnvInfo {
  isAppBundle: boolean;
  appBundlePath: string | null;
  exePath: string;
  settingsPath: string;
}

export interface AppRelatedPart {
  id: string;
  label: string;
  path: string;
  displayPath: string;
  sizeBytes: number;
  kind: "bundle" | "cache" | "data" | "container";
}

export interface InstalledAppEntry {
  id: string;
  name: string;
  version: string;
  bundleId: string;
  path: string;
  displayPath: string;
  bundleBytes: number;
  relatedBytes: number;
  totalBytes: number;
  lastOpenedAt: string | null;
  lastOpenedDays: number | null;
  lastOpenedLabel: string;
  parts: AppRelatedPart[];
}

export interface InstalledAppsReport {
  durationMs: number;
  totalBundleBytes: number;
  totalRelatedBytes: number;
  stale90Count: number;
  neverOpenedCount: number;
  apps: InstalledAppEntry[];
}

export interface AiProviderPreset {
  id: string;
  name: string;
  protocol: AiProtocol;
  baseUrl: string;
  defaultModel: string;
  suggestedModels?: string[];
  keyPlaceholder: string;
  hint: string;
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  {
    id: "openai",
    name: "OpenAI",
    protocol: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    suggestedModels: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4o"],
    keyPlaceholder: "sk-...",
    hint: "官方 OpenAI 协议，响应快且 JSON 结构稳定",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    protocol: "openai",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-flash",
    suggestedModels: ["deepseek-flash", "deepseek-v4-pro", "deepseek-chat"],
    keyPlaceholder: "sk-...",
    hint: "国内直连、性价比高（注意模型名称需全小写，如 deepseek-flash）",
  },
  {
    id: "gemini",
    name: "Google Gemini",
    protocol: "openai",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
    suggestedModels: ["gemini-2.5-flash", "gemini-2.5-pro"],
    keyPlaceholder: "AIza...",
    hint: "使用 Gemini 官方 OpenAI 兼容端点",
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    protocol: "anthropic",
    baseUrl: "https://api.anthropic.com",
    defaultModel: "claude-3-5-haiku-latest",
    suggestedModels: ["claude-3-5-haiku-latest", "claude-sonnet-4-20250514"],
    keyPlaceholder: "sk-ant-...",
    hint: "原生 Anthropic Messages API，系统安全研判严谨",
  },
  {
    id: "qwen",
    name: "通义千问 (DashScope)",
    protocol: "openai",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-plus",
    suggestedModels: ["qwen-plus", "qwen-turbo", "qwen-max"],
    keyPlaceholder: "sk-...",
    hint: "阿里云百炼 OpenAI 兼容接口，中文解释自然",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    protocol: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "openai/gpt-4o-mini",
    suggestedModels: ["openai/gpt-4o-mini", "deepseek/deepseek-chat"],
    keyPlaceholder: "sk-or-v1-...",
    hint: "聚合多厂商模型，一把 Key 任意切换",
  },
  {
    id: "ollama",
    name: "本地 Ollama（零上传）",
    protocol: "openai",
    baseUrl: "http://127.0.0.1:11434/v1",
    defaultModel: "qwen2.5:7b",
    suggestedModels: ["qwen2.5:7b", "llama3.2:latest"],
    keyPlaceholder: "本地模型可留空",
    hint: "完全离线本机推理，无需联网与 API Key",
  },
  {
    id: "custom",
    name: "自定义兼容接口",
    protocol: "openai",
    baseUrl: "https://your-relay.example.com/v1",
    defaultModel: "gpt-4o-mini",
    keyPlaceholder: "填写中转或自建 API Key",
    hint: "支持任意 OpenAI / Anthropic 协议中转站",
  },
];
