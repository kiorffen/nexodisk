import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import type {
  AiBatchItemResult,
  AiConfig,
  AiScanTarget,
  AiTestResult,
  AppFilterKey,
  AppSettings,
  AppSortKey,
  CleanResult,
  DiskVolume,
  InstalledAppEntry,
  InstalledAppsReport,
  NavTab,
  RuntimeEnvInfo,
  ScanEntry,
  ScanProgressEvent,
  ScanReport,
  SortKey,
} from "../types/disk";
import { formatBytes, isTauriRuntime } from "../utils/format";

const DEFAULT_SETTINGS: AppSettings = {
  themeId: "midnight-aurora",
  minUnknownMb: 150,
  staleProjectDays: 30,
  ai: {
    enabled: false,
    protocol: "openai",
    providerPreset: "openai",
    baseUrl: "https://api.openai.com/v1",
    apiKey: "",
    model: "gpt-4o-mini",
    maskUsername: true,
    maxBatchItems: 15,
  },
};

export interface ToastNotice {
  id: number;
  tone: "info" | "success" | "warn" | "error";
  text: string;
}

interface DiskState {
  settings: AppSettings;
  runtimeEnv: RuntimeEnvInfo | null;
  volumes: DiskVolume[];
  activeVolumeMount: string;
  report: ScanReport | null;
  // 目录透视历史栈（支持逐层下钻与返回）
  browseHistory: string[];
  scanning: boolean;
  scanProgress: ScanProgressEvent | null;
  // AI 分析状态
  aiScanning: boolean;
  aiInspectingId: string | null;
  // 已安装应用管理状态（方案 A）
  appsReport: InstalledAppsReport | null;
  appsScanning: boolean;
  activeAppId: string | null;
  appFilter: AppFilterKey;
  appSort: AppSortKey;
  appSearch: string;
  appCheckedParts: Record<string, string[]>;
  // UI 交互状态
  navTab: NavTab;
  sortBy: SortKey;
  searchQuery: string;
  activeEntryId: string | null;
  selectedIds: Set<string>;
  settingsOpen: boolean;
  settingsTab: "ai" | "appearance" | "system";
  authGuideOpen: boolean;
  confirmCleanOpen: boolean;
  cleaning: boolean;
  toast: ToastNotice | null;

  // Actions
  initApp: () => Promise<void>;
  refreshVolumes: () => Promise<void>;
  runSmartScan: () => Promise<void>;
  scanInstalledApps: () => Promise<void>;
  scanDirectory: (path: string, pushHistory?: boolean) => Promise<void>;
  cancelScan: () => Promise<void>;
  goBackDirectory: () => Promise<void>;
  pickAndScanDirectory: () => Promise<void>;
  setScanProgress: (ev: ScanProgressEvent) => void;

  setNavTab: (tab: NavTab) => void;
  setSortBy: (sort: SortKey) => void;
  setSearchQuery: (q: string) => void;
  setActiveEntryId: (id: string | null) => void;
  setActiveAppId: (id: string | null) => void;
  setAppFilter: (f: AppFilterKey) => void;
  setAppSort: (s: AppSortKey) => void;
  setAppSearch: (q: string) => void;
  toggleAppPart: (appId: string, partId: string) => void;
  selectAppPartsPreset: (app: InstalledAppEntry, mode: "cache-only" | "full-uninstall") => void;
  trashAppCheckedParts: (app: InstalledAppEntry) => Promise<void>;
  toggleSelectEntry: (id: string) => void;
  selectAllSafe: () => void;
  clearSelection: () => void;

  openSettings: (tab?: "ai" | "appearance" | "system") => void;
  closeSettings: () => void;
  openAuthGuide: () => void;
  closeAuthGuide: () => void;
  recheckPermissions: () => Promise<boolean>;
  revealAppBundle: () => Promise<void>;
  saveSettings: (next: AppSettings) => Promise<void>;
  setThemeId: (themeId: string) => Promise<void>;
  testAiConnection: (aiConfig: AiConfig) => Promise<AiTestResult>;

  runBatchAiScan: () => Promise<void>;
  runSingleAiInspect: (entry: ScanEntry) => Promise<void>;

  openConfirmClean: () => void;
  closeConfirmClean: () => void;
  executeClean: () => Promise<void>;

  revealInFinder: (path: string) => Promise<void>;
  openInTerminal: (path: string) => Promise<void>;
  openFullDiskAccess: () => Promise<void>;
  showToast: (tone: ToastNotice["tone"], text: string) => void;
  dismissToast: () => void;
}

function buildAiTarget(entry: ScanEntry): AiScanTarget {
  return {
    id: entry.id,
    name: entry.name,
    path: entry.path,
    sizeBytes: entry.sizeBytes,
    fileCount: entry.fileCount,
    lastModifiedDays: entry.lastModifiedDays,
    currentRisk: entry.risk,
    topChildren: entry.children.slice(0, 8).map((c) => `${c.name} (${formatBytes(c.sizeBytes)})`),
  };
}

function applyAiVerdicts(entries: ScanEntry[], results: AiBatchItemResult[]): ScanEntry[] {
  const map = new Map(results.map((r) => [r.id, r.verdict]));
  return entries.map((e) => {
    const verdict = map.get(e.id);
    if (!verdict) return e;
    return {
      ...e,
      risk: verdict.risk,
      source: "ai",
      rebuildable: verdict.rebuildable,
      summary: verdict.whatItIs,
      impact: verdict.deleteImpact,
      canDelete: e.canDelete && verdict.risk !== "protected",
      aiVerdict: verdict,
    };
  });
}

export const useDiskStore = create<DiskState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  runtimeEnv: null,
  volumes: [],
  activeVolumeMount: "/",
  report: null,
  browseHistory: [],
  scanning: false,
  scanProgress: null,
  aiScanning: false,
  aiInspectingId: null,
  appsReport: null,
  appsScanning: false,
  activeAppId: null,
  appFilter: "all",
  appSort: "total",
  appSearch: "",
  appCheckedParts: {},
  navTab: "overview",
  sortBy: "size",
  searchQuery: "",
  activeEntryId: null,
  selectedIds: new Set<string>(),
  settingsOpen: false,
  settingsTab: "ai",
  authGuideOpen: false,
  confirmCleanOpen: false,
  cleaning: false,
  toast: null,

  showToast: (tone, text) => {
    const id = Date.now();
    set({ toast: { id, tone, text } });
    window.setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 5200);
  },

  dismissToast: () => set({ toast: null }),

  initApp: async () => {
    if (!isTauriRuntime()) {
      get().showToast("warn", "当前处于纯浏览器预览模式，请通过 `npm run tauri:dev` 启动完整桌面扫描引擎。");
      return;
    }
    try {
      const [settings, volumes, runtimeEnv] = await Promise.all([
        invoke<AppSettings>("get_settings"),
        invoke<DiskVolume[]>("get_volumes"),
        invoke<RuntimeEnvInfo>("get_runtime_env"),
      ]);
      const rootVol = volumes.find((v) => v.isRoot) ?? volumes[0];
      set({
        settings,
        volumes,
        runtimeEnv,
        activeVolumeMount: rootVol?.mountPoint ?? "/",
      });
      await get().runSmartScan();
    } catch (err) {
      get().showToast("error", `初始化失败：${String(err)}`);
    }
  },

  refreshVolumes: async () => {
    if (!isTauriRuntime()) return;
    try {
      const volumes = await invoke<DiskVolume[]>("get_volumes");
      set({ volumes });
    } catch {
      // 忽略瞬时刷新错误
    }
  },

  runSmartScan: async () => {
    if (!isTauriRuntime()) return;
    const { settings } = get();
    set({
      scanning: true,
      scanProgress: {
        phase: "start",
        currentTarget: "正在启动 Rust APFS 并发扫描引擎...",
        completed: 0,
        total: 1,
        foundBytes: 0,
      },
      browseHistory: [],
      selectedIds: new Set<string>(),
    });

    try {
      const report = await invoke<ScanReport>("scan_smart", {
        minUnknownMb: settings.minUnknownMb,
        staleProjectDays: settings.staleProjectDays,
      });
      await get().refreshVolumes();
      set({
        report,
        scanning: false,
        scanProgress: null,
        activeVolumeMount: "/",
        activeEntryId: report.entries[0]?.id ?? null,
        navTab: "overview",
      });
    } catch (err) {
      set({ scanning: false, scanProgress: null });
      get().showToast("error", `扫描失败：${String(err)}`);
    }
  },

  scanInstalledApps: async () => {
    if (!isTauriRuntime()) return;
    set({ appsScanning: true });
    try {
      const appsReport = await invoke<InstalledAppsReport>("scan_installed_apps");
      // 默认为每款应用预勾选其「关联缓存」部件（不动本体，防止误卸载）
      const defaultChecked: Record<string, string[]> = {};
      for (const app of appsReport.apps) {
        defaultChecked[app.id] = app.parts
          .filter((p) => p.kind === "cache")
          .map((p) => p.id);
      }
      set({
        appsReport,
        appsScanning: false,
        activeAppId: appsReport.apps[0]?.id ?? null,
        appCheckedParts: defaultChecked,
      });
    } catch (err) {
      set({ appsScanning: false });
      get().showToast("error", `扫描已安装应用失败：${String(err)}`);
    }
  },

  scanDirectory: async (path, pushHistory = true) => {
    if (!isTauriRuntime()) return;
    const prevReport = get().report;
    const nextHistory = [...get().browseHistory];
    if (pushHistory && prevReport) {
      if (prevReport.mode === "smart") {
        nextHistory.push("__SMART__");
      } else if (prevReport.targetPath !== path) {
        nextHistory.push(prevReport.targetPath);
      }
    }

    set({
      scanning: true,
      scanProgress: {
        phase: "directory",
        currentTarget: `正在扫描目录 ${path}...`,
        completed: 0,
        total: 1,
        foundBytes: 0,
      },
      selectedIds: new Set<string>(),
    });

    try {
      const report = await invoke<ScanReport>("scan_directory", { path });
      set({
        report,
        browseHistory: nextHistory,
        scanning: false,
        scanProgress: null,
        activeEntryId: report.entries[0]?.id ?? null,
        navTab: "overview",
      });
    } catch (err) {
      set({ scanning: false, scanProgress: null });
      get().showToast("error", `${String(err)}`);
    }
  },

  cancelScan: async () => {
    if (!isTauriRuntime()) return;
    try {
      await invoke("cancel_scan");
      get().showToast("info", "正在中止当前扫描...");
    } catch {
      // 忽略取消瞬态错误
    }
  },

  goBackDirectory: async () => {
    const history = [...get().browseHistory];
    const prev = history.pop();
    if (!prev) {
      await get().runSmartScan();
      return;
    }
    set({ browseHistory: history });
    if (prev === "__SMART__") {
      await get().runSmartScan();
    } else {
      await get().scanDirectory(prev, false);
    }
  },

  pickAndScanDirectory: async () => {
    if (!isTauriRuntime()) return;
    try {
      const selected = await invoke<string | null>("pick_directory");
      if (selected) {
        await get().scanDirectory(selected, true);
      }
    } catch (err) {
      get().showToast("error", `选择目录失败：${String(err)}`);
    }
  },

  setScanProgress: (ev) => set({ scanProgress: ev }),

  setNavTab: (navTab) => {
    set({ navTab });
    // 首次进入「已装应用」时自动懒加载扫描，不影响主盘启动速度
    if (navTab === "apps" && !get().appsReport && !get().appsScanning) {
      void get().scanInstalledApps();
    }
  },
  setSortBy: (sortBy) => set({ sortBy }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setActiveEntryId: (activeEntryId) => set({ activeEntryId }),
  setActiveAppId: (activeAppId) => set({ activeAppId }),
  setAppFilter: (appFilter) => set({ appFilter }),
  setAppSort: (appSort) => set({ appSort }),
  setAppSearch: (appSearch) => set({ appSearch }),

  toggleAppPart: (appId, partId) => {
    const prev = get().appCheckedParts[appId] ?? [];
    const exists = prev.includes(partId);
    const next = exists ? prev.filter((id) => id !== partId) : [...prev, partId];
    set({
      appCheckedParts: {
        ...get().appCheckedParts,
        [appId]: next,
      },
    });
  },

  selectAppPartsPreset: (app, mode) => {
    const ids =
      mode === "full-uninstall"
        ? app.parts.map((p) => p.id)
        : app.parts.filter((p) => p.kind === "cache").map((p) => p.id);
    set({
      appCheckedParts: {
        ...get().appCheckedParts,
        [app.id]: ids,
      },
    });
  },

  trashAppCheckedParts: async (app) => {
    if (!isTauriRuntime()) return;
    const checkedIds = get().appCheckedParts[app.id] ?? [];
    const targetParts = app.parts.filter((p) => checkedIds.includes(p.id));
    if (targetParts.length === 0) return;

    set({ cleaning: true });
    try {
      const result = await invoke<CleanResult>("trash_paths", {
        paths: targetParts.map((p) => p.path),
      });
      const trashedSet = new Set(result.trashedPaths);
      const removedBundle = trashedSet.has(app.path);

      const currentApps = get().appsReport;
      if (currentApps) {
        const nextApps = currentApps.apps
          .map((item) => {
            if (item.id !== app.id) return item;
            if (removedBundle) return null;
            const leftParts = item.parts.filter((p) => !trashedSet.has(p.path));
            const relatedBytes = leftParts
              .filter((p) => p.kind !== "bundle")
              .reduce((s, p) => s + p.sizeBytes, 0);
            return {
              ...item,
              parts: leftParts,
              relatedBytes,
              totalBytes: item.bundleBytes + relatedBytes,
            };
          })
          .filter((x): x is InstalledAppEntry => x !== null);

        set({
          appsReport: {
            ...currentApps,
            totalBundleBytes: nextApps.reduce((s, a) => s + a.bundleBytes, 0),
            totalRelatedBytes: nextApps.reduce((s, a) => s + a.relatedBytes, 0),
            stale90Count: nextApps.filter(
              (a) => a.lastOpenedDays !== null && a.lastOpenedDays >= 90,
            ).length,
            neverOpenedCount: nextApps.filter((a) => a.lastOpenedDays === null).length,
            apps: nextApps,
          },
          activeAppId: removedBundle ? nextApps[0]?.id ?? null : app.id,
          appCheckedParts: {
            ...get().appCheckedParts,
            [app.id]: [],
          },
        });
      }

      await get().refreshVolumes();
      set({ cleaning: false });

      if (result.failed.length > 0) {
        get().showToast(
          "warn",
          `已移至废纸篓释放 ${formatBytes(result.freedBytes)}，另有 ${result.failed.length} 项失败（${result.failed[0].reason}）`,
        );
      } else {
        get().showToast(
          "success",
          removedBundle
            ? `已将 ${app.name} 及所选关联残留移至废纸篓，预计释放 ${formatBytes(result.freedBytes)}`
            : `已清理 ${app.name} 的所选关联数据，释放 ${formatBytes(result.freedBytes)}（保留应用本体）`,
        );
      }
    } catch (err) {
      set({ cleaning: false });
      get().showToast("error", `清理应用失败：${String(err)}`);
    }
  },

  toggleSelectEntry: (id) => {
    const entry = get().report?.entries.find((e) => e.id === id);
    if (!entry || !entry.canDelete || entry.risk === "protected") return;
    const next = new Set(get().selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    set({ selectedIds: next });
  },

  selectAllSafe: () => {
    const entries = get().report?.entries ?? [];
    const next = new Set(get().selectedIds);
    for (const e of entries) {
      if (e.risk === "safe" && e.canDelete) {
        next.add(e.id);
      }
    }
    set({ selectedIds: next });
    get().showToast("info", `已一键预选 ${next.size} 个安全可清理项`);
  },

  clearSelection: () => set({ selectedIds: new Set<string>() }),

  openSettings: (tab = "ai") => set({ settingsOpen: true, settingsTab: tab }),
  closeSettings: () => set({ settingsOpen: false }),
  openAuthGuide: () => set({ authGuideOpen: true }),
  closeAuthGuide: () => set({ authGuideOpen: false }),

  recheckPermissions: async () => {
    if (!isTauriRuntime()) return false;
    try {
      const granted = await invoke<boolean>("check_permissions");
      const currentReport = get().report;
      if (currentReport) {
        set({ report: { ...currentReport, hasFullDiskAccess: granted } });
      }
      if (granted) {
        set({ authGuideOpen: false });
        get().showToast("success", "已检测到完全磁盘访问权限！正在重新全盘扫描...");
        void get().runSmartScan();
      } else {
        get().showToast(
          "warn",
          "尚未生效。macOS 授予完全磁盘访问权限后，通常需要重启 NexoDisk 才能正式生效。",
        );
      }
      return granted;
    } catch (err) {
      get().showToast("error", String(err));
      return false;
    }
  },

  revealAppBundle: async () => {
    if (!isTauriRuntime()) return;
    try {
      const path = await invoke<string>("reveal_app_bundle");
      get().showToast("info", `已在 Finder 中高亮：${path}，可直接拖入系统设置列表`);
    } catch (err) {
      get().showToast("error", String(err));
    }
  },

  saveSettings: async (next) => {
    set({ settings: next });
    if (!isTauriRuntime()) return;
    try {
      await invoke("save_settings", { config: next });
      get().showToast("success", "设置已保存");
    } catch (err) {
      get().showToast("error", `保存设置失败：${String(err)}`);
    }
  },

  setThemeId: async (themeId) => {
    const next = { ...get().settings, themeId };
    await get().saveSettings(next);
  },

  testAiConnection: async (aiConfig) => {
    if (!isTauriRuntime()) {
      return {
        ok: false,
        latencyMs: 0,
        message: "浏览器预览模式无法调用 Rust 网络层",
        replyPreview: null,
      };
    }
    return invoke<AiTestResult>("test_ai_connection", { aiConfig });
  },

  runBatchAiScan: async () => {
    if (!isTauriRuntime()) return;
    const { settings, report } = get();
    if (!report || report.entries.length === 0) {
      get().showToast("warn", "请先完成一次磁盘扫描后再启动 AI 分析");
      return;
    }

    const isLocal =
      settings.ai.baseUrl.includes("localhost") || settings.ai.baseUrl.includes("127.0.0.1");
    if (!isLocal && !settings.ai.apiKey.trim()) {
      get().showToast("warn", "请先配置 AI API Key（支持 OpenAI / DeepSeek / Gemini / Claude / Ollama）");
      set({ settingsOpen: true, settingsTab: "ai" });
      return;
    }

    // 优先选择「未知大目录」、其次「谨慎评估项」与 Top 大项交由 AI 批量深度研判
    const prioritized = [...report.entries]
      .filter((e) => e.risk !== "protected")
      .sort((a, b) => {
        const score = (x: ScanEntry) =>
          (x.source === "unknown" ? 3 : x.source === "custom" ? 2 : x.risk === "warn" ? 1 : 0);
        return score(b) - score(a) || b.sizeBytes - a.sizeBytes;
      })
      .slice(0, settings.ai.maxBatchItems || 15);

    if (prioritized.length === 0) {
      get().showToast("info", "当前视图没有需要 AI 研判的条目");
      return;
    }

    set({ aiScanning: true });
    try {
      const results = await invoke<AiBatchItemResult[]>("ai_analyze_entries", {
        aiConfig: settings.ai,
        targets: prioritized.map(buildAiTarget),
      });

      const currentReport = get().report;
      if (currentReport) {
        const updatedEntries = applyAiVerdicts(currentReport.entries, results);
        set({
          report: { ...currentReport, entries: updatedEntries },
          aiScanning: false,
        });
      } else {
        set({ aiScanning: false });
      }
      get().showToast("success", `AI 深度分析完成，已更新 ${results.length} 个空间条目的安全评级与说明`);
    } catch (err) {
      set({ aiScanning: false });
      get().showToast("error", `AI 扫描失败：${String(err)}`);
    }
  },

  runSingleAiInspect: async (entry) => {
    if (!isTauriRuntime()) return;
    const { settings } = get();
    const isLocal =
      settings.ai.baseUrl.includes("localhost") || settings.ai.baseUrl.includes("127.0.0.1");
    if (!isLocal && !settings.ai.apiKey.trim()) {
      get().showToast("warn", "请先在设置中配置 API Key 后再使用 AI 深度诊断");
      set({ settingsOpen: true, settingsTab: "ai" });
      return;
    }

    set({ aiInspectingId: entry.id });
    try {
      const results = await invoke<AiBatchItemResult[]>("ai_analyze_entries", {
        aiConfig: settings.ai,
        targets: [buildAiTarget(entry)],
      });
      const currentReport = get().report;
      if (currentReport && results.length > 0) {
        const updatedEntries = applyAiVerdicts(currentReport.entries, results);
        set({
          report: { ...currentReport, entries: updatedEntries },
          aiInspectingId: null,
        });
        get().showToast("success", `已完成对「${entry.name}」的 AI 深度研判`);
      } else {
        set({ aiInspectingId: null });
      }
    } catch (err) {
      set({ aiInspectingId: null });
      get().showToast("error", `单项 AI 分析失败：${String(err)}`);
    }
  },

  openConfirmClean: () => {
    if (get().selectedIds.size === 0) return;
    set({ confirmCleanOpen: true });
  },

  closeConfirmClean: () => set({ confirmCleanOpen: false }),

  executeClean: async () => {
    if (!isTauriRuntime()) return;
    const { report, selectedIds } = get();
    if (!report || selectedIds.size === 0) return;

    const selectedEntries = report.entries.filter((e) => selectedIds.has(e.id));
    // 特殊处理 downloads-installers 聚合项：仅移走其内部安装包文件，绝不动 ~/Downloads 目录本身
    const targetPaths: string[] = [];
    for (const entry of selectedEntries) {
      if (entry.id === "downloads-installers") {
        entry.children.forEach((ch) => targetPaths.push(ch.path));
      } else {
        targetPaths.push(entry.path);
      }
    }

    set({ cleaning: true });
    try {
      const result = await invoke<CleanResult>("trash_paths", { paths: targetPaths });
      const trashedSet = new Set(result.trashedPaths);

      // 从当前报告中移除成功移至废纸篓的条目
      const remainingEntries = report.entries
        .map((e) => {
          if (e.id === "downloads-installers") {
            const leftChildren = e.children.filter((c) => !trashedSet.has(c.path));
            if (leftChildren.length === 0) return null;
            return {
              ...e,
              children: leftChildren,
              sizeBytes: leftChildren.reduce((s, c) => s + c.sizeBytes, 0),
              fileCount: leftChildren.length,
            };
          }
          return trashedSet.has(e.path) ? null : e;
        })
        .filter((e): e is ScanEntry => e !== null);

      await get().refreshVolumes();
      set({
        report: { ...report, entries: remainingEntries },
        selectedIds: new Set<string>(),
        activeEntryId: remainingEntries[0]?.id ?? null,
        cleaning: false,
        confirmCleanOpen: false,
      });

      if (result.failed.length > 0) {
        get().showToast(
          "warn",
          `已移至废纸篓释放 ${formatBytes(result.freedBytes)}，另有 ${result.failed.length} 项失败（${result.failed[0].reason}）`,
        );
      } else {
        get().showToast(
          "success",
          `已安全移至 macOS 废纸篓，预计释放 ${formatBytes(result.freedBytes)}（可在废纸篓中随时放回原处）`,
        );
      }
    } catch (err) {
      set({ cleaning: false, confirmCleanOpen: false });
      get().showToast("error", `清理过程出错：${String(err)}`);
    }
  },

  revealInFinder: async (path) => {
    if (!isTauriRuntime()) return;
    try {
      await invoke("reveal_in_finder", { path });
    } catch (err) {
      get().showToast("error", String(err));
    }
  },

  openInTerminal: async (path) => {
    if (!isTauriRuntime()) return;
    try {
      await invoke("open_in_terminal", { path });
    } catch (err) {
      get().showToast("error", String(err));
    }
  },

  openFullDiskAccess: async () => {
    if (!isTauriRuntime()) return;
    try {
      await invoke("open_full_disk_access_settings");
    } catch (err) {
      get().showToast("error", String(err));
    }
  },
}));
