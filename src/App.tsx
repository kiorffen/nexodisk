import { listen } from "@tauri-apps/api/event";
import { Loader2, Sparkles, X } from "lucide-react";
import { useEffect } from "react";
import { AppInspectorPanel } from "./components/AppInspectorPanel";
import { AppsList } from "./components/AppsList";
import { AuthGuideModal } from "./components/AuthGuideModal";
import { BottomBar } from "./components/BottomBar";
import { EntryList } from "./components/EntryList";
import { InspectorPanel } from "./components/InspectorPanel";
import { SettingsModal } from "./components/SettingsModal";
import { SidebarNav } from "./components/SidebarNav";
import { TitleBar } from "./components/TitleBar";
import { useDiskStore } from "./store/useDiskStore";
import { getThemeById } from "./themes/presets";
import type { ScanProgressEvent } from "./types/disk";
import { isTauriRuntime } from "./utils/format";

export function App() {
  const { settings, navTab, aiScanning, initApp, setScanProgress, openSettings, toast, dismissToast } =
    useDiskStore();

  const theme = getThemeById(settings.themeId);

  // 初始化应用并监听 Rust 扫描实时进度事件
  useEffect(() => {
    void initApp();

    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | null = null;
    void listen<ScanProgressEvent>("scan-progress", (ev) => {
      setScanProgress(ev.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, [initApp, setScanProgress]);

  // 全局快捷键：⌘, 打开设置
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        openSettings("ai");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openSettings]);

  return (
    <div
      className="w-screen h-screen flex flex-col overflow-hidden"
      style={{
        backgroundColor: theme.ui.appBg,
        color: theme.ui.textPrimary,
      }}
    >
      <TitleBar theme={theme} />

      {/* 方案 A 核心三栏布局：左侧导航轨 + 中间清单（清理视图 / 已装应用）+ 右侧检查器 */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <SidebarNav theme={theme} />
        {navTab === "apps" ? (
          <>
            <AppsList theme={theme} />
            <AppInspectorPanel theme={theme} />
          </>
        ) : (
          <>
            <EntryList theme={theme} />
            <InspectorPanel theme={theme} />
          </>
        )}
      </div>

      <BottomBar theme={theme} />
      <SettingsModal theme={theme} />
      <AuthGuideModal theme={theme} />

      {/* 方案 B 风格统一：批量 AI 智能扫描居中磨砂进度小弹窗 */}
      {aiScanning && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{
            backgroundColor: theme.isDark ? "rgba(9, 13, 22, 0.56)" : "rgba(248, 250, 252, 0.65)",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border p-5 shadow-2xl space-y-3"
            style={{
              backgroundColor: theme.ui.elevatedBg,
              borderColor: theme.ui.purple,
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: theme.ui.purpleSoft }}
              >
                <Loader2 className="w-5 h-5 animate-spin" style={{ color: theme.ui.purple }} />
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className="text-sm font-semibold flex items-center gap-1.5"
                  style={{ color: theme.ui.textPrimary }}
                >
                  <Sparkles className="w-3.5 h-3.5" style={{ color: theme.ui.purple }} />
                  <span>AI 正在深度研判目录安全性</span>
                </div>
                <div className="text-xs font-mono truncate mt-0.5" style={{ color: theme.ui.textMuted }}>
                  模型：{settings.ai.model}（仅发送脱敏路径元数据）
                </div>
              </div>
            </div>
            <div className="text-[11px] leading-relaxed" style={{ color: theme.ui.textMuted }}>
              正在分析未知应用数据与高占用目录的归属、删除后果与自动重建能力，通常耗时 3–10 秒...
            </div>
          </div>
        </div>
      )}

      {/* 轻量浮动 Toast 通知 */}
      {toast && (
        <div
          className="fixed bottom-14 left-1/2 -translate-x-1/2 z-50 max-w-xl px-3.5 py-2 rounded-lg border shadow-xl flex items-center gap-2.5 text-xs"
          style={{
            backgroundColor: theme.ui.elevatedBg,
            borderColor:
              toast.tone === "error"
                ? theme.ui.danger
                : toast.tone === "warn"
                  ? theme.ui.warn
                  : toast.tone === "success"
                    ? theme.ui.safe
                    : theme.ui.accent,
            color: theme.ui.textPrimary,
          }}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={dismissToast}
            className="opacity-70 hover:opacity-100"
            style={{ color: theme.ui.textMuted }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
