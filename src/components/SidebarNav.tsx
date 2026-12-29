import {
  AppWindow,
  CheckSquare,
  Cpu,
  HardDrive,
  HelpCircle,
  KeyRound,
  Layers,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useDiskStore } from "../store/useDiskStore";
import type { DiskTheme } from "../themes/presets";
import type { NavTab } from "../types/disk";
import { formatBytes } from "../utils/format";

interface SidebarNavProps {
  theme: DiskTheme;
}

export function SidebarNav({ theme }: SidebarNavProps) {
  const {
    report,
    appsReport,
    navTab,
    setNavTab,
    selectAllSafe,
    settings,
    openSettings,
    runSmartScan,
  } = useDiskStore();

  const entries = report?.entries ?? [];
  const safeList = entries.filter((e) => e.risk === "safe");
  const warnList = entries.filter((e) => e.risk === "warn");
  const devList = entries.filter((e) => e.category === "dev" || e.category === "ai");
  const unknownList = entries.filter((e) => e.source === "unknown" || e.source === "ai");

  const safeBytes = safeList.reduce((s, e) => s + e.sizeBytes, 0);

  const items: {
    id: NavTab;
    label: string;
    count: number;
    icon: typeof Layers;
    dot?: string;
  }[] = [
    { id: "overview", label: "空间总览", count: entries.length, icon: Layers },
    { id: "safe", label: "安全可清", count: safeList.length, icon: ShieldCheck, dot: theme.ui.safe },
    { id: "warn", label: "谨慎评估", count: warnList.length, icon: ShieldAlert, dot: theme.ui.warn },
    { id: "dev", label: "开发者与 AI", count: devList.length, icon: Cpu, dot: theme.ui.accent },
    { id: "unknown", label: "未知 / AI 研判", count: unknownList.length, icon: HelpCircle, dot: theme.ui.purple },
  ];

  const isLocalAi =
    settings.ai.baseUrl.includes("localhost") || settings.ai.baseUrl.includes("127.0.0.1");
  const aiReady = isLocalAi || Boolean(settings.ai.apiKey.trim());

  return (
    <aside
      className="w-52 shrink-0 border-r flex flex-col justify-between p-3 select-none"
      style={{
        backgroundColor: theme.ui.surfaceBg,
        borderColor: theme.ui.border,
      }}
    >
      <div className="space-y-4">
        {/* 当前扫描模式标识 */}
        <div className="space-y-1">
          <div
            className="px-2 text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: theme.ui.textMuted }}
          >
            清理视图
          </div>
          <nav className="space-y-1">
            {items.map((item) => {
              const Icon = item.icon;
              const active = navTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setNavTab(item.id)}
                  className="w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-xs font-medium transition"
                  style={{
                    backgroundColor: active ? theme.ui.accentSoft : "transparent",
                    color: active ? theme.ui.accent : theme.ui.textPrimary,
                  }}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Icon
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: active ? theme.ui.accent : item.dot ?? theme.ui.textMuted }}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span
                    className="font-mono text-[11px] px-1.5 py-0.5 rounded"
                    style={{
                      backgroundColor: active ? "transparent" : theme.ui.appBg,
                      color: active ? theme.ui.accent : theme.ui.textMuted,
                    }}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* 方案 A：独立分组「应用管理 → 已装应用」 */}
        <div className="pt-3 border-t space-y-1" style={{ borderColor: theme.ui.border }}>
          <div
            className="px-2 text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: theme.ui.textMuted }}
          >
            应用管理
          </div>
          <button
            type="button"
            onClick={() => setNavTab("apps")}
            className="w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-xs font-medium transition"
            style={{
              backgroundColor: navTab === "apps" ? theme.ui.accentSoft : "transparent",
              color: navTab === "apps" ? theme.ui.accent : theme.ui.textPrimary,
            }}
          >
            <span className="flex items-center gap-2 truncate">
              <AppWindow
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: navTab === "apps" ? theme.ui.accent : theme.ui.accent }}
              />
              <span className="truncate">已装应用</span>
            </span>
            <span
              className="font-mono text-[11px] px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: navTab === "apps" ? "transparent" : theme.ui.appBg,
                color: navTab === "apps" ? theme.ui.accent : theme.ui.textMuted,
              }}
            >
              {appsReport ? appsReport.apps.length : "—"}
            </span>
          </button>
        </div>

        {/* 若当前在任意目录透视模式下，提供快捷返回主盘智能扫描 */}
        {report?.mode === "directory" && (
          <button
            type="button"
            onClick={runSmartScan}
            className="w-full px-2.5 py-2 rounded-lg border text-xs flex items-center gap-2 transition hover:opacity-90"
            style={{
              backgroundColor: theme.ui.appBg,
              borderColor: theme.ui.border,
              color: theme.ui.accent,
            }}
          >
            <HardDrive className="w-3.5 h-3.5 shrink-0" />
            <span>返回智能清理舱</span>
          </button>
        )}

        {/* APFS 本地快照提示卡片（如有检测到） */}
        {report && report.localSnapshots.length > 0 && (
          <div
            className="rounded-lg border p-2.5 space-y-1 text-[11px]"
            style={{
              backgroundColor: theme.ui.warnSoft,
              borderColor: theme.ui.border,
            }}
          >
            <div className="font-semibold" style={{ color: theme.ui.warn }}>
              检测到 {report.localSnapshots.length} 个 APFS 快照
            </div>
            <p className="leading-relaxed" style={{ color: theme.ui.textMuted }}>
              若删完文件可用空间未立即增加，属本地时间机器快照占用，系统会在需要空间时自动回收。
            </p>
          </div>
        )}
      </div>

      {/* 底部快捷预选与 AI Key 配置状态 */}
      <div className="space-y-2 pt-3 border-t" style={{ borderColor: theme.ui.border }}>
        <button
          type="button"
          onClick={selectAllSafe}
          disabled={safeList.length === 0}
          className="w-full px-2.5 py-2 rounded-lg border text-xs font-medium flex items-center justify-between transition hover:opacity-90 disabled:opacity-40"
          style={{
            backgroundColor: theme.ui.safeSoft,
            borderColor: theme.ui.border,
            color: theme.ui.safe,
          }}
        >
          <span className="flex items-center gap-1.5">
            <CheckSquare className="w-3.5 h-3.5" />
            <span>全选安全项</span>
          </span>
          <span className="font-mono text-[11px]">{formatBytes(safeBytes)}</span>
        </button>

        <button
          type="button"
          onClick={() => openSettings("ai")}
          className="w-full px-2.5 py-2 rounded-lg border text-xs flex items-center justify-between transition hover:opacity-90"
          style={{
            backgroundColor: theme.ui.appBg,
            borderColor: theme.ui.border,
            color: theme.ui.textMuted,
          }}
        >
          <span className="flex items-center gap-1.5 truncate">
            <KeyRound className="w-3.5 h-3.5 shrink-0" style={{ color: aiReady ? theme.ui.purple : theme.ui.textMuted }} />
            <span className="truncate">{aiReady ? settings.ai.model : "配置 AI API Key"}</span>
          </span>
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: aiReady ? theme.ui.safe : theme.ui.warn }}
          />
        </button>
      </div>
    </aside>
  );
}
