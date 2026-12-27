import {
  Check,
  Copy,
  FolderOpen,
  Loader2,
  Lock,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { useDiskStore } from "../store/useDiskStore";
import type { DiskTheme } from "../themes/presets";
import { formatBytes, getRiskStyle } from "../utils/format";

interface InspectorPanelProps {
  theme: DiskTheme;
}

export function InspectorPanel({ theme }: InspectorPanelProps) {
  const {
    report,
    activeEntryId,
    selectedIds,
    toggleSelectEntry,
    aiInspectingId,
    runSingleAiInspect,
    revealInFinder,
    openInTerminal,
    scanDirectory,
  } = useDiskStore();

  const [copiedCmd, setCopiedCmd] = useState(false);

  const entry =
    report?.entries.find((e) => e.id === activeEntryId) ?? report?.entries[0] ?? null;

  if (!entry) {
    return (
      <aside
        className="w-80 xl:w-96 shrink-0 p-6 flex items-center justify-center text-xs text-center"
        style={{
          backgroundColor: theme.ui.surfaceBg,
          color: theme.ui.textMuted,
        }}
      >
        点击左侧任意目录或大文件，此处将实时展示安全删除评级、影响说明与 AI 深度研判。
      </aside>
    );
  }

  const risk = getRiskStyle(entry.risk, theme);
  const checked = selectedIds.has(entry.id);
  const inspectingThis = aiInspectingId === entry.id;

  const copySuggestedCommand = async () => {
    if (!entry.suggestedCommand) return;
    await navigator.clipboard.writeText(entry.suggestedCommand);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1800);
  };

  return (
    <aside
      className="w-80 xl:w-96 shrink-0 flex flex-col overflow-hidden"
      style={{ backgroundColor: theme.ui.surfaceBg }}
    >
      {/* 顶部标题、风险徽章与路径 */}
      <div className="p-4 border-b space-y-2.5 shrink-0" style={{ borderColor: theme.ui.border }}>
        <div className="flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium"
            style={{ backgroundColor: risk.bg, color: risk.color }}
          >
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: risk.dot }} />
            {risk.label}
          </span>
          <span className="font-mono text-sm font-bold" style={{ color: theme.ui.textPrimary }}>
            {formatBytes(entry.sizeBytes)}
          </span>
        </div>

        <div className="text-sm font-semibold leading-snug" style={{ color: theme.ui.textPrimary }}>
          {entry.name}
        </div>

        <div
          className="px-2.5 py-1.5 rounded-md border font-mono text-[11px] break-all select-text"
          style={{
            backgroundColor: theme.ui.appBg,
            borderColor: theme.ui.border,
            color: theme.ui.textMuted,
          }}
        >
          {entry.displayPath}
        </div>

        {/* 单项 AI 深度诊断按钮 */}
        <button
          type="button"
          onClick={() => runSingleAiInspect(entry)}
          disabled={inspectingThis}
          className="w-full py-1.5 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition hover:opacity-90 disabled:opacity-50"
          style={{
            backgroundColor: theme.ui.purpleSoft,
            borderColor: theme.ui.purple,
            color: theme.ui.purple,
          }}
        >
          {inspectingThis ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          <span>
            {inspectingThis
              ? "正在调用 AI 深度分析元数据..."
              : entry.aiVerdict
                ? "重新用 AI 深度分析此项"
                : "AI 深度分析此项（只发路径元数据）"}
          </span>
        </button>
      </div>

      {/* 中间滚动区：安全解释卡片 + AI 研判卡片 + 推荐命令 + 内部子项明细 */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {/* AI 专属研判说明（如有） */}
        {entry.aiVerdict && (
          <div
            className="rounded-lg border p-3 space-y-2 text-xs"
            style={{
              backgroundColor: theme.ui.purpleSoft,
              borderColor: theme.ui.purple,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="font-semibold flex items-center gap-1.5"
                style={{ color: theme.ui.purple }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                AI 深度研判（置信度：{entry.aiVerdict.confidence}）
              </span>
              <span className="font-mono text-[10px]" style={{ color: theme.ui.textMuted }}>
                {entry.aiVerdict.model}
              </span>
            </div>
            <p className="leading-relaxed" style={{ color: theme.ui.textPrimary }}>
              <b>建议：</b>
              {entry.aiVerdict.advice}
            </p>
          </div>
        )}

        {/* 透明可解释核心卡片 */}
        <div
          className="rounded-lg border p-3 space-y-2.5 text-xs"
          style={{
            backgroundColor: theme.ui.appBg,
            borderColor: theme.ui.border,
          }}
        >
          <div>
            <div className="font-semibold mb-0.5" style={{ color: theme.ui.textPrimary }}>
              它是什么？
            </div>
            <p className="leading-relaxed" style={{ color: theme.ui.textMuted }}>
              {entry.summary}
            </p>
          </div>
          <div className="pt-2 border-t" style={{ borderColor: theme.ui.border }}>
            <div className="font-semibold mb-0.5" style={{ color: risk.color }}>
              删除后有什么影响？
            </div>
            <p className="leading-relaxed" style={{ color: theme.ui.textPrimary }}>
              {entry.impact}
            </p>
          </div>
          <div
            className="pt-2 border-t grid grid-cols-2 gap-2 text-[11px]"
            style={{ borderColor: theme.ui.border }}
          >
            <div>
              <span style={{ color: theme.ui.textMuted }}>自动重建：</span>
              <span className="font-medium" style={{ color: theme.ui.textPrimary }}>
                {entry.rebuildable ? "✓ 支持" : "✕ 不可重建"}
              </span>
            </div>
            <div>
              <span style={{ color: theme.ui.textMuted }}>文件数量：</span>
              <span className="font-mono" style={{ color: theme.ui.textPrimary }}>
                {entry.fileCount.toLocaleString()}
              </span>
            </div>
            <div>
              <span style={{ color: theme.ui.textMuted }}>最近活跃：</span>
              <span className="font-mono" style={{ color: theme.ui.textPrimary }}>
                {entry.lastUsedLabel}
              </span>
            </div>
            {entry.cloudSkippedCount > 0 && (
              <div>
                <span style={{ color: theme.ui.textMuted }}>云端跳过：</span>
                <span className="font-mono" style={{ color: theme.ui.accent }}>
                  {entry.cloudSkippedCount} 个
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 推荐专用清理命令（如 docker system prune / pnpm store prune） */}
        {entry.suggestedCommand && (
          <div
            className="rounded-lg border p-2.5 space-y-1.5 text-xs"
            style={{
              backgroundColor: theme.ui.appBg,
              borderColor: theme.ui.border,
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold" style={{ color: theme.ui.accent }}>
                推荐专用清理命令
              </span>
              <button
                type="button"
                onClick={copySuggestedCommand}
                className="flex items-center gap-1 text-[11px]"
                style={{ color: theme.ui.textMuted }}
              >
                {copiedCmd ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCmd ? "已复制" : "复制"}</span>
              </button>
            </div>
            <code
              className="block px-2 py-1.5 rounded font-mono text-[11px]"
              style={{
                backgroundColor: theme.ui.elevatedBg,
                color: theme.ui.textPrimary,
              }}
            >
              {entry.suggestedCommand}
            </code>
          </div>
        )}

        {/* 内部大块子项明细（点击目录可继续下钻） */}
        {entry.children.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold" style={{ color: theme.ui.textMuted }}>
                内部最大子项 ({entry.children.length})
              </span>
              {entry.isDir && (
                <button
                  type="button"
                  onClick={() => scanDirectory(entry.path, true)}
                  className="text-[11px] hover:underline"
                  style={{ color: theme.ui.accent }}
                >
                  进入透视全部 →
                </button>
              )}
            </div>
            <div className="space-y-1.5">
              {entry.children.map((ch) => (
                <div
                  key={ch.path}
                  onClick={() => ch.isDir && scanDirectory(ch.path, true)}
                  className={`px-2.5 py-2 rounded-md border text-xs space-y-0.5 transition ${
                    ch.isDir ? "cursor-pointer hover:opacity-90" : ""
                  }`}
                  style={{
                    backgroundColor: theme.ui.appBg,
                    borderColor: theme.ui.border,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono truncate" style={{ color: theme.ui.textPrimary }}>
                      {ch.name}
                    </span>
                    <span
                      className="font-mono font-semibold shrink-0"
                      style={{ color: theme.ui.textPrimary }}
                    >
                      {formatBytes(ch.sizeBytes)}
                    </span>
                  </div>
                  <div className="text-[11px]" style={{ color: theme.ui.textMuted }}>
                    {ch.note}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 底部操作区：加入待清理队列 + Finder / NexoTerm 联动 */}
      <div className="p-3.5 border-t space-y-2 shrink-0" style={{ borderColor: theme.ui.border }}>
        <button
          type="button"
          disabled={!entry.canDelete || entry.risk === "protected"}
          onClick={() => toggleSelectEntry(entry.id)}
          className="w-full py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-45 disabled:cursor-not-allowed"
          style={
            !entry.canDelete || entry.risk === "protected"
              ? {
                  backgroundColor: theme.ui.elevatedBg,
                  borderColor: theme.ui.border,
                  color: theme.ui.textMuted,
                }
              : checked
                ? {
                    backgroundColor: theme.ui.elevatedBg,
                    borderColor: theme.ui.safe,
                    color: theme.ui.safe,
                  }
                : {
                    backgroundColor: theme.ui.safe,
                    borderColor: theme.ui.safe,
                    color: "#06201c",
                  }
          }
        >
          {!entry.canDelete || entry.risk === "protected" ? (
            <>
              <Lock className="w-3.5 h-3.5" />
              <span>
                {entry.risk === "protected"
                  ? "受系统白名单保护 · 禁止删除"
                  : "建议下钻子目录或使用推荐命令清理"}
              </span>
            </>
          ) : checked ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>已加入待清理队列（点击取消）</span>
            </>
          ) : (
            <>
              <Trash2 className="w-3.5 h-3.5" />
              <span>加入待清理队列（移至废纸篓）</span>
            </>
          )}
        </button>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => revealInFinder(entry.path)}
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
            onClick={() => openInTerminal(entry.path)}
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
  );
}
