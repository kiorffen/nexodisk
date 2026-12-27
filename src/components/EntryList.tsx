import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  FolderOpen,
  Loader2,
  Lock,
  Search,
  Sparkles,
} from "lucide-react";
import { useDiskStore } from "../store/useDiskStore";
import type { DiskTheme } from "../themes/presets";
import type { ScanEntry, SortKey } from "../types/disk";
import { formatBytes, getRiskStyle } from "../utils/format";

interface EntryListProps {
  theme: DiskTheme;
}

const SORT_LABELS: Record<SortKey, string> = {
  size: "按占用体积",
  risk: "按安全优先",
  stale: "按久未使用",
};

export function EntryList({ theme }: EntryListProps) {
  const {
    volumes,
    activeVolumeMount,
    report,
    scanning,
    scanProgress,
    navTab,
    sortBy,
    setSortBy,
    searchQuery,
    setSearchQuery,
    activeEntryId,
    setActiveEntryId,
    selectedIds,
    toggleSelectEntry,
    scanDirectory,
    cancelScan,
    goBackDirectory,
    browseHistory,
    openAuthGuide,
  } = useDiskStore();

  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const currentVolume =
    volumes.find((v) => v.mountPoint === activeVolumeMount) ?? volumes[0];

  const entries = report?.entries ?? [];

  const filteredEntries = useMemo(() => {
    let list = [...entries];
    if (navTab === "safe") list = list.filter((e) => e.risk === "safe");
    if (navTab === "warn") list = list.filter((e) => e.risk === "warn");
    if (navTab === "dev") list = list.filter((e) => e.category === "dev" || e.category === "ai");
    if (navTab === "unknown") list = list.filter((e) => e.source === "unknown" || e.source === "ai");

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.displayPath.toLowerCase().includes(q) ||
          e.categoryLabel.toLowerCase().includes(q),
      );
    }

    if (sortBy === "size") {
      list.sort((a, b) => b.sizeBytes - a.sizeBytes);
    } else if (sortBy === "risk") {
      const weight = { safe: 0, warn: 1, protected: 2 };
      list.sort((a, b) => weight[a.risk] - weight[b.risk] || b.sizeBytes - a.sizeBytes);
    } else {
      list.sort(
        (a, b) =>
          (b.lastModifiedDays ?? -1) - (a.lastModifiedDays ?? -1) || b.sizeBytes - a.sizeBytes,
      );
    }
    return list;
  }, [entries, navTab, searchQuery, sortBy]);

  const maxBytes = useMemo(
    () => Math.max(...entries.map((e) => e.sizeBytes), 1),
    [entries],
  );

  // 顶部三色进度条计算
  const safeBytes = entries
    .filter((e) => e.risk === "safe")
    .reduce((s, e) => s + e.sizeBytes, 0);
  const warnBytes = entries
    .filter((e) => e.risk === "warn")
    .reduce((s, e) => s + e.sizeBytes, 0);

  const volTotal = currentVolume?.totalBytes || 1;
  const volUsed = currentVolume?.usedBytes || 0;
  const volAvail = currentVolume?.availableBytes || 0;
  const otherUsed = Math.max(0, volUsed - safeBytes - warnBytes);

  const pctOther = Math.min(100, (otherUsed / volTotal) * 100);
  const pctWarn = Math.min(100 - pctOther, (warnBytes / volTotal) * 100);
  const pctSafe = Math.min(100 - pctOther - pctWarn, (safeBytes / volTotal) * 100);

  const handleDrillDown = (entry: ScanEntry, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!entry.isDir) return;
    void scanDirectory(entry.path, true);
  };

  return (
    <main
      className="flex-1 min-w-0 flex flex-col border-r relative"
      style={{
        backgroundColor: theme.ui.appBg,
        borderColor: theme.ui.border,
      }}
    >
      {/* 顶部物理容量分布卡片 */}
      <div className="p-4 border-b space-y-2.5 shrink-0" style={{ borderColor: theme.ui.border }}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {report?.mode === "directory" && (
              <button
                type="button"
                onClick={goBackDirectory}
                title="返回上一层"
                className="h-6 px-2 rounded border flex items-center gap-1 text-xs transition hover:opacity-90"
                style={{
                  backgroundColor: theme.ui.surfaceBg,
                  borderColor: theme.ui.border,
                  color: theme.ui.accent,
                }}
              >
                <ArrowLeft className="w-3 h-3" />
                <span>{browseHistory.length > 0 ? "返回" : "总览"}</span>
              </button>
            )}
            <span className="font-semibold truncate" style={{ color: theme.ui.textPrimary }}>
              {report?.mode === "directory"
                ? `目录透视：${report.targetPath}`
                : `${currentVolume?.name ?? "Macintosh HD"} 空间分布`}
            </span>
          </div>
          <div className="font-mono text-xs shrink-0">
            <span style={{ color: theme.ui.safe }}>可安全立省 {formatBytes(safeBytes)}</span>
            <span className="mx-1.5" style={{ color: theme.ui.border }}>|</span>
            <span style={{ color: theme.ui.textMuted }}>
              已用 {formatBytes(volUsed)} / 余 {formatBytes(volAvail)}
            </span>
          </div>
        </div>

        {/* 哑光三段容量条 */}
        <div
          className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5"
          style={{ backgroundColor: theme.ui.elevatedBg }}
        >
          <div
            title={`其他系统与文件 ${formatBytes(otherUsed)}`}
            style={{ width: `${pctOther}%`, backgroundColor: "#475569" }}
            className="h-full transition-all duration-300"
          />
          <div
            title={`谨慎评估项 ${formatBytes(warnBytes)}`}
            style={{ width: `${pctWarn}%`, backgroundColor: theme.ui.warn }}
            className="h-full transition-all duration-300"
          />
          <div
            title={`安全可清理项 ${formatBytes(safeBytes)}`}
            style={{ width: `${pctSafe}%`, backgroundColor: theme.ui.safe }}
            className="h-full transition-all duration-300"
          />
        </div>

        {/* 完全磁盘访问权限友好提示条 */}
        {report && !report.hasFullDiskAccess && (
          <div
            className="px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: theme.ui.warnSoft,
              borderColor: theme.ui.border,
            }}
          >
            <span className="flex items-center gap-2 min-w-0" style={{ color: theme.ui.textPrimary }}>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: theme.ui.warn }} />
              <span className="truncate">
                未授予「完全磁盘访问权限」，部分受保护目录（Safari / 邮件等）已自动跳过
              </span>
            </span>
            <button
              type="button"
              onClick={openAuthGuide}
              className="shrink-0 px-2 py-1 rounded border text-[11px] font-medium transition hover:opacity-90"
              style={{
                backgroundColor: theme.ui.surfaceBg,
                borderColor: theme.ui.warn,
                color: theme.ui.warn,
              }}
            >
              前往授权
            </button>
          </div>
        )}
      </div>

      {/* 过滤与自定义哑光排序工具栏 */}
      <div
        className="px-4 py-2 border-b flex items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: theme.ui.surfaceBg,
          borderColor: theme.ui.border,
        }}
      >
        <div className="relative flex-1 max-w-xs">
          <Search
            className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: theme.ui.textMuted }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="过滤目录名、路径或分类..."
            className="w-full h-7 pl-8 pr-2.5 rounded-md border text-xs outline-none"
            style={{
              backgroundColor: theme.ui.appBg,
              borderColor: theme.ui.border,
              color: theme.ui.textPrimary,
            }}
          />
        </div>

        <div className="flex items-center gap-2">
          {report && (
            <span className="hidden xl:inline font-mono text-[11px]" style={{ color: theme.ui.textMuted }}>
              {(report.durationMs / 1000).toFixed(2)}s · {report.scannedFiles.toLocaleString()} 文件
            </span>
          )}
          {/* 自定义哑光排序菜单 */}
          <div className="relative" ref={sortRef}>
            <button
              type="button"
              onClick={() => setSortOpen((v) => !v)}
              className="h-7 px-2.5 rounded-md border flex items-center gap-1.5 text-xs transition"
              style={{
                backgroundColor: theme.ui.appBg,
                borderColor: theme.ui.border,
                color: theme.ui.textPrimary,
              }}
            >
              <span>{SORT_LABELS[sortBy]}</span>
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {sortOpen && (
              <div
                className="absolute right-0 mt-1 w-36 rounded-lg border p-1 z-30 shadow-xl"
                style={{
                  backgroundColor: theme.ui.elevatedBg,
                  borderColor: theme.ui.border,
                }}
              >
                {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setSortBy(k);
                      setSortOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded text-xs transition"
                    style={{
                      backgroundColor: sortBy === k ? theme.ui.accentSoft : "transparent",
                      color: sortBy === k ? theme.ui.accent : theme.ui.textPrimary,
                    }}
                  >
                    {SORT_LABELS[k]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 方案 B：居中磨砂进度小弹窗（零列表抖动，带进度条与实时取消按钮） */}
      {scanning && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-4"
          style={{
            backgroundColor: theme.isDark ? "rgba(9, 13, 22, 0.56)" : "rgba(248, 250, 252, 0.65)",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border p-5 shadow-2xl space-y-4"
            style={{
              backgroundColor: theme.ui.elevatedBg,
              borderColor: theme.ui.border,
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: theme.ui.accentSoft }}
              >
                <Loader2 className="w-5 h-5 animate-spin" style={{ color: theme.ui.accent }} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold" style={{ color: theme.ui.textPrimary }}>
                  正在深度扫描本地磁盘
                </div>
                <div
                  className="text-xs font-mono truncate mt-0.5"
                  style={{ color: theme.ui.textMuted }}
                  title={scanProgress?.currentTarget}
                >
                  {scanProgress?.currentTarget ?? "正在并行读取 APFS 物理块..."}
                </div>
              </div>
            </div>

            {(() => {
              const total = Math.max(scanProgress?.total ?? 1, 1);
              const done = Math.min(scanProgress?.completed ?? 0, total);
              const pct = Math.max(6, Math.round((done / total) * 100));
              return (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span style={{ color: theme.ui.textMuted }}>
                      {scanProgress && scanProgress.foundBytes > 0
                        ? `已发现 ${formatBytes(scanProgress.foundBytes)}`
                        : "统计物理块占用中..."}
                    </span>
                    <span style={{ color: theme.ui.accent }}>{pct}%</span>
                  </div>
                  <div
                    className="h-2 w-full rounded-full overflow-hidden"
                    style={{ backgroundColor: theme.ui.appBg }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-150"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: theme.ui.accent,
                      }}
                    />
                  </div>
                </div>
              );
            })()}

            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[11px]" style={{ color: theme.ui.textMuted }}>
                纯本地并发扫描 · 无需 API Key
              </span>
              <button
                type="button"
                onClick={() => void cancelScan()}
                className="px-3 py-1 rounded-md border text-xs transition hover:opacity-90"
                style={{
                  backgroundColor: theme.ui.surfaceBg,
                  borderColor: theme.ui.border,
                  color: theme.ui.textMuted,
                }}
              >
                取消扫描
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 固定行高防抖动列表 */}
      <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: theme.ui.border }}>
        {!scanning && filteredEntries.length === 0 ? (
          <div
            className="h-full flex flex-col items-center justify-center p-8 text-center text-xs gap-2"
            style={{ color: theme.ui.textMuted }}
          >
            <span>当前筛选条件下没有占用项</span>
            <span className="opacity-70">可切换左侧分类，或点击顶栏「扫描目录」透视任意文件夹</span>
          </div>
        ) : (
          filteredEntries.map((entry) => {
            const risk = getRiskStyle(entry.risk, theme);
            const isActive = activeEntryId === entry.id;
            const checked = selectedIds.has(entry.id);
            const barPct = Math.max(4, Math.min(100, (entry.sizeBytes / maxBytes) * 100));

            return (
              <div
                key={entry.id}
                onClick={() => setActiveEntryId(entry.id)}
                className="disk-row px-4 flex items-center gap-3 cursor-pointer transition-colors"
                style={{
                  backgroundColor: isActive ? theme.ui.accentSoft : "transparent",
                  borderColor: theme.ui.border,
                }}
              >
                {/* 勾选框或保护锁图标 */}
                {entry.canDelete && entry.risk !== "protected" ? (
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelectEntry(entry.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-3.5 h-3.5 rounded shrink-0 cursor-pointer accent-teal-400"
                  />
                ) : (
                  <Lock
                    className="w-3.5 h-3.5 shrink-0 opacity-65"
                    style={{ color: entry.risk === "protected" ? theme.ui.danger : theme.ui.warn }}
                  />
                )}

                {/* 名称 + 路径 + 底部细微占比条 */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-xs font-medium truncate"
                      style={{ color: theme.ui.textPrimary }}
                    >
                      {entry.name}
                    </span>
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: risk.dot }}
                      title={risk.label}
                    />
                    {entry.aiVerdict && (
                      <span
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0"
                        style={{
                          backgroundColor: theme.ui.purpleSoft,
                          color: theme.ui.purple,
                        }}
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        AI
                      </span>
                    )}
                    {entry.source === "unknown" && !entry.aiVerdict && (
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] shrink-0"
                        style={{
                          backgroundColor: theme.ui.elevatedBg,
                          color: theme.ui.textMuted,
                        }}
                      >
                        待 AI 识别
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div
                      className="h-1 flex-1 rounded-full overflow-hidden"
                      style={{ backgroundColor: theme.ui.elevatedBg }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${barPct}%`,
                          backgroundColor: risk.color,
                          opacity: 0.78,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* 右侧体积与最近活跃 */}
                <div className="text-right shrink-0 w-24">
                  <div
                    className="font-mono text-xs font-semibold"
                    style={{ color: theme.ui.textPrimary }}
                  >
                    {formatBytes(entry.sizeBytes)}
                  </div>
                  <div className="text-[11px]" style={{ color: theme.ui.textMuted }}>
                    {entry.lastUsedLabel}
                  </div>
                </div>

                {/* 悬停绝对定位下钻按钮（防布局抖动） */}
                {entry.isDir && (
                  <div
                    className="row-hover-actions absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-1 rounded-md border shadow-md"
                    style={{
                      backgroundColor: theme.ui.elevatedBg,
                      borderColor: theme.ui.border,
                    }}
                  >
                    <button
                      type="button"
                      onClick={(e) => handleDrillDown(entry, e)}
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium"
                      style={{ color: theme.ui.accent }}
                    >
                      <FolderOpen className="w-3 h-3" />
                      <span>下钻</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </main>
  );
}
