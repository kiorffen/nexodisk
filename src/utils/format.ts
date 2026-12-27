import type { DiskTheme } from "../themes/presets";
import type { RiskLevel } from "../types/disk";

/** 将字节数格式化为易读体积字符串 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  const digits = idx >= 3 ? 2 : idx >= 2 ? 1 : 0;
  return `${val.toFixed(digits)} ${units[idx]}`;
}

/** 根据安全等级返回中文文案与主题配色 */
export function getRiskStyle(risk: RiskLevel, theme: DiskTheme) {
  if (risk === "safe") {
    return {
      label: "安全可删",
      dot: theme.ui.safe,
      color: theme.ui.safe,
      bg: theme.ui.safeSoft,
    };
  }
  if (risk === "warn") {
    return {
      label: "谨慎评估",
      dot: theme.ui.warn,
      color: theme.ui.warn,
      bg: theme.ui.warnSoft,
    };
  }
  return {
    label: "核心保护",
    dot: theme.ui.danger,
    color: theme.ui.danger,
    bg: theme.ui.dangerSoft,
  };
}

/** 判断当前是否运行在 Tauri 桌面环境中 */
export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}
