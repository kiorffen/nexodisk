import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { useDiskStore } from "../store/useDiskStore";
import type { DiskTheme } from "../themes/presets";
import { formatBytes } from "../utils/format";

interface BottomBarProps {
  theme: DiskTheme;
}

export function BottomBar({ theme }: BottomBarProps) {
  const {
    report,
    appsReport,
    navTab,
    selectedIds,
    clearSelection,
    openConfirmClean,
    confirmCleanOpen,
    closeConfirmClean,
    executeClean,
    cleaning,
  } = useDiskStore();

  const entries = report?.entries ?? [];
  const safeBytes = entries
    .filter((e) => e.risk === "safe")
    .reduce((s, e) => s + e.sizeBytes, 0);
  const warnBytes = entries
    .filter((e) => e.risk === "warn")
    .reduce((s, e) => s + e.sizeBytes, 0);

  const selectedEntries = entries.filter((e) => selectedIds.has(e.id));
  const selectedBytes = selectedEntries.reduce((s, e) => s + e.sizeBytes, 0);
  const warnSelected = selectedEntries.filter((e) => e.risk === "warn");

  if (navTab === "apps") {
    return (
      <footer
        className="h-11 shrink-0 px-4 border-t flex items-center justify-between gap-4 text-xs select-none"
        style={{
          backgroundColor: theme.ui.titlebarBg,
          borderColor: theme.ui.border,
        }}
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: theme.ui.accent }} />
            <span style={{ color: theme.ui.textMuted }}>App 本体：</span>
            <span className="font-mono font-semibold" style={{ color: theme.ui.textPrimary }}>
              {formatBytes(appsReport?.totalBundleBytes ?? 0)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: theme.ui.purple }} />
            <span style={{ color: theme.ui.textMuted }}>关联数据：</span>
            <span className="font-mono font-semibold" style={{ color: theme.ui.textPrimary }}>
              {formatBytes(appsReport?.totalRelatedBytes ?? 0)}
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: theme.ui.warn }} />
            <span style={{ color: theme.ui.textMuted }}>吃灰(&gt;90天) / 从未打开：</span>
            <span className="font-mono font-semibold" style={{ color: theme.ui.warn }}>
              {appsReport?.stale90Count ?? 0} / {appsReport?.neverOpenedCount ?? 0} 款
            </span>
          </div>
        </div>
        <span className="font-mono text-[11px] truncate" style={{ color: theme.ui.textMuted }}>
          Spotlight 精准读取最后打开时间 · 右侧可单选清缓存或彻底卸载
        </span>
      </footer>
    );
  }

  return (
    <>
      <footer
        className="h-11 shrink-0 px-4 border-t flex items-center justify-between gap-4 text-xs select-none"
        style={{
          backgroundColor: theme.ui.titlebarBg,
          borderColor: theme.ui.border,
        }}
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: theme.ui.safe }} />
            <span style={{ color: theme.ui.textMuted }}>安全可清：</span>
            <span className="font-mono font-semibold" style={{ color: theme.ui.safe }}>
              {formatBytes(safeBytes)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: theme.ui.warn }} />
            <span style={{ color: theme.ui.textMuted }}>谨慎评估：</span>
            <span className="font-mono font-semibold" style={{ color: theme.ui.warn }}>
              {formatBytes(warnBytes)}
            </span>
          </div>
          <span className="hidden lg:inline font-mono truncate" style={{ color: theme.ui.textMuted }}>
            · APFS 物理块统计
            {report && report.cloudSkippedTotal > 0
              ? ` · 已跳过 ${report.cloudSkippedTotal} 个 iCloud 云端占位文件`
              : " · 默认移至废纸篓可还原"}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {selectedEntries.length > 0 ? (
            <>
              <span style={{ color: theme.ui.textMuted }}>
                已选 <b style={{ color: theme.ui.textPrimary }}>{selectedEntries.length}</b> 项 ·{" "}
                <b style={{ color: theme.ui.safe }}>{formatBytes(selectedBytes)}</b>
              </span>
              <button
                type="button"
                onClick={clearSelection}
                className="px-2 py-1 rounded text-[11px] hover:underline"
                style={{ color: theme.ui.textMuted }}
              >
                清空
              </button>
            </>
          ) : (
            <span style={{ color: theme.ui.textMuted }}>勾选左侧项目准备清理</span>
          )}

          <button
            type="button"
            disabled={selectedEntries.length === 0 || cleaning}
            onClick={openConfirmClean}
            className="h-7 px-3 rounded-md font-semibold flex items-center gap-1.5 transition disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              backgroundColor: theme.ui.safe,
              color: "#06201c",
            }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>
              {selectedEntries.length > 0
                ? `移至废纸篓 (${formatBytes(selectedBytes)})`
                : "移至废纸篓"}
            </span>
          </button>
        </div>
      </footer>

      {/* 清理前二次安全确认弹窗 */}
      {confirmCleanOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.6)" }}
        >
          <div
            className="w-full max-w-lg rounded-xl border shadow-2xl overflow-hidden"
            style={{
              backgroundColor: theme.ui.surfaceBg,
              borderColor: theme.ui.border,
            }}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between"
              style={{ borderColor: theme.ui.border }}
            >
              <span className="text-sm font-semibold" style={{ color: theme.ui.textPrimary }}>
                确认移至 macOS 废纸篓
              </span>
              <button
                type="button"
                onClick={closeConfirmClean}
                style={{ color: theme.ui.textMuted }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <p style={{ color: theme.ui.textMuted }}>
                以下 <b style={{ color: theme.ui.textPrimary }}>{selectedEntries.length}</b>{" "}
                个项目（共 <b style={{ color: theme.ui.safe }}>{formatBytes(selectedBytes)}</b>
                ）将被安全送入 macOS 废纸篓，不会永久粉碎，你随时可在废纸篓中「放回原处」。
              </p>

              {warnSelected.length > 0 && (
                <div
                  className="p-2.5 rounded-lg border flex items-start gap-2"
                  style={{
                    backgroundColor: theme.ui.warnSoft,
                    borderColor: theme.ui.warn,
                  }}
                >
                  <AlertTriangle
                    className="w-4 h-4 shrink-0 mt-0.5"
                    style={{ color: theme.ui.warn }}
                  />
                  <div style={{ color: theme.ui.textPrimary }}>
                    本次包含 <b>{warnSelected.length}</b> 项「谨慎评估」目录，请确认已阅读右侧影响说明。
                  </div>
                </div>
              )}

              <div
                className="max-h-52 overflow-y-auto rounded-lg border divide-y"
                style={{
                  backgroundColor: theme.ui.appBg,
                  borderColor: theme.ui.border,
                }}
              >
                {selectedEntries.map((item) => (
                  <div
                    key={item.id}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                    style={{ borderColor: theme.ui.border }}
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate" style={{ color: theme.ui.textPrimary }}>
                        {item.name}
                      </div>
                      <div className="font-mono text-[11px] truncate" style={{ color: theme.ui.textMuted }}>
                        {item.displayPath}
                      </div>
                    </div>
                    <span className="font-mono font-semibold shrink-0" style={{ color: theme.ui.textPrimary }}>
                      {formatBytes(item.sizeBytes)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div
              className="px-4 py-3 border-t flex items-center justify-end gap-2"
              style={{ borderColor: theme.ui.border }}
            >
              <button
                type="button"
                onClick={closeConfirmClean}
                disabled={cleaning}
                className="px-3 py-1.5 rounded-md border text-xs"
                style={{
                  backgroundColor: theme.ui.appBg,
                  borderColor: theme.ui.border,
                  color: theme.ui.textMuted,
                }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={executeClean}
                disabled={cleaning}
                className="px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5"
                style={{
                  backgroundColor: theme.ui.safe,
                  color: "#06201c",
                }}
              >
                {cleaning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{cleaning ? "正在移入废纸篓..." : "确认移至废纸篓"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
