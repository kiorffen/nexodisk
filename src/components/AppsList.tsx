import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Loader2, Search } from "lucide-react";
import { useDiskStore } from "../store/useDiskStore";
import type { DiskTheme } from "../themes/presets";
import type { AppFilterKey, AppSortKey, InstalledAppEntry } from "../types/disk";
import { formatBytes } from "../utils/format";

interface AppsListProps {
  theme: DiskTheme;
}

const APP_SORT_LABELS: Record<AppSortKey, string> = {
  total: "按总占用降序",
  unused: "按最久未打开",
  bundle: "按 App 本体",
};

const APP_FILTERS: { id: AppFilterKey; label: string }[] = [
  { id: "all", label: "全部应用" },
  { id: "stale90", label: "▲ 吃灰 >90天" },
  { id: "never", label: "从未打开" },
  { id: "large", label: "> 1 GB" },
];

export function AppsList({ theme }: AppsListProps) {
  const {
    appsReport,
    appsScanning,
    activeAppId,
    setActiveAppId,
    appFilter,
    setAppFilter,
    appSort,
    setAppSort,
    appSearch,
    setAppSearch,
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

  const apps = appsReport?.apps ?? [];

  const filteredApps = useMemo(() => {
    let list = [...apps];
    if (appFilter === "stale90") {
      list = list.filter((a) => a.lastOpenedDays !== null && a.lastOpenedDays >= 90);
    } else if (appFilter === "never") {
      list = list.filter((a) => a.lastOpenedDays === null);
    } else if (appFilter === "large") {
      list = list.filter((a) => a.totalBytes >= 1024 ** 3);
    }

    if (appSearch.trim()) {
      const q = appSearch.toLowerCase();
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.bundleId.toLowerCase().includes(q) ||
          a.displayPath.toLowerCase().includes(q),
      );
    }

    if (appSort === "total") {
      list.sort((a, b) => b.totalBytes - a.totalBytes);
    } else if (appSort === "unused") {
      // 从未打开排最前，其次按未打开天数降序
      const score = (x: InstalledAppEntry) =>
        x.lastOpenedDays === null ? 999_999 : x.lastOpenedDays;
      list.sort((a, b) => score(b) - score(a) || b.totalBytes - a.totalBytes);
    } else {
      list.sort((a, b) => b.bundleBytes - a.bundleBytes);
    }
    return list;
  }, [apps, appFilter, appSearch, appSort]);

  const maxTotal = useMemo(
    () => Math.max(...apps.map((a) => a.totalBytes), 1),
    [apps],
  );

  const totalCombined =
    (appsReport?.totalBundleBytes ?? 0) + (appsReport?.totalRelatedBytes ?? 0);
  const bundleRatio =
    totalCombined > 0 ? ((appsReport?.totalBundleBytes ?? 0) / totalCombined) * 100 : 50;

  return (
    <main
      className="flex-1 min-w-0 flex flex-col border-r relative"
      style={{
        backgroundColor: theme.ui.appBg,
        borderColor: theme.ui.border,
      }}
    >
      {/* 顶部已装应用空间汇总卡片 */}
      <div className="p-4 border-b space-y-2.5 shrink-0" style={{ borderColor: theme.ui.border }}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold" style={{ color: theme.ui.textPrimary }}>
              已安装应用空间分布（/Applications）
            </span>
            {appsReport && (
              <span className="font-mono text-[11px]" style={{ color: theme.ui.textMuted }}>
                共 {appsReport.apps.length} 款 · {(appsReport.durationMs / 1000).toFixed(2)}s
              </span>
            )}
          </div>
          <div className="font-mono text-xs flex items-center gap-3">
            <span>
              <span style={{ color: theme.ui.accent }}>● 本体</span>{" "}
              <span style={{ color: theme.ui.textPrimary }}>
                {formatBytes(appsReport?.totalBundleBytes ?? 0)}
              </span>
            </span>
            <span>
              <span style={{ color: theme.ui.purple }}>● 关联数据</span>{" "}
              <span style={{ color: theme.ui.textPrimary }}>
                {formatBytes(appsReport?.totalRelatedBytes ?? 0)}
              </span>
            </span>
          </div>
        </div>

        {/* 双色汇总占比条（本体 vs 关联数据） */}
        <div
          className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5"
          style={{ backgroundColor: theme.ui.elevatedBg }}
        >
          <div
            style={{ width: `${bundleRatio}%`, backgroundColor: theme.ui.accent }}
            className="h-full transition-all duration-300"
          />
          <div
            style={{ width: `${Math.max(0, 100 - bundleRatio)}%`, backgroundColor: theme.ui.purple }}
            className="h-full transition-all duration-300"
          />
        </div>

        {/* 筛选胶囊 + 搜索 + 排序 */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {APP_FILTERS.map((f) => {
              const on = appFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAppFilter(f.id)}
                  className="px-2.5 py-1 rounded-md border font-medium transition"
                  style={{
                    backgroundColor: on ? theme.ui.accentSoft : theme.ui.surfaceBg,
                    borderColor: on ? theme.ui.accent : theme.ui.border,
                    color: on ? theme.ui.accent : theme.ui.textMuted,
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-44">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: theme.ui.textMuted }}
              />
              <input
                type="text"
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder="搜索应用或 Bundle ID..."
                className="w-full h-7 pl-8 pr-2.5 rounded-md border text-xs outline-none"
                style={{
                  backgroundColor: theme.ui.surfaceBg,
                  borderColor: theme.ui.border,
                  color: theme.ui.textPrimary,
                }}
              />
            </div>

            {/* 自定义哑光排序下拉 */}
            <div className="relative" ref={sortRef}>
              <button
                type="button"
                onClick={() => setSortOpen((v) => !v)}
                className="h-7 px-2.5 rounded-md border flex items-center gap-1.5 text-xs"
                style={{
                  backgroundColor: theme.ui.surfaceBg,
                  borderColor: theme.ui.border,
                  color: theme.ui.textPrimary,
                }}
              >
                <span>{APP_SORT_LABELS[appSort]}</span>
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
                  {(Object.keys(APP_SORT_LABELS) as AppSortKey[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setAppSort(k);
                        setSortOpen(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded text-xs transition"
                      style={{
                        backgroundColor: appSort === k ? theme.ui.accentSoft : "transparent",
                        color: appSort === k ? theme.ui.accent : theme.ui.textPrimary,
                      }}
                    >
                      {APP_SORT_LABELS[k]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 方案 B 风格统一的居中扫描小弹窗 */}
      {appsScanning && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-4"
          style={{
            backgroundColor: theme.isDark ? "rgba(9, 13, 22, 0.56)" : "rgba(248, 250, 252, 0.65)",
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border p-5 shadow-2xl space-y-3"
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
                  正在分析已安装应用与打开记录
                </div>
                <div className="text-xs mt-0.5" style={{ color: theme.ui.textMuted }}>
                  统计本体体积、关联数据并读取 Spotlight 最近打开时间...
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 固定行高防抖动应用列表 */}
      <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: theme.ui.border }}>
        {!appsScanning && filteredApps.length === 0 ? (
          <div
            className="h-full flex flex-col items-center justify-center p-8 text-center text-xs gap-1.5"
            style={{ color: theme.ui.textMuted }}
          >
            <span>当前筛选条件下没有匹配的已安装应用</span>
            <span className="opacity-70">可切换上方筛选胶囊查看全部应用</span>
          </div>
        ) : (
          filteredApps.map((app) => {
            const active = activeAppId === app.id;
            const isStaleOrNever =
              app.lastOpenedDays === null || app.lastOpenedDays >= 90;
            const pctBundle = Math.max(2, (app.bundleBytes / maxTotal) * 100);
            const pctRelated = (app.relatedBytes / maxTotal) * 100;

            return (
              <div
                key={app.id}
                onClick={() => setActiveAppId(app.id)}
                className="h-[52px] px-4 flex items-center gap-3 cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? theme.ui.accentSoft : "transparent",
                  borderColor: theme.ui.border,
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-xs font-medium truncate"
                      style={{ color: theme.ui.textPrimary }}
                    >
                      {app.name}
                    </span>
                    <span className="text-[11px] font-mono shrink-0" style={{ color: theme.ui.textMuted }}>
                      v{app.version}
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0"
                      style={
                        isStaleOrNever
                          ? { backgroundColor: theme.ui.warnSoft, color: theme.ui.warn }
                          : { backgroundColor: theme.ui.elevatedBg, color: theme.ui.textMuted }
                      }
                      title={app.lastOpenedAt ? `上次打开：${app.lastOpenedAt}` : "系统未记录打开时间"}
                    >
                      {app.lastOpenedLabel}
                    </span>
                  </div>

                  {/* 双色细分占比条：天蓝 = App 本体，柔紫 = 关联数据 */}
                  <div
                    className="mt-1.5 h-1.5 w-full rounded-full overflow-hidden flex gap-0.5"
                    style={{ backgroundColor: theme.ui.elevatedBg }}
                  >
                    <div
                      style={{ width: `${pctBundle}%`, backgroundColor: theme.ui.accent }}
                      className="h-full rounded-l-full"
                    />
                    {app.relatedBytes > 0 && (
                      <div
                        style={{ width: `${pctRelated}%`, backgroundColor: theme.ui.purple }}
                        className="h-full rounded-r-full"
                      />
                    )}
                  </div>
                </div>

                {/* 右侧总占用 + 本体明细 */}
                <div className="text-right shrink-0 w-28">
                  <div
                    className="font-mono text-xs font-semibold"
                    style={{ color: theme.ui.textPrimary }}
                  >
                    {formatBytes(app.totalBytes)}
                  </div>
                  <div className="text-[11px] font-mono" style={{ color: theme.ui.textMuted }}>
                    本体 {formatBytes(app.bundleBytes)}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </main>
  );
}
