import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  Palette,
  Shield,
  Sparkles,
  Wifi,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useDiskStore } from "../store/useDiskStore";
import { DISK_THEMES, type DiskTheme } from "../themes/presets";
import { AI_PROVIDER_PRESETS, type AiTestResult, type AppSettings } from "../types/disk";
import { LogoMark } from "./LogoMark";

interface SettingsModalProps {
  theme: DiskTheme;
}

export function SettingsModal({ theme }: SettingsModalProps) {
  const {
    settings,
    settingsOpen,
    settingsTab,
    openSettings,
    closeSettings,
    saveSettings,
    setThemeId,
    testAiConnection,
    openAuthGuide,
    runtimeEnv,
    report,
  } = useDiskStore();

  const [draft, setDraft] = useState<AppSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AiTestResult | null>(null);

  useEffect(() => {
    if (settingsOpen) {
      setDraft(settings);
      setTestResult(null);
    }
  }, [settingsOpen, settings]);

  if (!settingsOpen) return null;

  const applyPreset = (presetId: string) => {
    const preset = AI_PROVIDER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraft((prev) => ({
      ...prev,
      ai: {
        ...prev.ai,
        enabled: true,
        providerPreset: preset.id,
        protocol: preset.protocol,
        baseUrl: preset.baseUrl,
        model: preset.defaultModel,
      },
    }));
    setTestResult(null);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testAiConnection(draft.ai);
    setTesting(false);
    setTestResult(res);
  };

  const handleSave = async () => {
    const next: AppSettings = {
      ...draft,
      ai: {
        ...draft.ai,
        enabled: Boolean(
          draft.ai.apiKey.trim() ||
            draft.ai.baseUrl.includes("localhost") ||
            draft.ai.baseUrl.includes("127.0.0.1"),
        ),
      },
    };
    await saveSettings(next);
    closeSettings();
  };

  const activePreset = AI_PROVIDER_PRESETS.find((p) => p.id === draft.ai.providerPreset);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.58)" }}
      onClick={closeSettings}
    >
      <div
        className="w-full max-w-3xl h-[560px] rounded-2xl border shadow-2xl flex overflow-hidden"
        style={{
          backgroundColor: theme.ui.surfaceBg,
          borderColor: theme.ui.border,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 左侧设置导航（延续 NexoTerm 偏好设置弹窗风格） */}
        <div
          className="w-48 shrink-0 border-r p-3 flex flex-col justify-between"
          style={{
            backgroundColor: theme.ui.titlebarBg,
            borderColor: theme.ui.border,
          }}
        >
          <div className="space-y-3">
            <div className="px-2 py-1 flex items-center gap-2">
              <LogoMark theme={theme} size={18} />
              <span className="text-xs font-semibold" style={{ color: theme.ui.textPrimary }}>
                偏好设置
              </span>
            </div>

            <div className="space-y-1">
              {[
                { id: "ai" as const, label: "AI 扫描与 API Key", icon: Sparkles },
                { id: "appearance" as const, label: "外观与主题配色", icon: Palette },
                { id: "system" as const, label: "扫描与系统权限", icon: Shield },
              ].map((t) => {
                const Icon = t.icon;
                const active = settingsTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => openSettings(t.id)}
                    className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 text-xs font-medium transition"
                    style={{
                      backgroundColor: active ? theme.ui.accentSoft : "transparent",
                      color: active ? theme.ui.accent : theme.ui.textMuted,
                    }}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-2 text-[11px]" style={{ color: theme.ui.textMuted }}>
            NexoDisk v0.1.0
            <br />
            Tauri v2 · Rust · React
          </div>
        </div>

        {/* 右侧设置内容 */}
        <div className="flex-1 flex flex-col min-w-0">
          <div
            className="h-12 px-5 border-b flex items-center justify-between shrink-0"
            style={{ borderColor: theme.ui.border }}
          >
            <span className="text-sm font-semibold" style={{ color: theme.ui.textPrimary }}>
              {settingsTab === "ai"
                ? "AI 扫描与 API Key 配置"
                : settingsTab === "appearance"
                  ? "外观与主题配色"
                  : "扫描阈值与系统权限"}
            </span>
            <button
              type="button"
              onClick={closeSettings}
              className="p-1 rounded hover:opacity-80"
              style={{ color: theme.ui.textMuted }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            {settingsTab === "ai" && (
              <>
                {/* 隐私透明承诺 */}
                <div
                  className="p-3 rounded-lg border space-y-1"
                  style={{
                    backgroundColor: theme.ui.purpleSoft,
                    borderColor: theme.ui.border,
                  }}
                >
                  <div className="font-semibold" style={{ color: theme.ui.purple }}>
                    隐私边界承诺（零文件内容上传）
                  </div>
                  <p className="leading-relaxed" style={{ color: theme.ui.textMuted }}>
                    AI 扫描仅发送「脱敏目录路径、文件夹名称、体积、修改天数与 Top 子项名」等纯元数据，
                    <b style={{ color: theme.ui.textPrimary }}>绝不读取或上传任何文件内容</b>
                    。你也可选择「本地 Ollama」完全离线运行。
                  </p>
                </div>

                {/* 服务商快捷预设胶囊 */}
                <div className="space-y-1.5">
                  <label className="font-medium block" style={{ color: theme.ui.textMuted }}>
                    快捷服务商预设（点击自动填入端点与推荐模型）
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {AI_PROVIDER_PRESETS.map((p) => {
                      const active = draft.ai.providerPreset === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyPreset(p.id)}
                          className="px-2.5 py-1.5 rounded-md border text-xs transition"
                          style={{
                            backgroundColor: active ? theme.ui.accentSoft : theme.ui.appBg,
                            borderColor: active ? theme.ui.accent : theme.ui.border,
                            color: active ? theme.ui.accent : theme.ui.textPrimary,
                          }}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                  {activePreset && (
                    <div className="text-[11px]" style={{ color: theme.ui.textMuted }}>
                      {activePreset.hint}
                    </div>
                  )}
                </div>

                {/* 协议类型分段切换 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="font-medium block" style={{ color: theme.ui.textMuted }}>
                      API 协议格式
                    </label>
                    <div
                      className="grid grid-cols-2 p-0.5 rounded-lg border"
                      style={{
                        backgroundColor: theme.ui.appBg,
                        borderColor: theme.ui.border,
                      }}
                    >
                      {(["openai", "anthropic"] as const).map((proto) => (
                        <button
                          key={proto}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, ai: { ...prev.ai, protocol: proto } }))
                          }
                          className="py-1.5 rounded-md text-xs font-medium transition"
                          style={{
                            backgroundColor:
                              draft.ai.protocol === proto ? theme.ui.elevatedBg : "transparent",
                            color:
                              draft.ai.protocol === proto
                                ? theme.ui.textPrimary
                                : theme.ui.textMuted,
                          }}
                        >
                          {proto === "openai" ? "OpenAI 兼容" : "Anthropic 原生"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-medium block" style={{ color: theme.ui.textMuted }}>
                      模型名称 (Model · 严格区分大小写)
                    </label>
                    <input
                      type="text"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      value={draft.ai.model}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, ai: { ...prev.ai, model: e.target.value } }))
                      }
                      placeholder="例如 deepseek-flash / gpt-4o-mini"
                      className="w-full h-8 px-2.5 rounded-md border font-mono text-xs outline-none"
                      style={{
                        backgroundColor: theme.ui.appBg,
                        borderColor: theme.ui.border,
                        color: theme.ui.textPrimary,
                      }}
                    />
                    {activePreset?.suggestedModels && activePreset.suggestedModels.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <span className="text-[10px]" style={{ color: theme.ui.textMuted }}>
                          快捷填入：
                        </span>
                        {activePreset.suggestedModels.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({ ...prev, ai: { ...prev.ai, model: m } }))
                            }
                            className="px-1.5 py-0.5 rounded border font-mono text-[10px] transition hover:opacity-90"
                            style={{
                              backgroundColor:
                                draft.ai.model === m ? theme.ui.accentSoft : theme.ui.appBg,
                              borderColor:
                                draft.ai.model === m ? theme.ui.accent : theme.ui.border,
                              color:
                                draft.ai.model === m ? theme.ui.accent : theme.ui.textMuted,
                            }}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Base URL */}
                <div className="space-y-1.5">
                  <label className="font-medium block" style={{ color: theme.ui.textMuted }}>
                    API Base URL
                  </label>
                  <input
                    type="text"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={draft.ai.baseUrl}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, ai: { ...prev.ai, baseUrl: e.target.value } }))
                    }
                    placeholder="https://api.openai.com/v1"
                    className="w-full h-8 px-2.5 rounded-md border font-mono text-xs outline-none"
                    style={{
                      backgroundColor: theme.ui.appBg,
                      borderColor: theme.ui.border,
                      color: theme.ui.textPrimary,
                    }}
                  />
                </div>

                {/* API Key 输入与显隐 */}
                <div className="space-y-1.5">
                  <label className="font-medium block" style={{ color: theme.ui.textMuted }}>
                    API Key（独立持久化保存，后续升级版本自动保留，无需重新填写）
                  </label>
                  <div className="relative">
                    <input
                      type={showKey ? "text" : "password"}
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      value={draft.ai.apiKey}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, ai: { ...prev.ai, apiKey: e.target.value } }))
                      }
                      placeholder={activePreset?.keyPlaceholder ?? "sk-..."}
                      className="w-full h-8 pl-2.5 pr-9 rounded-md border font-mono text-xs outline-none"
                      style={{
                        backgroundColor: theme.ui.appBg,
                        borderColor: theme.ui.border,
                        color: theme.ui.textPrimary,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2"
                      style={{ color: theme.ui.textMuted }}
                    >
                      {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  {runtimeEnv?.settingsPath && (
                    <div className="text-[10px] font-mono truncate" style={{ color: theme.ui.textMuted }}>
                      配置文件位置：{runtimeEnv.settingsPath}
                    </div>
                  )}
                </div>

                {/* 脱敏与批量条数 */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={draft.ai.maskUsername}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          ai: { ...prev.ai, maskUsername: e.target.checked },
                        }))
                      }
                      className="accent-teal-400"
                    />
                    <span style={{ color: theme.ui.textPrimary }}>
                      发送路径前自动隐藏 macOS 用户名（转为 `~/`）
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={handleTest}
                    disabled={testing}
                    className="h-8 px-3 rounded-md border flex items-center gap-1.5 font-medium transition hover:opacity-90"
                    style={{
                      backgroundColor: theme.ui.appBg,
                      borderColor: theme.ui.border,
                      color: theme.ui.accent,
                    }}
                  >
                    {testing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wifi className="w-3.5 h-3.5" />
                    )}
                    <span>{testing ? "测试中..." : "测试 API 连接"}</span>
                  </button>
                </div>

                {/* 连通性测试结果反馈 */}
                {testResult && (
                  <div
                    className="p-2.5 rounded-lg border text-xs"
                    style={{
                      backgroundColor: testResult.ok ? theme.ui.safeSoft : theme.ui.dangerSoft,
                      borderColor: testResult.ok ? theme.ui.safe : theme.ui.danger,
                      color: theme.ui.textPrimary,
                    }}
                  >
                    <div className="font-semibold">
                      {testResult.ok ? "✓ " : "✕ "}
                      {testResult.message}
                    </div>
                    {testResult.replyPreview && (
                      <div className="mt-0.5 text-[11px] opacity-85">
                        模型回复：{testResult.replyPreview}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {settingsTab === "appearance" && (
              <div className="space-y-3">
                <div style={{ color: theme.ui.textMuted }}>
                  与 NexoTerm 同源的 6 套无反光磨砂色板，点击即时切换生效：
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {DISK_THEMES.map((t) => {
                    const active = settings.themeId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setDraft((prev) => ({ ...prev, themeId: t.id }));
                          void setThemeId(t.id);
                        }}
                        className="p-3 rounded-xl border text-left transition flex flex-col gap-2"
                        style={{
                          backgroundColor: t.ui.surfaceBg,
                          borderColor: active ? t.ui.accent : t.ui.border,
                          boxShadow: active ? `0 0 0 1px ${t.ui.accent}` : "none",
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="text-xs font-semibold"
                            style={{ color: t.ui.textPrimary }}
                          >
                            {t.name}
                          </span>
                          {active && (
                            <span
                              className="w-4 h-4 rounded-full flex items-center justify-center"
                              style={{ backgroundColor: t.ui.accent, color: "#0b0f1a" }}
                            >
                              <Check className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {t.swatches.map((hex, i) => (
                            <span
                              key={i}
                              className="w-3.5 h-3.5 rounded-full border border-white/15"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {settingsTab === "system" && (
              <div className="space-y-4">
                <div
                  className="p-3.5 rounded-lg border flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: theme.ui.appBg,
                    borderColor: theme.ui.border,
                  }}
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold" style={{ color: theme.ui.textPrimary }}>
                      macOS 完全磁盘访问权限 (Full Disk Access)
                    </div>
                    <div style={{ color: theme.ui.textMuted }}>
                      当前状态：
                      <span
                        style={{
                          color: report?.hasFullDiskAccess ? theme.ui.safe : theme.ui.warn,
                        }}
                      >
                        {report?.hasFullDiskAccess ? "已授权（可扫描全盘受保护目录）" : "未完全授权（常规目录不受影响）"}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeSettings();
                      openAuthGuide();
                    }}
                    className="px-3 py-1.5 rounded-md border font-medium shrink-0"
                    style={{
                      backgroundColor: theme.ui.surfaceBg,
                      borderColor: theme.ui.border,
                      color: theme.ui.accent,
                    }}
                  >
                    查看授权引导
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="font-medium block" style={{ color: theme.ui.textMuted }}>
                      未知应用目录最小收录阈值 (MB)
                    </label>
                    <input
                      type="number"
                      min={30}
                      max={2048}
                      value={draft.minUnknownMb}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          minUnknownMb: Math.max(30, Number(e.target.value) || 150),
                        }))
                      }
                      className="w-full h-8 px-2.5 rounded-md border font-mono text-xs outline-none"
                      style={{
                        backgroundColor: theme.ui.appBg,
                        borderColor: theme.ui.border,
                        color: theme.ui.textPrimary,
                      }}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-medium block" style={{ color: theme.ui.textMuted }}>
                      休眠项目构建产物判定天数
                    </label>
                    <input
                      type="number"
                      min={7}
                      max={365}
                      value={draft.staleProjectDays}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          staleProjectDays: Math.max(7, Number(e.target.value) || 30),
                        }))
                      }
                      className="w-full h-8 px-2.5 rounded-md border font-mono text-xs outline-none"
                      style={{
                        backgroundColor: theme.ui.appBg,
                        borderColor: theme.ui.border,
                        color: theme.ui.textPrimary,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 底部保存栏 */}
          <div
            className="px-5 py-3 border-t flex items-center justify-end gap-2 shrink-0"
            style={{ borderColor: theme.ui.border }}
          >
            <button
              type="button"
              onClick={closeSettings}
              className="px-3 py-1.5 rounded-md border text-xs"
              style={{
                backgroundColor: theme.ui.appBg,
                borderColor: theme.ui.border,
                color: theme.ui.textMuted,
              }}
            >
              关闭
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-1.5 rounded-md text-xs font-semibold"
              style={{
                backgroundColor: theme.ui.accent,
                color: "#090d16",
              }}
            >
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
