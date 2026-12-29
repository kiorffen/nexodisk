import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  FolderSearch,
  HardDrive,
  Loader2,
  RefreshCw,
  Settings,
  Sparkles,
} from "lucide-react";
import { useDiskStore } from "../store/useDiskStore";
import type { DiskTheme } from "../themes/presets";
import { formatBytes } from "../utils/format";
import { LogoMark } from "./LogoMark";

interface TitleBarProps {
  theme: DiskTheme;
}

export function TitleBar({ theme }: TitleBarProps) {
  const {
    volumes,
    activeVolumeMount,
    report,
    navTab,
    scanning,
    appsScanning,
    aiScanning,
    runSmartScan,
    scanInstalledApps,
    scanDirectory,
    pickAndScanDirectory,
    runBatchAiScan,
    openSettings,
  } = useDiskStore();

  const [diskMenuOpen, setDiskMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setDiskMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const currentVolume =
    volumes.find((v) => v.mountPoint === activeVolumeMount) ?? volumes[0];

  const handleSelectVolume = async (mountPoint: string, isRoot: boolean) => {
    setDiskMenuOpen(false);
    if (isRoot) {
      await runSmartScan();
    } else {
      await scanDirectory(mountPoint, true);
    }
  };

  return (
    <header
      data-tauri-drag-region
      className="h-11 shrink-0 flex items-center justify-between pr-3 pl-[78px] border-b select-none"
      style={{
        backgroundColor: theme.ui.titlebarBg,
        borderColor: theme.ui.border,
      }}
    >
      {/* 左侧品牌 + 自定义哑光卷选择器 + 目录透视入口 */}
      <div className="flex items-center gap-2.5 min-w-0" data-no-drag="true">
        <div className="flex items-center gap-2 shrink-0">
          <LogoMark theme={theme} size={20} />
          <span
            className="text-xs font-semibold tracking-wide"
            style={{ color: theme.ui.textPrimary }}
          >
            NexoDisk
          </span>
        </div>

        {/* 自定义哑光磁盘切换器（绝不使用系统原生 select） */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setDiskMenuOpen((v) => !v)}
            className="h-7 px-2.5 rounded-md border flex items-center gap-2 text-xs transition hover:opacity-90"
            style={{
              backgroundColor: theme.ui.surfaceBg,
              borderColor: theme.ui.border,
              color: theme.ui.textPrimary,
            }}
          >
            <HardDrive className="w-3.5 h-3.5 shrink-0" style={{ color: theme.ui.safe }} />
            <span className="font-medium truncate max-w-[140px]">
              {currentVolume ? currentVolume.name : "Macintosh HD"}
            </span>
            {currentVolume && (
              <span className="font-mono text-[11px]" style={{ color: theme.ui.textMuted }}>
                余 {formatBytes(currentVolume.availableBytes)}
              </span>
            )}
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>

          {diskMenuOpen && (
            <div
              className="absolute left-0 mt-1.5 w-72 rounded-lg border p-1.5 z-40 shadow-2xl space-y-1"
              style={{
                backgroundColor: theme.ui.elevatedBg,
                borderColor: theme.ui.border,
              }}
            >
              <div
                className="px-2 py-1 text-[11px] font-medium"
                style={{ color: theme.ui.textMuted }}
              >
                选择扫描卷（主盘智能清理 / 外置盘目录透视）
              </div>
              {volumes.map((vol) => {
                const active =
                  (vol.isRoot && report?.mode === "smart") ||
                  (!vol.isRoot && report?.targetPath === vol.mountPoint);
                const pct = vol.totalBytes > 0 ? Math.round((vol.usedBytes / vol.totalBytes) * 100) : 0;
                return (
                  <button
                    key={vol.mountPoint}
                    type="button"
                    onClick={() => handleSelectVolume(vol.mountPoint, vol.isRoot)}
                    className="w-full text-left px-2.5 py-2 rounded-md text-xs transition flex flex-col gap-1"
                    style={{
                      backgroundColor: active ? theme.ui.accentSoft : "transparent",
                      color: theme.ui.textPrimary,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium truncate">
                        {vol.name} {vol.isRoot ? "(主系统盘)" : "(外置卷)"}
                      </span>
                      <span className="font-mono text-[11px]" style={{ color: theme.ui.textMuted }}>
                        {formatBytes(vol.availableBytes)} 可用
                      </span>
                    </div>
                    <div
                      className="h-1 w-full rounded-full overflow-hidden"
                      style={{ backgroundColor: theme.ui.appBg }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: pct > 85 ? theme.ui.danger : theme.ui.accent,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 任意目录透视选择按钮 */}
        <button
          type="button"
          onClick={pickAndScanDirectory}
          disabled={scanning}
          title="选择任意目录进行物理空间透视扫描"
          className="h-7 px-2.5 rounded-md border flex items-center gap-1.5 text-xs transition hover:opacity-90 disabled:opacity-40"
          style={{
            backgroundColor: theme.ui.surfaceBg,
            borderColor: theme.ui.border,
            color: theme.ui.textMuted,
          }}
        >
          <FolderSearch className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">扫描目录</span>
        </button>
      </div>

      {/* 右侧极简操作栏：AI 智能扫描 + 重新扫描 + 偏好设置 */}
      <div className="flex items-center gap-1.5" data-no-drag="true">
        <button
          type="button"
          onClick={runBatchAiScan}
          disabled={scanning || aiScanning || !report}
          title="使用配置的 AI 模型批量研判未知与高占用目录"
          className="h-7 px-2.5 rounded-md border flex items-center gap-1.5 text-xs font-medium transition hover:opacity-90 disabled:opacity-40"
          style={{
            backgroundColor: theme.ui.purpleSoft,
            borderColor: theme.ui.purple,
            color: theme.ui.purple,
          }}
        >
          {aiScanning ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          <span>{aiScanning ? "AI 分析中..." : "AI 智能扫描"}</span>
        </button>

        <button
          type="button"
          onClick={() =>
            navTab === "apps"
              ? scanInstalledApps()
              : report?.mode === "directory"
                ? scanDirectory(report.targetPath, false)
                : runSmartScan()
          }
          disabled={scanning || appsScanning}
          title="重新扫描当前视图"
          className="h-7 w-7 rounded-md border flex items-center justify-center transition hover:opacity-90 disabled:opacity-40"
          style={{
            backgroundColor: theme.ui.surfaceBg,
            borderColor: theme.ui.border,
            color: theme.ui.textMuted,
          }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${scanning || appsScanning ? "animate-spin" : ""}`} />
        </button>

        <button
          type="button"
          onClick={() => openSettings("ai")}
          title="偏好设置与 AI API Key 配置 (⌘,)"
          className="h-7 w-7 rounded-md border flex items-center justify-center transition hover:opacity-90"
          style={{
            backgroundColor: theme.ui.surfaceBg,
            borderColor: theme.ui.border,
            color: theme.ui.textMuted,
          }}
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
}
