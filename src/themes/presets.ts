export interface DiskTheme {
  id: string;
  name: string;
  isDark: boolean;
  swatches: [string, string, string, string, string];
  ui: {
    appBg: string;
    titlebarBg: string;
    surfaceBg: string;
    elevatedBg: string;
    hoverBg: string;
    border: string;
    accent: string;
    accentSoft: string;
    textPrimary: string;
    textMuted: string;
    safe: string;
    safeSoft: string;
    warn: string;
    warnSoft: string;
    danger: string;
    dangerSoft: string;
    purple: string;
    purpleSoft: string;
  };
}

/**
 * 延续 NexoTerm 6 套经典磨砂哑光色板（零反光、克制高对比）
 */
export const DISK_THEMES: DiskTheme[] = [
  {
    id: "midnight-aurora",
    name: "Midnight Aurora",
    isDark: true,
    swatches: ["#0b0f1a", "#38bdf8", "#2dd4bf", "#a78bfa", "#fbbf24"],
    ui: {
      appBg: "#0b0f1a",
      titlebarBg: "#090d16",
      surfaceBg: "#111827",
      elevatedBg: "#161f33",
      hoverBg: "rgba(148, 163, 184, 0.08)",
      border: "rgba(148, 163, 184, 0.14)",
      accent: "#38bdf8",
      accentSoft: "rgba(56, 189, 248, 0.15)",
      textPrimary: "#e2e8f0",
      textMuted: "#7f8ea3",
      safe: "#2dd4bf",
      safeSoft: "rgba(45, 212, 191, 0.14)",
      warn: "#fbbf24",
      warnSoft: "rgba(251, 191, 36, 0.14)",
      danger: "#f87171",
      dangerSoft: "rgba(248, 113, 113, 0.14)",
      purple: "#a78bfa",
      purpleSoft: "rgba(167, 139, 250, 0.16)",
    },
  },
  {
    id: "obsidian-emerald",
    name: "Obsidian Emerald",
    isDark: true,
    swatches: ["#111214", "#10b981", "#38bdf8", "#a1a1aa", "#f59e0b"],
    ui: {
      appBg: "#111214",
      titlebarBg: "#0c0d0f",
      surfaceBg: "#18191d",
      elevatedBg: "#22242a",
      hoverBg: "rgba(255, 255, 255, 0.05)",
      border: "rgba(255, 255, 255, 0.1)",
      accent: "#10b981",
      accentSoft: "rgba(16, 185, 129, 0.16)",
      textPrimary: "#f4f4f5",
      textMuted: "#8e929b",
      safe: "#34d399",
      safeSoft: "rgba(52, 211, 153, 0.14)",
      warn: "#fbbf24",
      warnSoft: "rgba(251, 191, 36, 0.14)",
      danger: "#f87171",
      dangerSoft: "rgba(248, 113, 113, 0.14)",
      purple: "#c084fc",
      purpleSoft: "rgba(192, 132, 252, 0.16)",
    },
  },
  {
    id: "solarized-dark",
    name: "Solarized Dark",
    isDark: true,
    swatches: ["#002b36", "#2aa198", "#268bd2", "#6c71c4", "#b58900"],
    ui: {
      appBg: "#002b36",
      titlebarBg: "#00212b",
      surfaceBg: "#073642",
      elevatedBg: "#0d4352",
      hoverBg: "rgba(147, 161, 161, 0.1)",
      border: "rgba(147, 161, 161, 0.18)",
      accent: "#2aa198",
      accentSoft: "rgba(42, 161, 152, 0.2)",
      textPrimary: "#eee8d5",
      textMuted: "#839496",
      safe: "#859900",
      safeSoft: "rgba(133, 153, 0, 0.2)",
      warn: "#b58900",
      warnSoft: "rgba(181, 137, 0, 0.2)",
      danger: "#dc322f",
      dangerSoft: "rgba(220, 50, 47, 0.2)",
      purple: "#6c71c4",
      purpleSoft: "rgba(108, 113, 196, 0.22)",
    },
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    isDark: true,
    swatches: ["#1a1b26", "#7aa2f7", "#73daca", "#bb9af7", "#e0af68"],
    ui: {
      appBg: "#1a1b26",
      titlebarBg: "#16161e",
      surfaceBg: "#1f2335",
      elevatedBg: "#292e42",
      hoverBg: "rgba(122, 162, 247, 0.08)",
      border: "rgba(169, 177, 214, 0.14)",
      accent: "#7aa2f7",
      accentSoft: "rgba(122, 162, 247, 0.18)",
      textPrimary: "#c0caf5",
      textMuted: "#7982a9",
      safe: "#73daca",
      safeSoft: "rgba(115, 218, 202, 0.16)",
      warn: "#e0af68",
      warnSoft: "rgba(224, 175, 104, 0.16)",
      danger: "#f7768e",
      dangerSoft: "rgba(247, 118, 142, 0.16)",
      purple: "#bb9af7",
      purpleSoft: "rgba(187, 154, 247, 0.18)",
    },
  },
  {
    id: "catppuccin-mocha",
    name: "Catppuccin Mocha",
    isDark: true,
    swatches: ["#1e1e2e", "#89b4fa", "#94e2d5", "#cba6f7", "#f9e2af"],
    ui: {
      appBg: "#1e1e2e",
      titlebarBg: "#181825",
      surfaceBg: "#242437",
      elevatedBg: "#313244",
      hoverBg: "rgba(205, 214, 244, 0.06)",
      border: "rgba(205, 214, 244, 0.13)",
      accent: "#89b4fa",
      accentSoft: "rgba(137, 180, 250, 0.18)",
      textPrimary: "#cdd6f4",
      textMuted: "#9399b2",
      safe: "#94e2d5",
      safeSoft: "rgba(148, 226, 213, 0.16)",
      warn: "#f9e2af",
      warnSoft: "rgba(249, 226, 175, 0.15)",
      danger: "#f38ba8",
      dangerSoft: "rgba(243, 139, 168, 0.16)",
      purple: "#cba6f7",
      purpleSoft: "rgba(203, 166, 247, 0.18)",
    },
  },
  {
    id: "daylight-paper",
    name: "Daylight Paper",
    isDark: false,
    swatches: ["#f8fafc", "#0284c7", "#0d9488", "#7c3aed", "#d97706"],
    ui: {
      appBg: "#f8fafc",
      titlebarBg: "#f1f5f9",
      surfaceBg: "#ffffff",
      elevatedBg: "#eef2f6",
      hoverBg: "rgba(15, 23, 42, 0.04)",
      border: "rgba(15, 23, 42, 0.11)",
      accent: "#0284c7",
      accentSoft: "rgba(2, 132, 199, 0.12)",
      textPrimary: "#0f172a",
      textMuted: "#64748b",
      safe: "#0d9488",
      safeSoft: "rgba(13, 148, 136, 0.12)",
      warn: "#d97706",
      warnSoft: "rgba(217, 119, 6, 0.12)",
      danger: "#dc2626",
      dangerSoft: "rgba(220, 38, 38, 0.11)",
      purple: "#7c3aed",
      purpleSoft: "rgba(124, 58, 237, 0.12)",
    },
  },
];

export function getThemeById(id: string): DiskTheme {
  return DISK_THEMES.find((t) => t.id === id) ?? DISK_THEMES[0];
}
