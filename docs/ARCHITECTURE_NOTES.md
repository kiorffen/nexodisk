# NexoDisk Architecture & Design Decisions

记录 NexoDisk 项目立项与演进中的关键架构、视觉与安全交互约定，与兄弟应用 NexoTerm 保持设计品味一致性。

---

## ADR-001 · 品牌标识与视觉基因（方案 1 · 扇区切片）

- **状态**：已实施（`v0.1.0`）
- **决策**：采用 **方案 1 · 扇区切片（Sector Slice）** 无反光哑光几何矢量 Logo（`assets/logo.svg`），与 NexoTerm 同源极光暗蓝配色（`#0F172A` 底 + `#38BDF8` 天蓝主弧 + `#A78BFA` 柔紫结构弧 + `#2DD4BF` 右上角剥离安全扇片），并通过 `tauri icon` 生成全套 macOS `.icns` 与多尺寸 PNG。
- **视觉规范**：全域磨砂平面哑光风格，内置 6 套同源主题（Midnight Aurora / Obsidian Emerald / Solarized Dark / Tokyo Night / Catppuccin Mocha / Daylight Paper）；所有磁盘选择器、排序器、协议切换均使用自定义哑光组件，禁止原生亮面 `<select>`。

---

## ADR-002 · 主工作台信息架构（方案 A · 智能清理舱 + 空间透视双驱动）

- **状态**：已实施（`v0.1.0`）
- **决策**：三栏结构——左侧极简导航轨（空间总览 / 安全可清 / 谨慎评估 / 开发者与 AI / 未知与 AI 研判）+ 中间固定行高 `46px` 防抖动列表（顶部三色容量条 + 悬停绝对定位下钻）+ 右侧常驻「可解释安全检查器」。
- **透明安全原则**：任何可删项均在检查器明示「它是什么 / 删除后有什么影响 / 是否支持自动重建 / 推荐专用命令」，默认仅移至 macOS 废纸篓（`trash` crate），并在执行前弹出二次安全确认。

---

## ADR-003 · APFS 物理块扫描与底线防误删护栏

- **状态**：已实施（`v0.1.0`）
- **决策**：
  1. 扫描统一读取 `st_blocks * 512` 物理占用，消除稀疏文件（如 `Docker.raw`）虚报。
  2. 检测 macOS `SF_DATALESS` 标志（与 `blocks == 0 && size > 0`），自动跳过 iCloud 云端占位文件，避免误触发下载。
  3. 对 `nlink > 1` 文件基于 `(st_dev, st_ino)` 硬链接去重；调用 `tmutil listlocalsnapshots /` 只读提醒 APFS 本地快照占用。
  4. 后端 `rules::is_hard_protected` 硬编码保护 `/System`、`/usr`、`/Applications`、`~/.ssh`、`~/.gnupg`、`~/Library/Keychains`、`Photos Library` 及个人根目录本身，即使 AI 返回 `safe` 也会在后端被强制覆写为 `protected`。

---

## ADR-004 · AI 深度分析扫描与隐私边界

- **状态**：已实施（`v0.1.0`）
- **决策**：
  1. 在偏好设置中支持用户自配 API Key、Base URL 与 Model，一键预设 OpenAI / DeepSeek / Google Gemini / Anthropic Claude / 通义千问 / OpenRouter / 本地 Ollama / 自定义中转站，并内置连通性测试与延迟反馈。
  2. **零文件内容上传**：仅向大模型发送脱敏路径（默认将 `/Users/<name>` 替换为 `~/`）、目录名、物理体积、文件数、最近修改天数及 Top 子项名称，严格不读取文件内容。
  3. 支持顶栏「AI 智能扫描」（批量优先研判未知 Application Support 目录与高占用谨慎项）与检查器「AI 深度分析此项」（单项细粒度剖析），结果自动更新风险徽章与专业清理建议。

---

## ADR-005 · 扫描进度交互（方案 B）与完全磁盘访问授权引导

- **状态**：已实施（`v0.1.0`）
- **决策**：
  1. **扫描与 AI 研判等待体验（方案 B）**：取消挤占列表的顶部文字横幅，改为居中磨砂进度小弹窗（含百分比、实时路径、已发现体积与可立即中止 Rust 遍历的「取消扫描」按钮），零列表抖动。
  2. **完全磁盘访问权限引导（AuthGuideModal）**：点「前往授权」弹出 2 步拖拽引导小窗，后端 `detect_runtime_env` 自动区分正式 `NexoDisk.app` 与开发模式 `tauri:dev`，提供一键打开系统设置、一键 Finder 定位应用（方便直接拖入列表）与即时复检。
  3. **配置跨版本永久保留**：配置文件固定存于独立目录 `~/Library/Application Support/nexodisk/settings.json`（自动无缝迁移旧版 `com.nexodisk.app/settings.json`，且结构体全量 `#[serde(default)]`），覆盖升级版本永不丢失 API Key 与主题偏好。

---

## ADR-006 · 已安装应用空间与最近打开时间（方案 A）

- **状态**：已实施（`v0.2.0`）
- **决策**：
  1. 左侧导航轨新增独立分组 **「应用管理 → 已装应用」**，与日常「清理视图」心智隔离，首次点击按需懒加载扫描，不影响启动速度。
  2. 后端 `apps.rs` 批量调用 macOS `mdls -plist` 一次性获取 `/Applications` 与 `~/Applications` 所有应用的 `kMDItemLastUsedDate`（精确最后打开时间，从未打开明确标注）、版本与 Bundle ID，并发统计 App 本体体积并自动匹配 `Caches / HTTPStorages / Application Support / Containers` 关联伴生数据。
  3. 列表行采用双色细条（天蓝 = App 本体，柔紫 = 关联数据）+ 吃灰（>90 天 / 从未打开）过滤胶囊；右侧专属检查器支持「仅选关联缓存」与「全选彻底卸载」两种预设，均经二次确认后安全移入 macOS 废纸篓。

---

## ADR-007 · 主目录兜底扫描与 AI / SwiftPM 内置规则（v0.2.0）

- **状态**：已实施（`v0.2.0`）
- **背景**：此前智能扫描仅覆盖内置固定路径与 `~/Library/Application Support`，导致用户主目录 `~/` 下任意新建的临时大目录（如 `~/swift-download/`、`~/yb-sandbox`）及未录入的点目录（如 `~/.codex`、`~/.gemini`、`~/.local`、`~/.nvm`）完全漏扫。
- **决策**：
  1. 在 `scanner.rs` 新增 `scan_unknown_home_dirs`：并发扫描 `~/` 下一级非保护目录及隐藏点目录，复用 `min_unknown_mb`（默认 150 MB）阈值，严格跳过软链接（防跨盘重复）、保护根目录及已被内置规则覆盖的一级根名。
  2. 在 `rules.rs` 补齐 `swiftpm-cache`（`~/Library/Caches/org.swift.swiftpm`，并从 `user-caches` 中精确扣除防重复计费）、`dot-swiftpm`、`gradle-wrapper`、`codex-home`、`claude-home`、`gemini-home` 6 条常见规则。



