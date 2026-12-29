import { AlertTriangle, Clock, FolderOpen, Loader2, Terminal, Trash2, X } from "lucide-react";
import { useState } from "react";
import { useDiskStore } from "../store/useDiskStore";
import type { DiskTheme } from "../themes/presets";
import { formatBytes } from "../utils/format";

interface AppInspectorPanelProps {
  theme: DiskTheme;
}

/**
 * 方案 A 专属右侧面板：应用卸载与关联残留透视检查器
 * 支持精确展示最近打开时间、自由勾选「仅清关联缓存」或「彻底卸载（本体 + 残留）」
 */
export function AppInspectorPanel({ theme }: AppInspectorPanelProps) {
  const {
    appsReport,
    activeAppId,
    appCheckedParts,
    toggleAppPart,
    selectAppPartsPreset,
    trashAppCheckedParts,
    cleaning,
    revealInFinder,
    openInTerminal,
  } = useDiskStore();

  const [confirmOpen, setConfirmOpen] = useState(false);

  const app =
    appsReport?.apps.find((a) => a.id === activeAppId) ?? appsReport?.apps[0] ?? null;

  if (!app) {
    return (
      <aside
        className="w-80 xl:w-96 shrink-0 p-6 flex items-center justify-center text-xs text-center"
        style={{
          backgroundColor: theme.ui.surfaceBg,
          color: theme.ui.textMuted,
        }}
      >
        点击左侧任意已安装应用，此处将展示精确最近打开时间、App 本体与关联缓存/数据明细，并支持按需清理或彻底卸载。
      </aside>
    );
  }

  const checkedIds = appCheckedParts[app.id] ?? [];
  const checkedParts = app.parts.filter((p) => checkedIds.includes(p.id));
  const checkedBytes = checkedParts.reduce((s, p) => s + p.sizeBytes, 0);
  const includesBundle = checkedParts.some((p) => p.kind === "bundle");
  const isStaleOrNever = app.lastOpenedDays === null || app.lastOpenedDays >= 90;

  const handleConfirmTrash = async () => {
    setConfirmOpen(false);
    await trashAppCheckedParts(app);
  };

  return (
    <>
      <aside
        className="w-80 xl:w-96 shrink-0 flex flex-col overflow-hidden"
        style={{ backgroundColor: theme.ui.surfaceBg }}
      >
        {/* 顶部标题、版本、Bundle ID */}
        <div className="p-4 border-b space-y-2 shrink-0" style={{ borderColor: theme.ui.border }}>
          <div className="flex items-center justify-between gap-2">
            <span
              className="px-2 py-0.5 rounded-md text-xs font-medium"
              style={{
                backgroundColor: theme.ui.accentSoft,
                color: theme.ui.accent,
              }}
            >
              v{app.version} · 已安装应用
            </span>
            <span className="font-mono text-sm font-bold" style={{ color: theme.ui.textPrimary }}>
              {formatBytes(app.totalBytes)}
            </span>
          </div>

          <div className="text-sm font-semibold leading-snug" style={{ color: theme.ui.textPrimary }}>
            {app.name}
          </div>

          {app.bundleId && (
            <div
              className="px-2.5 py-1 rounded-md border font-mono text-[11px] truncate select-text"
              style={{
                backgroundColor: theme.ui.appBg,
                borderColor: theme.ui.border,
                color: theme.ui.textMuted,
              }}
            >
              {app.bundleId}
            </div>
          )}
        </div>

        {/* 中部：最近打开时间 + 双层占用卡片 + 关联文件自由勾选 */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
          <div
            className="rounded-lg border p-3 space-y-2"
            style={{
              backgroundColor: theme.ui.appBg,
              borderColor: theme.ui.border,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5" style={{ color: theme.ui.textMuted }}>
                <Clock className="w-3.5 h-3.5" />
                <span>最近打开时间</span>
              </span>
              <span
                className="font-mono font-semibold"
                style={{ color: isStaleOrNever ? theme.ui.warn : theme.ui.textPrimary }}
              >
                {app.lastOpenedAt ?? "系统记录：从未打开"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: theme.ui.textMuted }}>应用程序本体</span>
              <span className="font-mono font-medium" style={{ color: theme.ui.accent }}>
                {formatBytes(app.bundleBytes)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: theme.ui.textMuted }}>关联缓存与数据</span>
              <span className="font-mono font-medium" style={{ color: theme.ui.purple }}>
                {formatBytes(app.relatedBytes)}
              </span>
            </div>
          </div>

          {/* 快捷勾选预设：仅选缓存 vs 全选彻底卸载 */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => selectAppPartsPreset(app, "cache-only")}
              className="py-1.5 px-2 rounded-md border font-medium transition hover:opacity-90"
              style={{
                backgroundColor: theme.ui.safeSoft,
                borderColor: theme.ui.border,
                color: theme.ui.safe,
              }}
            >
              仅选关联缓存
            </button>
            <button
              type="button"
              onClick={() => selectAppPartsPreset(app, "full-uninstall")}
              className="py-1.5 px-2 rounded-md border font-medium transition hover:opacity-90"
              style={{
                backgroundColor: theme.ui.warnSoft,
                borderColor: theme.ui.border,
                color: theme.ui.warn,
              }}
            >
              全选彻底卸载
            </button>
          </div>

          {/* 构成部件列表（可自由勾选） */}
          <div className="space-y-1.5">
            <div className="font-semibold" style={{ color: theme.ui.textMuted }}>
              应用构成与关联目录 ({app.parts.length})
            </div>
            {app.parts.map((part) => {
              const checked = checkedIds.includes(part.id);
              const badgeColor =
                part.kind === "bundle"
                  ? theme.ui.accent
                  : part.kind === "cache"
                    ? theme.ui.safe
                    : theme.ui.purple;
              return (
                <label
                  key={part.id}
                  className="flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition"
                  style={{
                    backgroundColor: theme.ui.appBg,
                    borderColor: checked ? badgeColor : theme.ui.border,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAppPart(app.id, part.id)}
                    className="mt-0.5 accent-teal-400 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium truncate" style={{ color: theme.ui.textPrimary }}>
                        {part.label}
                      </span>
                      <span className="font-mono font-semibold shrink-0" style={{ color: theme.ui.textPrimary }}>
                        {formatBytes(part.sizeBytes)}
                      </span>
                    </div>
                    <div
                      className="font-mono text-[11px] truncate mt-0.5"
                      style={{ color: theme.ui.textMuted }}
                      title={part.displayPath}
                    >
                      {part.displayPath}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* 底部操作区 */}
        <div className="p-3.5 border-t space-y-2 shrink-0" style={{ borderColor: theme.ui.border }}>
          <button
            type="button"
            disabled={checkedParts.length === 0 || cleaning}
            onClick={() => setConfirmOpen(true)}
            className="w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              backgroundColor: includesBundle ? theme.ui.warn : theme.ui.safe,
              color: "#06201c",
            }}
          >
            {cleaning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
            <span>
              {checkedParts.length === 0
                ? "请勾选上方要清理的项"
                : includesBundle
                  ? `移至废纸篓彻底卸载 (${formatBytes(checkedBytes)})`
                  : `仅清理关联缓存 (${formatBytes(checkedBytes)})`}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => revealInFinder(app.path)}
              className="py-1.5 rounded-md border flex items-center justify-center gap-1.5 transition hover:opacity-90"
              style={{
                backgroundColor: theme.ui.appBg,
                borderColor: theme.ui.border,
                color: theme.ui.textMuted,
              }}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Finder 显示</span>
            </button>
            <button
              type="button"
              onClick={() => openInTerminal(app.path)}
              className="py-1.5 rounded-md border flex items-center justify-center gap-1.5 transition hover:opacity-90"
              style={{
                backgroundColor: theme.ui.appBg,
                borderColor: theme.ui.border,
                color: theme.ui.textMuted,
              }}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>终端打开</span>
            </button>
          </div>
        </div>
      </aside>

      {/* 卸载/清理前二次确认弹窗 */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.6)" }}
          onClick={() => setConfirmOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border shadow-2xl overflow-hidden text-xs"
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
                {includesBundle ? `确认彻底卸载「${app.name}」` : `确认清理「${app.name}」关联数据`}
              </span>
              <button type="button" onClick={() => setConfirmOpen(false)} style={{ color: theme.ui.textMuted }}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {includesBundle && (
                <div
                  className="p-2.5 rounded-lg border flex items-start gap-2"
                  style={{ backgroundColor: theme.ui.warnSoft, borderColor: theme.ui.warn }}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.ui.warn }} />
                  <div style={{ color: theme.ui.textPrimary }}>
                    本次包含<b>应用程序本体</b>，将连同选中残留一并移入 macOS 废纸篓（如软件正在运行请先退出）。
                  </div>
                </div>
              )}

              <div
                className="max-h-48 overflow-y-auto rounded-lg border divide-y"
                style={{ backgroundColor: theme.ui.appBg, borderColor: theme.ui.border }}
              >
                {checkedParts.map((p) => (
                  <div
                    key={p.id}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                    style={{ borderColor: theme.ui.border }}
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate" style={{ color: theme.ui.textPrimary }}>
                        {p.label}
                      </div>
                      <div className="font-mono text-[11px] truncate" style={{ color: theme.ui.textMuted }}>
                        {p.displayPath}
                      </div>
                    </div>
                    <span className="font-mono font-semibold shrink-0" style={{ color: theme.ui.textPrimary }}>
                      {formatBytes(p.sizeBytes)}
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
                onClick={() => setConfirmOpen(false)}
                className="px-3 py-1.5 rounded-md border"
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
                onClick={handleConfirmTrash}
                className="px-3.5 py-1.5 rounded-md font-semibold"
                style={{
                  backgroundColor: includesBundle ? theme.ui.warn : theme.ui.safe,
                  color: "#06201c",
                }}
              >
                确认移至废纸篓 ({formatBytes(checkedBytes)})
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
