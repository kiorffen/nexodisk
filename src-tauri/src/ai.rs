use std::path::Path;
use std::time::{Duration, Instant};

use chrono::Utc;
use reqwest::Client;
use serde::Deserialize;
use serde_json::{json, Value};

use crate::models::{
    AiBatchItemResult, AiConfig, AiProtocol, AiScanTarget, AiTestResult, AiVerdict, RiskLevel,
};
use crate::rules::{is_hard_protected, to_display_path, user_home};
use crate::scanner::{format_last_used, top_direct_children};

/// 将字节格式化为易读体积字符串（供提示词使用）
fn human_size(bytes: u64) -> String {
    const KB: f64 = 1024.0;
    const MB: f64 = KB * 1024.0;
    const GB: f64 = MB * 1024.0;
    let b = bytes as f64;
    if b >= GB {
        format!("{:.2} GB", b / GB)
    } else if b >= MB {
        format!("{:.1} MB", b / MB)
    } else if b >= KB {
        format!("{:.0} KB", b / KB)
    } else {
        format!("{} B", bytes)
    }
}

/// 对路径进行隐私脱敏（将用户主目录替换为 ~）
fn sanitize_path(raw: &str, mask_username: bool) -> String {
    if !mask_username {
        return raw.to_string();
    }
    let home = user_home();
    to_display_path(Path::new(raw), &home)
}

/// 构造 HTTP 客户端
fn build_client(timeout_secs: u64) -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(timeout_secs))
        .build()
        .map_err(|e| format!("创建网络客户端失败：{}", e))
}

/// 统一调用大模型对话接口（兼容 OpenAI 协议与 Anthropic 原生协议）
async fn call_llm(
    config: &AiConfig,
    system_prompt: &str,
    user_prompt: &str,
    timeout_secs: u64,
) -> Result<String, String> {
    let base = config.base_url.trim().trim_end_matches('/');
    if base.is_empty() {
        return Err("请先在设置中填写 API Base URL".to_string());
    }
    if config.model.trim().is_empty() {
        return Err("请先在设置中填写模型名称（Model）".to_string());
    }
    // 本地 Ollama 允许不填 API Key，其余云端服务要求填写
    let is_local = base.contains("localhost") || base.contains("127.0.0.1");
    if !is_local && config.api_key.trim().is_empty() {
        return Err("请先在设置中填写有效的 API Key".to_string());
    }

    let client = build_client(timeout_secs)?;

    match config.protocol {
        AiProtocol::Openai => {
            let endpoint = if base.ends_with("/chat/completions") {
                base.to_string()
            } else {
                format!("{}/chat/completions", base)
            };

            let mut req = client.post(&endpoint).json(&json!({
                "model": config.model.trim(),
                "temperature": 0.15,
                "messages": [
                    { "role": "system", "content": system_prompt },
                    { "role": "user", "content": user_prompt }
                ]
            }));

            if !config.api_key.trim().is_empty() {
                req = req.bearer_auth(config.api_key.trim());
            }

            let resp = req
                .send()
                .await
                .map_err(|e| format!("请求 AI 接口失败：{}", e))?;
            let status = resp.status();
            let text = resp
                .text()
                .await
                .map_err(|e| format!("读取 AI 响应失败：{}", e))?;

            if !status.is_success() {
                let preview = text.chars().take(280).collect::<String>();
                if preview.contains("supported API model names") || preview.contains("model_not_found") {
                    return Err(format!(
                        "模型名称不匹配（注意严格区分大小写，如 deepseek-flash 全小写）。接口原始提示：{}",
                        preview
                    ));
                }
                return Err(format!(
                    "AI 接口返回错误 ({}): {}",
                    status.as_u16(),
                    preview
                ));
            }

            let parsed: Value = serde_json::from_str(&text)
                .map_err(|e| format!("解析 AI 响应 JSON 失败：{}", e))?;
            let content = parsed["choices"][0]["message"]["content"]
                .as_str()
                .ok_or_else(|| "AI 响应中缺少 choices[0].message.content 字段".to_string())?;
            Ok(content.to_string())
        }
        AiProtocol::Anthropic => {
            let endpoint = if base.ends_with("/messages") {
                base.to_string()
            } else if base.ends_with("/v1") {
                format!("{}/messages", base)
            } else {
                format!("{}/v1/messages", base)
            };

            let resp = client
                .post(&endpoint)
                .header("x-api-key", config.api_key.trim())
                .header("anthropic-version", "2023-06-01")
                .json(&json!({
                    "model": config.model.trim(),
                    "max_tokens": 2048,
                    "temperature": 0.15,
                    "system": system_prompt,
                    "messages": [
                        { "role": "user", "content": user_prompt }
                    ]
                }))
                .send()
                .await
                .map_err(|e| format!("请求 Anthropic 接口失败：{}", e))?;

            let status = resp.status();
            let text = resp
                .text()
                .await
                .map_err(|e| format!("读取 Anthropic 响应失败：{}", e))?;

            if !status.is_success() {
                return Err(format!(
                    "Anthropic 接口返回错误 ({}): {}",
                    status.as_u16(),
                    text.chars().take(280).collect::<String>()
                ));
            }

            let parsed: Value = serde_json::from_str(&text)
                .map_err(|e| format!("解析 Anthropic JSON 失败：{}", e))?;
            let content = parsed["content"][0]["text"]
                .as_str()
                .ok_or_else(|| "Anthropic 响应中缺少 content[0].text 字段".to_string())?;
            Ok(content.to_string())
        }
    }
}

/// 从可能带有 Markdown 代码块包裹的回复中提取纯 JSON 片段
fn extract_json_slice(raw: &str) -> &str {
    let trimmed = raw.trim();
    if let Some(start) = trimmed.find("```json") {
        let after = &trimmed[start + 7..];
        if let Some(end) = after.find("```") {
            return after[..end].trim();
        }
    }
    if let Some(start) = trimmed.find("```") {
        let after = &trimmed[start + 3..];
        if let Some(end) = after.find("```") {
            return after[..end].trim();
        }
    }
    if let (Some(s), Some(e)) = (trimmed.find('['), trimmed.rfind(']')) {
        if s < e {
            return &trimmed[s..=e];
        }
    }
    if let (Some(s), Some(e)) = (trimmed.find('{'), trimmed.rfind('}')) {
        if s < e {
            return &trimmed[s..=e];
        }
    }
    trimmed
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawAiItem {
    id: String,
    risk: String,
    what_it_is: String,
    delete_impact: String,
    #[serde(default)]
    rebuildable: bool,
    #[serde(default)]
    advice: String,
    #[serde(default = "default_confidence")]
    confidence: String,
}

fn default_confidence() -> String {
    "中".to_string()
}

fn parse_risk(raw: &str) -> RiskLevel {
    match raw.trim().to_lowercase().as_str() {
        "safe" | "low" | "l1" => RiskLevel::Safe,
        "protected" | "danger" | "high" | "l3" => RiskLevel::Protected,
        _ => RiskLevel::Warn,
    }
}

/// 测试用户配置的 API Key 与模型连通性
pub async fn test_connection(config: AiConfig) -> AiTestResult {
    let start = Instant::now();
    let res = call_llm(
        &config,
        "你是 macOS 磁盘安全顾问，请用不超过 12 个字的简体中文简短回复。",
        "连接测试，请回复：NexoDisk AI 就绪。",
        20,
    )
    .await;

    let latency_ms = start.elapsed().as_millis() as u64;
    match res {
        Ok(reply) => AiTestResult {
            ok: true,
            latency_ms,
            message: format!("连接成功（{} ms）", latency_ms),
            reply_preview: Some(reply.trim().chars().take(60).collect()),
        },
        Err(err) => AiTestResult {
            ok: false,
            latency_ms,
            message: err,
            reply_preview: None,
        },
    }
}

/// 批量 AI 智能分析扫描条目（只发送路径元数据，绝不读取文件内容）
pub async fn analyze_targets(
    config: AiConfig,
    targets: Vec<AiScanTarget>,
) -> Result<Vec<AiBatchItemResult>, String> {
    if targets.is_empty() {
        return Ok(Vec::new());
    }

    let home = user_home();
    let limit = config.max_batch_items.clamp(1, 20);
    let batch: Vec<AiScanTarget> = targets.into_iter().take(limit).collect();

    let payload: Vec<Value> = batch
        .iter()
        .map(|t| {
            // 如果调用方没有带足够子项，且路径是目录，实时补充最多 10 个大子项元数据
            let children_summary = if t.top_children.is_empty() && Path::new(&t.path).is_dir() {
                top_direct_children(Path::new(&t.path), 10, t.current_risk.clone())
                    .into_iter()
                    .map(|c| format!("{} ({})", c.name, human_size(c.size_bytes)))
                    .collect::<Vec<_>>()
            } else {
                t.top_children.clone()
            };

            json!({
                "id": t.id,
                "name": t.name,
                "path": sanitize_path(&t.path, config.mask_username),
                "size": human_size(t.size_bytes),
                "fileCount": t.file_count,
                "lastActive": format_last_used(t.last_modified_days),
                "topChildren": children_summary
            })
        })
        .collect();

    let system_prompt = r#"你是资深 macOS 系统工程师与存储安全专家。
你的任务是根据用户提供的 macOS 目录/文件元数据摘要（不含文件内容），逐项判断：
1. 它是什么（所属软件或系统用途）
2. 是否可以安全删除（必须保守严谨：宁可标 warn，绝不把可能包含个人数据、聊天记录、数据库或源码的目录误标为 safe）
3. 删除后会有什么具体影响，是否能自动重建
4. 给出简明可执行建议（如建议直接移至废纸篓、下钻只删某个缓存子目录，或推荐专用命令行如 docker system prune）

严格只输出合法的 JSON 数组（不要任何额外解释文字），每项格式如下：
[
  {
    "id": "原样返回输入的 id",
    "risk": "safe | warn | protected",
    "whatItIs": "40字以内的清晰中文说明",
    "deleteImpact": "60字以内的真实后果与影响评估",
    "rebuildable": true,
    "advice": "40字以内的实操建议",
    "confidence": "高 | 中 | 低"
  }
]"#;

    let user_prompt = format!(
        "请分析以下 {} 个 macOS 磁盘空间占用项，并严格返回 JSON 数组：\n{}",
        payload.len(),
        serde_json::to_string_pretty(&payload).unwrap_or_default()
    );

    let raw_reply = call_llm(&config, system_prompt, &user_prompt, 60).await?;
    let json_str = extract_json_slice(&raw_reply);

    let parsed_items: Vec<RawAiItem> = serde_json::from_str(json_str).map_err(|e| {
        format!(
            "AI 返回格式解析失败（{}）。原始片段：{}",
            e,
            raw_reply.chars().take(220).collect::<String>()
        )
    })?;

    let now = Utc::now().format("%H:%M:%S").to_string();
    let mut results = Vec::new();

    for item in parsed_items {
        // 再次叠加后端硬保护安全兜底：即使 AI 误判为 safe，只要在系统白名单内仍强制 protected
        let matching_path = batch
            .iter()
            .find(|t| t.id == item.id)
            .map(|t| t.path.as_str());
        let mut final_risk = parse_risk(&item.risk);
        if let Some(p) = matching_path {
            if is_hard_protected(Path::new(p), &home) {
                final_risk = RiskLevel::Protected;
            }
        }

        results.push(AiBatchItemResult {
            id: item.id,
            verdict: AiVerdict {
                risk: final_risk,
                what_it_is: item.what_it_is,
                delete_impact: item.delete_impact,
                rebuildable: item.rebuildable,
                advice: item.advice,
                confidence: item.confidence,
                model: config.model.clone(),
                analyzed_at: now.clone(),
            },
        });
    }

    Ok(results)
}
