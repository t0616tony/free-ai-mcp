#!/usr/bin/env node
// free-ai MCP server：把多家免費 AI API 包成 Claude 可呼叫的工具。
// 零依賴（不用 npm install），需 Node 18 以上。
// API key 由 claude_desktop_config.json 的 env 傳入；模型可用 *_MODEL 環境變數覆寫。

const readline = require("readline");
const env = process.env;
const TIMEOUT_MS = 90000;

// 也可把 key 寫在同資料夾的 keys.txt（每行 KEY=值，# 開頭為註解）；環境變數優先
try {
  const fs = require("fs");
  const txt = fs.readFileSync(require("path").join(__dirname, "keys.txt"), "utf8");
  for (const line of txt.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && m[2] && !env[m[1]]) env[m[1]] = m[2];
  }
} catch {}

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
    desc: "把文字任務交給智譜 GLM Flash（免費，中文能力強）。適合中文寫作、潤稿、中文摘要。",
  },
  ask_mistral: {
    label: "Mistral",
    url: "https://api.mistral.ai/v1/chat/completions",
    keyVar: "MISTRAL_API_KEY",
    model: env.MISTRAL_MODEL || "mistral-small-latest",
    desc: "把文字任務交給 Mistral（免費 Free mode，額度最大，每月約 10 億 token 級）。適合大量批次、長文整理、程式碼（可用 model=codestral-latest）。",
  },
  ask_sambanova: {
    label: "SambaNova",
    url: "https://api.sambanova.ai/v1/chat/completions",
    keyVar: "SAMBANOVA_API_KEY",
    model: env.SAMBANOVA_MODEL || "Meta-Llama-3.3-70B-Instruct",
    desc: "把文字任務交給 SambaNova（免費，每天次數少約 20 次但每次可長）。適合一次性長文處理。",
  },
  ask_nvidia: {
    label: "NVIDIA NIM",
    url: "https://integrate.api.nvidia.com/v1/chat/completions",
    keyVar: "NVIDIA_API_KEY",
    model: env.NVIDIA_MODEL || "minimaxai/minimax-m3.1-flash",
    desc: "把文字任務交給 NVIDIA NIM（免費試用，模型多：Llama、DeepSeek、Qwen 等）。一般文字任務備援。",
  },
  ask_cloudflare: {
    label: "Cloudflare Workers AI",
    get url() {
      return `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID || "未設定CLOUDFLARE_ACCOUNT_ID"}/ai/v1/chat/completions`;
    },
    keyVar: "CLOUDFLARE_API_TOKEN",
    model: env.CLOUDFLARE_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    desc: "把文字任務交給 Cloudflare Workers AI（免費每天 10,000 Neurons）。適合短任務、分類。",
  },
  ask_cohere: {
    label: "Cohere",
    url: "https://api.cohere.ai/compatibility/v1/chat/completions",
    keyVar: "COHERE_API_KEY",
    model: env.COHERE_MODEL || "command-a-03-2025",
    desc: "把文字任務交給 Cohere（試用 key 每月 1,000 次）。適合摘要、資料擷取、多語言。",
  },
  ask_github: {
    label: "GitHub Models",
    url: "https://models.github.ai/inference/chat/completions",
    keyVar: "GITHUB_TOKEN",
    model: env.GITHUB_MODEL || "openai/gpt-4.1-mini",
    desc: "把文字任務交給 GitHub Models（GitHub 帳號免費，可用 GPT 系列；輸入輸出長度限制嚴）。適合短問答、程式小問題。",
  },
  ask_deepseek: {
    label: "DeepSeek",
    url: "https://api.deepseek.com/chat/completions",
    keyVar: "DEEPSEEK_API_KEY",
    model: env.DEEPSEEK_MODEL || "deepseek-chat",
    desc: "把文字任務交給 DeepSeek（註冊送一次性額度，用完要付費）。中文、推理、程式都強；省著用。",
  },
  ask_grok: {
    label: "xAI Grok",
    url: "https://api.x.ai/v1/chat/completions",
    keyVar: "XAI_API_KEY",
    model: env.XAI_MODEL || "grok-3-mini",
    desc: "把文字任務交給 xAI Grok（註冊送額度）。一般文字任務備援；省著用。",
  },
  ask_pollinations: {
    label: "Pollinations",
    url: "https://text.pollinations.ai/openai",
    keyVar: "POLLINATIONS_API_KEY",
    noKey: true,
    model: env.POLLINATIONS_MODEL || "openai",
    desc: "把文字任務交給 Pollinations（免 key，依 IP 限速）。其他都不能用時的最後備援，不要送機密資料。",
  },
};

// ask_free 自動輪替順序（額度大的先、一次性額度的最後）
const FREE_ORDER = (env.FREE_ORDER ||
  "ask_gemini,ask_mistral,ask_groq,ask_cerebras,ask_glm,ask_nvidia,ask_cloudflare,ask_github,ask_cohere,ask_sambanova,ask_openrouter,ask_pollinations"
).split(",").map((x) => x.trim()).filter(Boolean);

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
  {
    name: "ask_gemini",
    description: "把文字任務交給 Google Gemini（免費額度）。適合翻譯（含中印互譯）、摘要、改寫、長文整理。",
    inputSchema: schema("Gemini", GEMINI_MODEL),
  },
  ...Object.entries(OPENAI_COMPAT).map(([name, p]) => ({
    name,
    description: p.desc,
    inputSchema: schema(p.label, p.model),
  })),
  {
    name: "ask_free",
    description: "自動找一家有額度的免費 AI 處理文字任務：依序嘗試 Gemini、Mistral、Groq…，失敗或額度用完就換下一家，回覆會註明是哪家做的。不指定供應商時用這個。",
    inputSchema: {
      type: "object",
      properties: { prompt: { type: "string", description: "完整指示與內容" } },
      required: ["prompt"],
    },
  },
];

function hasKey(name) {
  if (name === "ask_gemini") return !!env.GEMINI_API_KEY;
  const p = OPENAI_COMPAT[name];
  return !!p && (p.noKey || !!env[p.keyVar]);
}

async function callOne(name, prompt, model) {
  try {
    const rules = require("fs").readFileSync(require("path").join(__dirname, "rules.txt"), "utf8").trim();
    if (rules) prompt = rules + "\n\n---\n【任務】\n" + prompt;
  } catch {}
  if (name === "ask_gemini") return askGemini(prompt, model);
  if (OPENAI_COMPAT[name]) return askOpenAICompat(OPENAI_COMPAT[name], prompt, model);
  throw new Error(`未知工具 ${name}`);
}

async function askFree(prompt) {
  const errs = [];
  for (const name of FREE_ORDER) {
    if (!hasKey(name)) continue;
    try {
      const text = await callOne(name, prompt);
      return `[由 ${name.replace("ask_", "")} 回覆]\n${text}`;
    } catch (e) {
      errs.push(`${name}: ${String(e.message || e).slice(0, 150)}`);
    }
  }
  throw new Error("所有免費 AI 都失敗：\n" + (errs.join("\n") || "沒有任何已設定的 key"));
}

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
  if (!key && !p.noKey) throw new Error(`未設定 ${p.keyVar}`);
  const headers = { "Content-Type": "application/json" };
  if (key) headers.Authorization = `Bearer ${key}`;
  if (p.keyVar === "GITHUB_TOKEN") { headers.Accept = "application/vnd.github+json"; headers["X-GitHub-Api-Version"] = "2022-11-28"; }
  const res = await fetch(p.url, {
    method: "POST",
    headers,
    body: JSON.stringify({ model: model || p.model, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const raw = await res.text();
  let data;
  try { data = JSON.parse(raw); } catch { data = { error: { message: raw.slice(0, 300) } }; }
  if (!res.ok) throw new Error(`${p.label} ${res.status}: ${data.error?.message || JSON.stringify(data)}`);
  return data.choices?.[0]?.message?.content || `(${p.label} 無回應內容) ${raw.slice(0, 300)}`;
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
          serverInfo: { name: "free-ai", version: "3.0.0" },
        },
      });
    }
    if (method === "ping") return send({ jsonrpc: "2.0", id, result: {} });
    if (method === "tools/list") return send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    if (method === "tools/call") {
      const { name, arguments: args = {} } = params || {};
      try {
        let text;
        if (name === "ask_free") text = await askFree(args.prompt);
        else text = await callOne(name, args.prompt, args.model);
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
