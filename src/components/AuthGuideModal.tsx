import { CheckCircle2, ExternalLink, FolderOpen, ShieldAlert, X } from "lucide-react";
import { useDiskStore } from "../store/useDiskStore";
import type { DiskTheme } from "../themes/presets";

interface AuthGuideModalProps {
  theme: DiskTheme;
}

/**
 * macOS「完全磁盘访问权限 (Full Disk Access)」2 步拖拽引导弹窗
 * 自动识别正式 NexoDisk.app 与开发模式 (tauri:dev)，解决“系统设置列表中看不到进程”痛点
 */
export function AuthGuideModal({ theme }: AuthGuideModalProps) {
  const {
    authGuideOpen,
    closeAuthGuide,
    runtimeEnv,
    openFullDiskAccess,
    revealAppBundle,
    recheckPermissions,
  } = useDiskStore();

  if (!authGuideOpen) return null;

  const isDevMode = runtimeEnv ? !runtimeEnv.isAppBundle : false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.6)", backdropFilter: "blur(4px)" }}
      onClick={closeAuthGuide}
    >
      <div
        className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden text-xs"
        style={{
          backgroundColor: theme.ui.surfaceBg,
          borderColor: theme.ui.border,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{ borderColor: theme.ui.border }}
        >
          <span className="text-sm font-semibold" style={{ color: theme.ui.textPrimary }}>
            授予「完全磁盘访问权限」引导
          </span>
          <button
            type="button"
            onClick={closeAuthGuide}
            className="p-1 rounded hover:opacity-80"
            style={{ color: theme.ui.textMuted }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          {/* 关键释疑：为什么系统设置列表里看不到 NexoDisk */}
          <div
            className="p-3 rounded-lg border flex items-start gap-2.5"
            style={{
              backgroundColor: theme.ui.warnSoft,
              borderColor: theme.ui.border,
            }}
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.ui.warn }} />
            <div className="space-y-1">
              <div className="font-semibold" style={{ color: theme.ui.warn }}>
                为什么系统设置列表里看不到 NexoDisk？
              </div>
              <p className="leading-relaxed" style={{ color: theme.ui.textPrimary }}>
                macOS 安全机制<b>不会自动将应用列入该列表</b>，需点击列表左下角 <b>「+」</b> 或直接将应用图标拖入列表后开启开关。
              </p>
            </div>
          </div>

          {!isDevMode ? (
            /* 正式 NexoDisk.app 2 步拖拽引导 */
            <div className="space-y-2.5">
              <div
                className="p-3 rounded-lg border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: theme.ui.appBg,
                  borderColor: theme.ui.border,
                }}
              >
                <div className="space-y-0.5">
                  <div className="font-semibold" style={{ color: theme.ui.textPrimary }}>
                    第 1 步：打开系统设置权限页
                  </div>
                  <div style={{ color: theme.ui.textMuted }}>
                    前往「隐私与安全性 → 完全磁盘访问权限」
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openFullDiskAccess}
                  className="px-2.5 py-1.5 rounded-md border shrink-0 flex items-center gap-1 font-medium transition hover:opacity-90"
                  style={{
                    backgroundColor: theme.ui.surfaceBg,
                    borderColor: theme.ui.accent,
                    color: theme.ui.accent,
                  }}
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>打开设置</span>
                </button>
              </div>

              <div
                className="p-3 rounded-lg border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: theme.ui.appBg,
                  borderColor: theme.ui.border,
                }}
              >
                <div className="space-y-0.5">
                  <div className="font-semibold" style={{ color: theme.ui.textPrimary }}>
                    第 2 步：定位 NexoDisk.app 并拖入列表
                  </div>
                  <div style={{ color: theme.ui.textMuted }}>
                    一键高亮应用，直接拖进系统设置窗口即可（授权后需重启 App）
                  </div>
                </div>
                <button
                  type="button"
                  onClick={revealAppBundle}
                  className="px-2.5 py-1.5 rounded-md border shrink-0 flex items-center gap-1 font-medium transition hover:opacity-90"
                  style={{
                    backgroundColor: theme.ui.surfaceBg,
                    borderColor: theme.ui.border,
                    color: theme.ui.textPrimary,
                  }}
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Finder 定位</span>
                </button>
              </div>
            </div>
          ) : (
            /* 开发模式（npm run tauri:dev）精准说明 */
            <div
              className="p-3 rounded-lg border space-y-2"
              style={{
                backgroundColor: theme.ui.appBg,
                borderColor: theme.ui.border,
              }}
            >
              <div className="font-semibold" style={{ color: theme.ui.accent }}>
                当前检测到开发模式（npm run tauri:dev）
              </div>
              <p className="leading-relaxed" style={{ color: theme.ui.textMuted }}>
                开发模式下运行的是无 `.app` 包壳的裸进程，macOS 会按<b>启动它的宿主终端或 IDE</b>（如 Terminal / NexoTerm / Antigravity）校验磁盘权限：
              </p>
              <ul className="list-disc pl-4 space-y-1" style={{ color: theme.ui.textPrimary }}>
                <li>方式 A：在系统设置中勾选你启动命令所用的<b>终端 / IDE</b>；</li>
                <li>方式 B：直接运行打包后的 <code>NexoDisk.app</code> 并将其拖入授权列表。</li>
              </ul>
              <div className="pt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={openFullDiskAccess}
                  className="px-2.5 py-1.5 rounded-md border flex items-center gap-1 font-medium"
                  style={{
                    backgroundColor: theme.ui.surfaceBg,
                    borderColor: theme.ui.accent,
                    color: theme.ui.accent,
                  }}
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>打开系统设置</span>
                </button>
                <button
                  type="button"
                  onClick={revealAppBundle}
                  className="px-2.5 py-1.5 rounded-md border flex items-center gap-1"
                  style={{
                    backgroundColor: theme.ui.surfaceBg,
                    borderColor: theme.ui.border,
                    color: theme.ui.textPrimary,
                  }}
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>
                    {runtimeEnv?.appBundlePath ? "Finder 定位 NexoDisk.app" : "Finder 定位进程"}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div
          className="px-4 py-3 border-t flex items-center justify-between gap-2"
          style={{ borderColor: theme.ui.border }}
        >
          <button
            type="button"
            onClick={closeAuthGuide}
            className="px-3 py-1.5 rounded-md border"
            style={{
              backgroundColor: theme.ui.appBg,
              borderColor: theme.ui.border,
              color: theme.ui.textMuted,
            }}
          >
            稍后再说
          </button>
          <button
            type="button"
            onClick={() => void recheckPermissions()}
            className="px-3.5 py-1.5 rounded-md font-semibold flex items-center gap-1.5"
            style={{
              backgroundColor: theme.ui.safe,
              color: "#06201c",
            }}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>我已添加授权，立即复检</span>
          </button>
        </div>
      </div>
    </div>
  );
}
