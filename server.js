#!/usr/bin/env node
// free-ai MCP server：把多家免費 AI API 包成 Claude 可呼叫的工具。
// 零依賴（不用 npm install），需 Node 18 以上。
// API key 由 claude_desktop_config.json 的 env 傳入；模型可用 *_MODEL 環境變數覆寫。

const readline = require("readline");
const env = process.env;
const TIMEOUT_MS = 90000;

// OpenAI 相容的供應商
const OPENAI_COMPAT = {
  ask_groq: {
    label: "Groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    keyVar: "GROQ_API_KEY",
    model: env.GROQ_MODEL || "openai/gpt-oss-120b",
    desc: "把文字任務交給 Groq（免費額度，速度極快，gpt-oss 開源模型）。適合簡單問答、分類、短翻譯。",
  },
  ask_cerebras: {
    label: "Cerebras",
    url: "https://api.cerebras.ai/v1/chat/completions",
    keyVar: "CEREBRAS_API_KEY",
    model: env.CEREBRAS_MODEL || "gpt-oss-120b",
    desc: "把文字任務交給 Cerebras（免費每天約 100 萬 token，速度快）。適合大量批次處理、長文逐段翻譯或整理。",
  },
  ask_openrouter: {
    label: "OpenRouter",
    url: "https://openrouter.ai/api/v1/chat/completions",
    keyVar: "OPENROUTER_API_KEY",
    model: env.OPENROUTER_MODEL || "openrouter/free",
    desc: "把文字任務交給 OpenRouter 免費模型（每天約 50 次）。當其他工具額度用完時的備援。",
  },
  ask_glm: {
    label: "智譜 GLM",
    url: "https://api.z.ai/api/paas/v4/chat/completions",
    keyVar: "ZAI_API_KEY",
    model: env.ZAI_MODEL || "glm-4.7-flash",
    fallback: ["glm-4.5-flash"], // 預設模型忙線（429）時自動改用
    desc: "把文字任務交給智譜 GLM Flash（免費，中文能力強）。適合中文寫作、潤稿、中文摘要。",
  },
};

// 只開放有填 key 的工具（空白或 PASTE_ 開頭的佔位字串視為未設定）
const hasKey = (v) => !!env[v] && !env[v].startsWith("PASTE_");
for (const [name, p] of Object.entries(OPENAI_COMPAT)) {
  if (!hasKey(p.keyVar)) delete OPENAI_COMPAT[name];
}

const GEMINI_MODEL = env.GEMINI_MODEL || "gemini-3.5-flash";

function schema(label, model) {
  return {
    type: "object",
    properties: {
      prompt: { type: "string", description: `要給 ${label} 的完整指示與內容` },
      model: { type: "string", description: `選填，預設 ${model}` },
    },
    required: ["prompt"],
  };
}

const TOOLS = [
  ...(hasKey("GEMINI_API_KEY")
    ? [
        {
          name: "ask_gemini",
          description: "把文字任務交給 Google Gemini（免費額度）。適合翻譯、摘要、改寫、長文整理。",
          inputSchema: schema("Gemini", GEMINI_MODEL),
        },
      ]
    : []),
  ...Object.entries(OPENAI_COMPAT).map(([name, p]) => ({
    name,
    description: p.desc,
    inputSchema: schema(p.label, p.model),
  })),
];

async function askGemini(prompt, model) {
  const key = env.GEMINI_API_KEY;
  if (!key) throw new Error("未設定 GEMINI_API_KEY");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model || GEMINI_MODEL}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${data.error?.message || JSON.stringify(data)}`);
  const parts = data.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || "").join("") || "(Gemini 無回應內容)";
}

async function askOpenAICompat(p, prompt, model) {
  const key = env[p.keyVar];
  if (!key) throw new Error(`未設定 ${p.keyVar}`);
  // 使用者指定模型時只試那一個；否則預設模型忙線（429）就依序改用備援模型
  const models = model ? [model] : [p.model, ...(p.fallback || [])];
  let lastErr;
  for (const m of models) {
    const res = await fetch(p.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: m, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = await res.json();
    if (res.ok) return data.choices?.[0]?.message?.content || `(${p.label} 無回應內容)`;
    lastErr = new Error(`${p.label} ${res.status}（${m}）: ${data.error?.message || JSON.stringify(data)}`);
    if (res.status !== 429) break;
  }
  throw lastErr;
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

async function handle(req) {
  const { id, method, params } = req;
  if (id === undefined) return; // notification，不回應
  try {
    if (method === "initialize") {
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion || "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "free-ai", version: "2.0.0" },
        },
      });
    }
    if (method === "ping") return send({ jsonrpc: "2.0", id, result: {} });
    if (method === "tools/list") return send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    if (method === "tools/call") {
      const { name, arguments: args = {} } = params || {};
      try {
        let text;
        if (name === "ask_gemini") text = await askGemini(args.prompt, args.model);
        else if (OPENAI_COMPAT[name]) text = await askOpenAICompat(OPENAI_COMPAT[name], args.prompt, args.model);
        else throw new Error(`未知工具 ${name}`);
        return send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text }] } });
      } catch (e) {
        return send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: String(e.message || e) }], isError: true } });
      }
    }
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (e) {
    send({ jsonrpc: "2.0", id, error: { code: -32603, message: String(e.message || e) } });
  }
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    return;
  }
  handle(req);
});
