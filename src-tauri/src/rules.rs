use std::path::{Path, PathBuf};

use crate::models::{RiskLevel, ScanCategory};

/// 内置已知目录清理规则定义
pub struct BuiltinRule {
    pub id: &'static str,
    pub name: &'static str,
    pub rel_path: &'static str, // 相对用户主目录 ~ 的路径
    pub category: ScanCategory,
    pub category_label: &'static str,
    pub risk: RiskLevel,
    pub rebuildable: bool,
    pub summary: &'static str,
    pub impact: &'static str,
    pub suggested_command: Option<&'static str>,
}

/// 返回全部内置 macOS 清理规则（覆盖系统缓存、开发构建、AI 模型、聊天媒体、容器等）
pub fn builtin_rules() -> Vec<BuiltinRule> {
    vec![
        BuiltinRule {
            id: "xcode-derived-data",
            name: "Xcode DerivedData 编译缓存",
            rel_path: "Library/Developer/Xcode/DerivedData",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "Xcode 编译过程中产生的中间索引、Swift 模块与调试符号缓存。",
            impact: "完全安全。删除后下次打开 Xcode 项目时会自动重新索引和编译，不会丢失任何源代码。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "xcode-archives",
            name: "Xcode Archives 历史打包归档",
            rel_path: "Library/Developer/Xcode/Archives",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Warn,
            rebuildable: false,
            summary: "历史上用于发布 App Store / TestFlight 的完整应用归档与 dSYM 符号表。",
            impact: "删除后将无法对历史线上版本的崩溃日志进行符号化解析，建议仅保留最近版本。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "xcode-device-support",
            name: "Xcode iOS 真机调试符号 (DeviceSupport)",
            rel_path: "Library/Developer/Xcode/iOS DeviceSupport",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "连接不同版本 iPhone/iPad 真机调试时提取的系统符号文件，旧版本往往长期堆积。",
            impact: "完全安全。删除后若再次连接对应系统版本的真机，Xcode 会自动重新提取。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "xcode-simulators",
            name: "iOS 模拟器数据与缓存 (CoreSimulator)",
            rel_path: "Library/Developer/CoreSimulator",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Warn,
            rebuildable: true,
            summary: "Xcode 模拟器的虚拟设备磁盘与缓存文件，经常占用 10–40 GB。",
            impact: "直接删除会重置模拟器内已装的测试 App 数据；优先推荐使用命令行清理不可用模拟器。",
            suggested_command: Some("xcrun simctl delete unavailable"),
        },
        BuiltinRule {
            id: "user-caches",
            name: "用户应用缓存 (~/Library/Caches)",
            rel_path: "Library/Caches",
            category: ScanCategory::Cache,
            category_label: "系统与应用缓存",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "浏览器静态资源、音乐/视频缓冲、Homebrew/pip 下载包及各类桌面 App 的临时缓存。",
            impact: "安全可清。一般不会清除账号登录态，仅首次重新加载网页或资源时略微变慢。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "user-logs",
            name: "应用与系统运行日志 (~/Library/Logs)",
            rel_path: "Library/Logs",
            category: ScanCategory::Junk,
            category_label: "安装包与日志",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "macOS 应用运行与崩溃产生的历史诊断日志文件。",
            impact: "完全安全。删除后不影响软件功能，后续有新事件时会自动生成新日志。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "pnpm-store",
            name: "pnpm 全局内容寻址仓库",
            rel_path: "Library/pnpm/store",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "pnpm 跨项目共享的依赖包本地硬链接仓库，长期开发会累积大量无引用孤儿包。",
            impact: "安全可清。推荐优先执行 `pnpm store prune` 仅清理孤儿包，或移至废纸篓后按需重新下载。",
            suggested_command: Some("pnpm store prune"),
        },
        BuiltinRule {
            id: "npm-cache",
            name: "npm 本地下载缓存 (~/.npm)",
            rel_path: ".npm",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "npm 安装前端依赖时保留的压缩包与元数据缓存。",
            impact: "完全安全。删除后仅在下次 `npm install` 时重新从源站拉取，不影响已有项目。",
            suggested_command: Some("npm cache clean --force"),
        },
        BuiltinRule {
            id: "bun-cache",
            name: "Bun 依赖缓存 (~/.bun/install/cache)",
            rel_path: ".bun/install/cache",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "Bun 包管理器的全局二进制缓存目录。",
            impact: "完全安全，下次安装依赖时会自动重建。",
            suggested_command: Some("bun pm cache rm"),
        },
        BuiltinRule {
            id: "cargo-registry-cache",
            name: "Rust Cargo 依赖下载缓存",
            rel_path: ".cargo/registry/cache",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "Rust 编译时下载的 `.crate` 原始压缩包缓存（不影响已编译二进制工具）。",
            impact: "完全安全。删除后仅当拉取新 crate 时重新下载，已装的 `~/.cargo/bin` 工具不受影响。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "gradle-caches",
            name: "Gradle 构建与依赖缓存 (~/.gradle/caches)",
            rel_path: ".gradle/caches",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "Android / Java 项目历次构建留下的 JAR 依赖与 Gradle 守护缓存。",
            impact: "安全可清。删除后下次编译 Android/Java 项目时会自动重新下载依赖。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "gradle-wrapper",
            name: "Gradle Wrapper 历史发行版 (~/.gradle/wrapper)",
            rel_path: ".gradle/wrapper",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "不同 Android / Java 项目下载并缓存的历史 Gradle 运行时版本压缩包与解压目录。",
            impact: "安全可清。删除后下次运行对应项目时会自动按 `gradle-wrapper.properties` 重新拉取。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "swiftpm-cache",
            name: "SwiftPM 包下载缓存 (org.swift.swiftpm)",
            rel_path: "Library/Caches/org.swift.swiftpm",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "Swift Package Manager 拉取的远程源码包与校验缓存（独立从 ~/Library/Caches 拆出展示，不重复计费）。",
            impact: "完全安全。删除后下次执行 `swift build` 或 Xcode 解析依赖时会自动重新拉取。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "dot-swiftpm",
            name: "SwiftPM 配置与全局状态 (~/.swiftpm)",
            rel_path: ".swiftpm",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Warn,
            rebuildable: true,
            summary: "SwiftPM 的镜像源配置、安全指纹、本地缓存与包注册表信息。",
            impact: "下钻可按需清理内部 cache/repositories；直接删除整个目录会一并清空本地安全配置。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "codex-home",
            name: "OpenAI Codex CLI 数据与会话 (~/.codex)",
            rel_path: ".codex",
            category: ScanCategory::Ai,
            category_label: "AI 工具与模型",
            risk: RiskLevel::Warn,
            rebuildable: false,
            summary: "Codex CLI 的本地对话历史、日志、配置及工具状态文件。",
            impact: "谨慎评估！删除整个目录会丢失历史会话记录与配置；建议下钻仅清理旧日志或过期缓存。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "claude-home",
            name: "Claude Code 本地数据与会话 (~/.claude)",
            rel_path: ".claude",
            category: ScanCategory::Ai,
            category_label: "AI 工具与模型",
            risk: RiskLevel::Warn,
            rebuildable: false,
            summary: "Claude Code CLI 的项目对话记录、记忆、插件与配置文件。",
            impact: "谨慎评估！直接删除会丢失历史会话、记忆与自定义配置，建议下钻清理过期缓存或旧会话。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "gemini-home",
            name: "Gemini / Antigravity 数据与缓存 (~/.gemini)",
            rel_path: ".gemini",
            category: ScanCategory::Ai,
            category_label: "AI 工具与模型",
            risk: RiskLevel::Warn,
            rebuildable: false,
            summary: "Gemini CLI 与 Antigravity 插件、会话记录、配置及运行时缓存。",
            impact: "谨慎评估！直接删除会重置插件与历史会话，建议先下钻查看占用最大的子目录。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "maven-repo",
            name: "Maven 本地依赖仓库 (~/.m2/repository)",
            rel_path: ".m2/repository",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "Java Maven 项目拉取的本地依赖库缓存。",
            impact: "安全可清（若存在离线私有包请提前确认），常规公开依赖可随时自动重新下载。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "go-mod-cache",
            name: "Go 模块缓存 (~/go/pkg/mod/cache)",
            rel_path: "go/pkg/mod/cache",
            category: ScanCategory::Dev,
            category_label: "开发者构建",
            risk: RiskLevel::Safe,
            rebuildable: true,
            summary: "Go 语言下载的模块压缩包与校验缓存。",
            impact: "完全安全。下次构建 Go 项目时会自动按 `go.mod` 拉取。",
            suggested_command: Some("go clean -modcache"),
        },
        BuiltinRule {
            id: "dot-cache",
            name: "CLI 与 AI 工具通用缓存 (~/.cache)",
            rel_path: ".cache",
            category: ScanCategory::Ai,
            category_label: "AI 模型与镜像",
            risk: RiskLevel::Warn,
            rebuildable: true,
            summary: "包含 HuggingFace 模型权重、uv/pip Python 轮子、Playwright 浏览器内核等高占用缓存。",
            impact: "其中 pip/uv 缓存完全可删，但 HuggingFace 模型重新下载耗时较长，建议下钻后按子项清理。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "ollama-models",
            name: "Ollama 本地大模型权重 (~/.ollama/models)",
            rel_path: ".ollama/models",
            category: ScanCategory::Ai,
            category_label: "AI 模型与镜像",
            risk: RiskLevel::Warn,
            rebuildable: false,
            summary: "本地拉取的大语言模型 GGUF/Blobs 权重文件，单模型往往 4–40 GB。",
            impact: "删除后将移除对应本地模型，后续需重新 `ollama pull` 下载。建议用 `ollama rm` 按需移除不用的模型。",
            suggested_command: Some("ollama list"),
        },
        BuiltinRule {
            id: "lmstudio-models",
            name: "LM Studio 本地模型库 (~/.lmstudio/models)",
            rel_path: ".lmstudio/models",
            category: ScanCategory::Ai,
            category_label: "AI 模型与镜像",
            risk: RiskLevel::Warn,
            rebuildable: false,
            summary: "LM Studio 下载的本地大模型权重文件。",
            impact: "删除后离线模型将不可用，需重新下载。建议只删长期不用的大模型。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "docker-data",
            name: "Docker Desktop 虚拟磁盘数据",
            rel_path: "Library/Containers/com.docker.docker/Data",
            category: ScanCategory::Ai,
            category_label: "AI 模型与镜像",
            risk: RiskLevel::Warn,
            rebuildable: true,
            summary: "Docker 镜像、容器层与 BuildKit 缓存所在的稀疏磁盘映像（已按真实物理块统计）。",
            impact: "切勿直接删除整个 Data 目录以免丢失数据库卷！请优先使用 `docker system prune` 安全回收悬空镜像。",
            suggested_command: Some("docker system prune -a"),
        },
        BuiltinRule {
            id: "wechat-container",
            name: "微信本地数据与媒体缓存",
            rel_path: "Library/Containers/com.tencent.xinWeChat/Data/Library/Application Support/com.tencent.xinWeChat",
            category: ScanCategory::App,
            category_label: "聊天与办公媒体",
            risk: RiskLevel::Warn,
            rebuildable: false,
            summary: "macOS 微信接收的视频、原图、群文件及本地聊天记录。",
            impact: "高注意！切勿直接删除整个目录，否则会丢失本地聊天记录。建议在微信设置中或下钻仅清理 `MessageTemp` 过期媒体。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "lark-data",
            name: "飞书 / Lark 本地缓存与附件",
            rel_path: "Library/Application Support/LarkShell",
            category: ScanCategory::App,
            category_label: "聊天与办公媒体",
            risk: RiskLevel::Warn,
            rebuildable: true,
            summary: "飞书桌面端本地缓存的文档资源、头像与下载附件。",
            impact: "核心消息在云端同步，但清空全部配置可能需要重新登录；建议优先下钻清理缓存子目录。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "telegram-data",
            name: "Telegram 本地媒体缓存",
            rel_path: "Library/Group Containers/6N38VWS5BX.ru.keepcoder.Telegram",
            category: ScanCategory::App,
            category_label: "聊天与办公媒体",
            risk: RiskLevel::Warn,
            rebuildable: true,
            summary: "Telegram 自动缓存的群组高清视频、图片与文件。",
            impact: "Telegram 聊天记录保存在云端，清理媒体缓存可释放大量空间且不会丢失云端对话。",
            suggested_command: None,
        },
        BuiltinRule {
            id: "trash-bin",
            name: "macOS 废纸篓 (~/.Trash)",
            rel_path: ".Trash",
            category: ScanCategory::Junk,
            category_label: "安装包与日志",
            risk: RiskLevel::Safe,
            rebuildable: false,
            summary: "已删除但尚未彻底清空的废纸篓文件，依然真实占用磁盘空间。",
            impact: "请在确认废纸篓内无误删文件后，通过 Finder「清倒废纸篓」彻底释放空间。",
            suggested_command: None,
        },
    ]
}

/// 硬编码核心保护路径判断（后端删除前强制校验，杜绝系统或个人关键数据被误删）
pub fn is_hard_protected(path: &Path, home: &Path) -> bool {
    let canonical_or_raw = path.canonicalize().unwrap_or_else(|_| path.to_path_buf());
    let path_str = canonical_or_raw.to_string_lossy();

    // 1. 系统核心根目录绝对锁死
    let exact_forbidden = [
        "/",
        "/System",
        "/usr",
        "/bin",
        "/sbin",
        "/etc",
        "/var",
        "/private",
        "/Library",
        "/Applications",
        "/Users",
        "/Volumes",
    ];
    if exact_forbidden.iter().any(|p| path_str == *p) {
        return true;
    }

    // 2. 系统前缀锁死
    let prefix_forbidden = ["/System/", "/usr/", "/bin/", "/sbin/", "/Library/Apple/"];
    if prefix_forbidden.iter().any(|p| path_str.starts_with(p)) {
        return true;
    }

    // 3. 用户主目录本身及一级个人核心目录锁死（允许删内部子项，但绝不允许删整个目录）
    if canonical_or_raw == home {
        return true;
    }

    let protected_home_exact = [
        "Desktop",
        "Documents",
        "Downloads",
        "Pictures",
        "Movies",
        "Music",
        "Library",
        "Library/Application Support",
        "Library/Containers",
        "Library/Preferences",
        "Library/Keychains",
        ".ssh",
        ".gnupg",
        ".aws",
    ];

    for rel in protected_home_exact {
        let target = home.join(rel);
        if canonical_or_raw == target {
            return true;
        }
    }

    // 4. 钥匙串、凭据、照片图库内部全量保护
    let protected_home_prefix = [
        home.join(".ssh"),
        home.join(".gnupg"),
        home.join("Library/Keychains"),
        home.join("Pictures/Photos Library.photoslibrary"),
    ];
    for pref in protected_home_prefix {
        if canonical_or_raw.starts_with(&pref) {
            return true;
        }
    }

    false
}

/// 根据路径启发式判定目录浏览模式下的默认风险等级与说明
pub fn classify_arbitrary_path(path: &Path, home: &Path, last_modified_days: Option<u64>) -> (RiskLevel, ScanCategory, &'static str, bool, String, String) {
    if is_hard_protected(path, home) {
        return (
            RiskLevel::Protected,
            ScanCategory::System,
            "系统与核心数据",
            false,
            "系统核心目录、安全凭据或个人基础根目录。".to_string(),
            "受 NexoDisk 底层白名单硬性保护，禁止直接删除，请进入子目录检查具体大文件。".to_string(),
        );
    }

    let name = path
        .file_name()
        .map(|s| s.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let full_lower = path.to_string_lossy().to_lowercase();

    if name == "node_modules" || name == "target" || name == ".venv" || name == "venv" || name == ".next" || name == "deriveddata" {
        let stale = last_modified_days.unwrap_or(0) >= 30;
        return (
            if stale { RiskLevel::Safe } else { RiskLevel::Warn },
            ScanCategory::Dev,
            "开发者构建",
            true,
            format!("项目构建产物或依赖目录（{}）。", name),
            if stale {
                "该目录已超过 30 天未修改，可安全移至废纸篓，不影响 git 源码，日后可重新安装/编译。".to_string()
            } else {
                "近期活跃项目的依赖/构建目录，删除后下次开发需重新安装或编译。".to_string()
            },
        );
    }

    if name.ends_with(".dmg") || name.ends_with(".pkg") || name.ends_with(".xip") {
        return (
            RiskLevel::Safe,
            ScanCategory::Junk,
            "安装包与日志",
            true,
            "macOS 软件安装镜像或压缩安装包。".to_string(),
            "如果对应应用已拖入「应用程序」完成安装，此安装包可安全移至废纸篓。".to_string(),
        );
    }

    if full_lower.contains("/library/caches/") || name == "caches" || name == "cache" || name == "logs" {
        return (
            RiskLevel::Safe,
            ScanCategory::Cache,
            "系统与应用缓存",
            true,
            "应用运行过程中生成的本地缓存或日志目录。".to_string(),
            "通常可安全清理，应用需要时会自动重建；如拿不准可点击「AI 深度分析」进一步确认。".to_string(),
        );
    }

    (
        RiskLevel::Warn,
        ScanCategory::Large,
        "常规文件与目录",
        false,
        "未命中内置快捷清理规则的目录或大型文件。".to_string(),
        "请确认其业务归属，或点击右侧「AI 深度分析此项」让 AI 根据目录结构给出专业研判。".to_string(),
    )
}

/// 将绝对路径中的 `/Users/<name>` 转换为简洁的 `~` 显示
pub fn to_display_path(path: &Path, home: &Path) -> String {
    if let Ok(stripped) = path.strip_prefix(home) {
        if stripped.as_os_str().is_empty() {
            return "~".to_string();
        }
        return format!("~/{}", stripped.to_string_lossy());
    }
    path.to_string_lossy().to_string()
}

/// 获取用户主目录
pub fn user_home() -> PathBuf {
    dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"))
}
