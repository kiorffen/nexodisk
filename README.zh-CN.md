<p align="center">
  <img src="./public/logo.png" width="110" height="110" alt="NexoDisk Logo" />
</p>

<h1 align="center">NexoDisk</h1>

<p align="center">
  <strong>轻量、透明、支持 AI 深度分析的 macOS 磁盘空间与安全清理工具</strong>
</p>

<p align="center">
  基于 <strong>Tauri v2 (Rust)</strong> · <strong>React 19</strong> · <strong>TypeScript</strong> · <strong>Tailwind CSS v4</strong> 构建
</p>

<p align="center">
  <a href="./README.md">English</a> | <strong>简体中文</strong>
</p>

<p align="center">
  <a href="https://github.com/kiorffen/nexodisk/releases"><img src="https://img.shields.io/github/v/release/kiorffen/nexodisk?style=flat-square&color=38bdf8" alt="Release" /></a>
  <img src="https://img.shields.io/badge/macOS%20DMG-2.53%20MiB-34d399?style=flat-square" alt="Bundle Size" />
  <img src="https://img.shields.io/badge/APFS%20%E6%89%AB%E6%8F%8F-~1.3s-2dd4bf?style=flat-square" alt="APFS Scan Speed" />
  <img src="https://img.shields.io/badge/AI%20%E6%B7%B1%E5%BA%A6%E5%88%86%E6%9E%90-BYOK%20%E5%8F%AF%E9%80%89-a78bfa?style=flat-square" alt="AI BYOK" />
  <img src="https://img.shields.io/badge/Tauri%20v2-Rust-f97316?style=flat-square" alt="Tauri v2" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-60a5fa?style=flat-square" alt="MIT License" /></a>
</p>

---

## 为什么选择 NexoDisk？

现有的 macOS 磁盘工具长期存在明显的两极分化：
- **纯空间可视化派**（DaisyDisk、OmniDiskSweeper、GrandPerspective）：能告诉你“哪个文件夹很大”，但面对 `~/Library/Application Support`、`~/Library/Developer`、`~/.cache` 却**不告诉你能不能删、删了会怎样**，普通用户根本不敢下手。
- **商业黑盒清理派**（CleanMyMac 等）：体积臃肿、订阅昂贵、清理逻辑黑盒化，对开发者与 AI 用户的真实空间重灾区（Xcode DerivedData、休眠 `node_modules` / Rust `target/`、Docker 稀疏磁盘、Ollama / HuggingFace 模型权重、微信/飞书缓存）缺乏透明细粒度解释。

**NexoDisk 将两者融为一体，打包体积仅 2.53 MiB**：底层采用 **Rust 高速 APFS 物理块扫描引擎**，结合 **可解释三级安全规则库** 与 **可选 BYOK AI 深度研判**，让你在每一次清理前都清清楚楚知道“它是什么 / 删了有什么后果 / 会不会自动重建”，且默认全部走 **macOS 原生废纸篓可反悔**。

| 对比维度 | **NexoDisk (Tauri v2 + Rust)** | 传统空间可视化工具 | 商业黑盒清理软件 |
| :--- | :--- | :--- | :--- |
| **macOS DMG 安装包体积** | **~2.53 MiB**（`.app` 约 **4.45 MiB**） | ~15 – 40 MiB | ~120 – 250+ MiB |
| **APFS 物理空间精准度** | `st_blocks * 512` + 自动跳过 iCloud 云端占位 | 各异 | 黑盒统计 |
| **可解释安全删除评级** | **三级分级（安全 / 谨慎 / 保护）+ 影响说明** | 仅展示大小 | 黑盒一键勾选 |
| **AI 未知目录研判（BYOK）** | 支持 OpenAI / DeepSeek / Gemini / Claude / 通义千问 / Ollama | 无 | 无 |
| **误删安全底线** | **默认移至废纸篓** + 后端硬编码核心白名单锁死 | 手动操作 | 存在直接永久删除风险 |
| **开源与费用** | **100% 免费开源（MIT）** | 收费买断 | 高价订阅 |

---

## 快速安装（macOS Apple Silicon）

### 方式一：一行命令自动安装 / 升级（推荐，彻底免“已损坏”弹窗）
自动拉取最新 Release DMG、安装至 `/Applications` 并自动移除 macOS 浏览器下载隔离标记：

```bash
curl -fsSL https://raw.githubusercontent.com/kiorffen/nexodisk/main/install.sh | bash
```

### 方式二：手动下载 DMG 安装包
1. 前往 [GitHub Releases](https://github.com/kiorffen/nexodisk/releases/latest) 下载最新的 `NexoDisk_*_aarch64.dmg`，将 **NexoDisk** 拖入右侧 **Applications（应用程序）** 文件夹。
2. **如首次打开提示「“NexoDisk”已损坏，无法打开」**：并非安装包损坏，而是开源免费软件未购买苹果付费公证证书触发了 macOS 浏览器下载隔离机制（Gatekeeper）。打开系统终端执行一次以下命令即可永久解决：
   ```bash
   xattr -cr /Applications/NexoDisk.app
   ```

---

## 核心亮点

### 1. Rust 高性能 APFS 物理块扫描引擎
- **真实物理占用（`st_blocks * 512`）**：精准读取磁盘实际分配块数，彻底避免 `Docker.raw` 等稀疏文件虚报几十 GB。
- **零误触 iCloud 云端占位保护**：识别 macOS `SF_DATALESS` 标志，仅在云端的占位文件记为 `0 B` 本地占用，绝不触发自动下载。
- **硬链接去重 & APFS 本地快照感知**：基于 `(st_dev, st_ino)` 消除硬链接重复统计；内置只读 `tmutil listlocalsnapshots /` 检测，第一时间解释为什么“删了文件但可用空间没立刻涨”。
- **单遍并发极速扫描**：本机实测 ~1.3 秒扫描 175,000+ 文件；支持主系统盘（`Macintosh HD`）、外置硬盘（`/Volumes/*`）与任意自定义目录逐层下钻，全程支持居中磨砂进度弹窗与一键**即时取消扫描**。

### 2. 透明可解释的三级安全分级（25+ 内置规则）+ 主目录兜底扫描
每一项都明确告知 **它是什么 / 删除后有什么影响 / 能否自动重建 / 推荐专用命令**：
- **安全可删（绿）**：用户应用与浏览器缓存（`~/Library/Caches`）、**SwiftPM 包下载缓存**（`org.swift.swiftpm`，独立拆出展示且零重复计费）、Xcode `DerivedData` 与 `iOS DeviceSupport`、`pnpm` / `npm` / `bun` / `Cargo` / `Gradle`（`caches` 与 `wrapper`）/ `Maven` / `Go` 缓存、下载目录残留的 `.dmg`/`.pkg`/`.xip` 安装包、应用日志，以及超过 30 天未动的休眠项目 `node_modules` / `target`。
- **谨慎评估（琥珀黄）**：本地 AI 大模型权重（`~/.ollama/models`、`~/.cache/huggingface`、`~/.lmstudio/models`）、AI CLI 数据目录（`~/.codex`、`~/.claude`、`~/.gemini`）、`~/.swiftpm`、Docker 虚拟磁盘（提供一键复制 `docker system prune -a`）、iOS 模拟器、微信/飞书/Telegram 媒体缓存、未命中规则的大型第三方 `Application Support` 目录，以及**主目录 `~/` 兜底扫描**自动捕获任意 ≥ 150 MB 的临时目录与隐藏点目录（自动跳过软链接防跨盘重复）。
- **核心保护（红）**：`/System`、`/usr`、`/Applications`、`~/.ssh`、`~/.gnupg`、`~/Library/Keychains`、`Photos Library` 及个人基础根目录均在 Rust 后端**硬编码白名单锁死**，即使外部 AI 判定为安全也绝不允许删除。

### 3. 已安装应用管理与精确最近打开时间
- **本体 + 关联数据双层拆解**：扫描 `/Applications` 与 `~/Applications`，用双色条直观对比 **App 本体** 与 **`Caches` / `HTTPStorages` / `Application Support` / `Containers` 伴生数据**。
- **Spotlight 精准读取最后打开时间**：批量调用 `mdls -plist kMDItemLastUsedDate`，支持筛选 **吃灰 >90 天**、**从未打开** 与 **>1 GB 大型应用**，并按最久未打开或总占用排序。
- **灵活清理与彻底卸载**：右侧检查器支持自由勾选，一键切换 **「仅选关联缓存」** 或 **「全选彻底卸载」**（均带二次确认弹窗并安全移入 macOS 废纸篓）。

### 4. 可选 AI 深度分析扫描（自配 API Key / BYOK）
**本地扫描完全无需配置 API Key 即可极速使用**。当遇到看不懂的第三方 `Application Support` 残留或陌生大目录时，按 `⌘,` 配置自己的 API Key 即可解锁 **「AI 智能扫描（批量）」** 与 **「AI 深度分析此项（单项）」**：
- **主流模型一键预设**：内置 **OpenAI**、**DeepSeek**、**Google Gemini**、**Anthropic Claude**、**通义千问 (DashScope)**、**OpenRouter**、**本地 Ollama（完全离线零上传）** 及自定义兼容中转站，支持一键快捷填入模型名与**连接延迟实测**。
- **严格零内容隐私边界**：仅向模型发送脱敏路径（默认把 `/Users/<用户名>` 替换为 `~/`）、目录名、物理体积、文件数、最近活跃天数与 Top 子项名，**绝不读取或上传任何文件内容**。
- **跨版本升级自动保留**：配置独立持久化保存在 `~/Library/Application Support/nexodisk/settings.json`，后续覆盖升级 `NexoDisk.app` 永远自动保留你的 API Key 与主题偏好，无需重新配置。

### 5. 克制磨砂平面 UI 与原生 macOS 体验
- **三栏可解释工作台**：左导航视图 + 固定行高防抖动列表（悬停下钻零晃动）+ 右侧常驻「可解释安全检查器」。
- **2 步拖拽授权引导弹窗**：针对 macOS「完全磁盘访问权限」默认不列出普通应用的痛点，点击「前往授权」可一键打开系统设置并一键在 Finder 中高亮 `NexoDisk.app` 直接拖入授权列表。
- **安全废纸篓 & 生态联动**：默认全部调用 macOS 原生废纸篓（带二次确认清单，随时可放回原处）；支持一键在 **Finder** 中定位，或一键在兄弟终端 **[NexoTerm](https://github.com/kiorffen/nexoterm)** / 系统终端中打开。
- **6 套同源哑光主题**：延续 NexoTerm 零反光审美基因，内置 *Midnight Aurora*、*Obsidian Emerald*、*Solarized Dark*、*Tokyo Night*、*Catppuccin Mocha* 与 *Daylight Paper*。

---

## 界面预览

### 智能清理舱与可解释安全检查器（Midnight Aurora）
<p align="center">
  <img src="./docs/screenshots/workspace-overview.png" alt="NexoDisk 智能清理舱与可解释安全检查器" width="92%" />
</p>

### AI 深度研判与未知目录识别（BYOK · 仅传脱敏元数据）
<p align="center">
  <img src="./docs/screenshots/ai-inspection.png" alt="NexoDisk AI 深度研判与未知目录识别" width="92%" />
</p>

### AI 扫描与多服务商 API Key 配置（`⌘,`）
<p align="center">
  <img src="./docs/screenshots/settings-ai.png" alt="NexoDisk AI 扫描与 API Key 配置" width="92%" />
</p>

### 6 套 NexoTerm 同源无反光磨砂主题（Solarized Dark）
<p align="center">
  <img src="./docs/screenshots/settings-themes.png" alt="NexoDisk 偏好设置与多主题配色" width="92%" />
</p>

---

## 技术架构

```text
nexodisk/
├── assets/                   # 方案 1 扇区切片无反光矢量 Logo 源文件与 1024px 透明图
├── docs/                     # 架构与交互设计决策笔记 (ARCHITECTURE_NOTES.md)
├── src/                      # React 19 + TypeScript + Tailwind CSS v4 前端
│   ├── components/           # TitleBar / SidebarNav / EntryList / InspectorPanel / AppsList / AppInspectorPanel / BottomBar / SettingsModal / AuthGuideModal
│   ├── store/                # Zustand 全局状态管理（扫描、下钻、AI 研判、待清理队列）
│   ├── themes/               # 6 套与 NexoTerm 同源的磨砂哑光主题
│   ├── types/                # 前后端强类型定义与 AI 服务商预设
│   └── utils/                # 字节格式化与风险色板映射工具
└── src-tauri/                # Rust (Tauri v2) 原生后端
    └── src/
        ├── scanner.rs        # 单遍 APFS 物理块并发扫描、主目录兜底扫描、iCloud 跳过、取消令牌
        ├── apps.rs           # 已安装应用扫描、Spotlight 最近打开时间与关联数据匹配
        ├── rules.rs          # 25+ macOS 内置清理规则与硬编码系统保护白名单
        ├── cleaner.rs        # 安全废纸篓清理、Finder/NexoTerm 联动、运行环境检测
        ├── ai.rs             # OpenAI / Anthropic 协议适配与零内容脱敏元数据研判
        ├── settings.rs       # 原子写入配置持久化与旧版配置自动迁移
        └── models.rs         # 前后端共享 Serde 数据结构
```

---

## 本地开发与构建

### 环境要求
- macOS 13+（推荐 Apple Silicon）
- Node.js 20+ & npm
- Rust 工具链（`rustup` / `cargo`）

### 常用命令

```bash
git clone https://github.com/kiorffen/nexodisk.git
cd nexodisk
npm install

# 启动桌面端开发模式
npm run tauri:dev

# 运行 Rust 扫描引擎单元测试
cd src-tauri && cargo test -- --nocapture

# 构建发布版 macOS .app 与 .dmg
npm run tauri:build
```

---

## 兄弟项目

如果你同样在寻找一款轻量、内置 20 合 1 开发者工具箱与 Sublime 风格底部编辑器的现代终端，欢迎体验同系列开源项目 **[NexoTerm](https://github.com/kiorffen/nexoterm)**（NexoDisk 支持一键直接联动 NexoTerm 打开任意目录）。

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
