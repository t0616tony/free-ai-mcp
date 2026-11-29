// free-ai 雲端版：Cloudflare Worker 上的遠端 MCP server（Streamable HTTP，無狀態）。
// 讓 claude.ai 網頁版與手機 App 也能用 free-ai。
// 網址：https://<你的 worker>.workers.dev/mcp/<MCP_SECRET>
// API key 與 MCP_SECRET 都放在 Cloudflare 的 Secrets，不寫進程式碼。

import RULES from "../rules.txt";

const TIMEOUT_MS = 60000;

function providers(env) {
  return {
    ask_groq: { label: "Groq", url: "https://api.groq.com/openai/v1/chat/completions", keyVar: "GROQ_API_KEY", model: env.GROQ_MODEL || "openai/gpt-oss-120b", desc: "把文字任務交給 Groq（速度極快）。適合快速短問答、分類；格式易跑掉，要求逐行。" },
    ask_cerebras: { label: "Cerebras", url: "https://api.cerebras.ai/v1/chat/completions", keyVar: "CEREBRAS_API_KEY", model: env.CEREBRAS_MODEL || "gpt-oss-120b", desc: "把文字任務交給 Cerebras。適合大量批次處理。" },
    ask_openrouter: { label: "OpenRouter", url: "https://openrouter.ai/api/v1/chat/completions", keyVar: "OPENROUTER_API_KEY", model: env.OPENROUTER_MODEL || "openrouter/free", desc: "把文字任務交給 OpenRouter 免費模型（每天約 50 次）。備援。" },
    ask_glm: { label: "智譜 GLM", url: "https://api.z.ai/api/paas/v4/chat/completions", keyVar: "ZAI_API_KEY", model: env.ZAI_MODEL || "glm-4.7-flash", desc: "把文字任務交給智譜 GLM Flash。只用於中文潤稿，結果要審。" },
    ask_mistral: { label: "Mistral", url: "https://api.mistral.ai/v1/chat/completions", keyVar: "MISTRAL_API_KEY", model: env.MISTRAL_MODEL || "mistral-small-latest", desc: "把文字任務交給 Mistral。" },
    ask_sambanova: { label: "SambaNova", url: "https://api.sambanova.ai/v1/chat/completions", keyVar: "SAMBANOVA_API_KEY", model: env.SAMBANOVA_MODEL || "Meta-Llama-3.3-70B-Instruct", desc: "把文字任務交給 SambaNova（每天次數少）。一次性長文處理。" },
    ask_nvidia: { label: "NVIDIA NIM", url: "https://integrate.api.nvidia.com/v1/chat/completions", keyVar: "NVIDIA_API_KEY", model: env.NVIDIA_MODEL || "minimaxai/minimax-m3.1-flash", desc: "把文字任務交給 NVIDIA NIM。一般文字任務備援。" },
    ask_cloudflare: { label: "Cloudflare Workers AI", url: `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID || "未設定CLOUDFLARE_ACCOUNT_ID"}/ai/v1/chat/completions`, keyVar: "CLOUDFLARE_API_TOKEN", model: env.CLOUDFLARE_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast", desc: "把文字任務交給 Cloudflare Workers AI。適合大量短任務；改寫會漏內容要審。" },
    ask_cohere: { label: "Cohere", url: "https://api.cohere.ai/compatibility/v1/chat/completions", keyVar: "COHERE_API_KEY", model: env.COHERE_MODEL || "command-a-03-2025", desc: "把文字任務交給 Cohere（每月 1,000 次）。中文公文、中印翻譯備援、摘要。" },
    ask_github: { label: "GitHub Models", url: "https://models.github.ai/inference/chat/completions", keyVar: "GITHUB_TOKEN", model: env.GITHUB_MODEL || "openai/gpt-4.1-mini", desc: "把文字任務交給 GitHub Models。短問答。", extraHeaders: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" } },
    ask_deepseek: { label: "DeepSeek", url: "https://api.deepseek.com/chat/completions", keyVar: "DEEPSEEK_API_KEY", model: env.DEEPSEEK_MODEL || "deepseek-chat", desc: "把文字任務交給 DeepSeek（一次性額度）。省著用。" },
    ask_grok: { label: "xAI Grok", url: "https://api.x.ai/v1/chat/completions", keyVar: "XAI_API_KEY", model: env.XAI_MODEL || "grok-3-mini", desc: "把文字任務交給 xAI Grok（一次性額度）。省著用。" },
    ask_pollinations: { label: "Pollinations", url: "https://text.pollinations.ai/openai", keyVar: "POLLINATIONS_API_KEY", noKey: true, model: env.POLLINATIONS_MODEL || "openai", desc: "把文字任務交給 Pollinations（免 key）。最後備援，不要送機密資料。" },
  };
}

const DEFAULT_ORDER = "ask_gemini,ask_cohere,ask_groq,ask_cloudflare,ask_nvidia,ask_openrouter,ask_pollinations";

function geminiModel(env) {
  return env.GEMINI_MODEL || "gemini-3.5-flash";
}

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

function hasKey(env, P, name) {
  if (name === "ask_gemini") return !!env.GEMINI_API_KEY;
  const p = P[name];
  return !!p && (p.noKey || !!env[p.keyVar]);
}

// 只列出有設定 key 的工具，避免 Claude 呼叫到不能用的
function tools(env) {
  const P = providers(env);
  const list = [];
  if (hasKey(env, P, "ask_gemini")) {
    list.push({ name: "ask_gemini", description: "把文字任務交給 Google Gemini。翻譯（含中印互譯）、中文正式文、重要任務首選。", inputSchema: schema("Gemini", geminiModel(env)) });
  }
  for (const [name, p] of Object.entries(P)) {
    if (hasKey(env, P, name)) list.push({ name, description: p.desc, inputSchema: schema(p.label, p.model) });
  }
  list.push({
    name: "ask_free",
    description: "自動找一家有額度的免費 AI 處理文字任務，失敗就換下一家，回覆會註明是哪家做的。不指定供應商時用這個。",
    inputSchema: { type: "object", properties: { prompt: { type: "string", description: "完整指示與內容" } }, required: ["prompt"] },
  });
  return list;
}

function withRules(prompt) {
  const r = (RULES || "").trim();
  return r ? r + "\n\n---\n【任務】\n" + prompt : prompt;
}

async function askGemini(env, prompt, model) {
  const key = env.GEMINI_API_KEY;
  if (!key) throw new Error("未設定 GEMINI_API_KEY");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model || geminiModel(env)}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${data.error?.message || JSON.stringify(data)}`);
  const parts = data.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || "").join("") || "(Gemini 無回應內容)";
}

async function askOpenAICompat(env, p, prompt, model) {
  const key = env[p.keyVar];
  if (!key && !p.noKey) throw new Error(`未設定 ${p.keyVar}`);
  const headers = { "Content-Type": "application/json", ...(p.extraHeaders || {}) };
  if (key) headers.Authorization = `Bearer ${key}`;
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

async function callOne(env, name, prompt, model) {
  if (!prompt) throw new Error("缺少 prompt");
  prompt = withRules(prompt);
  if (name === "ask_gemini") return askGemini(env, prompt, model);
  const P = providers(env);
  if (P[name]) return askOpenAICompat(env, P[name], prompt, model);
  throw new Error(`未知工具 ${name}`);
}

async function askFree(env, prompt) {
  const P = providers(env);
  const order = (env.FREE_ORDER || DEFAULT_ORDER).split(",").map((x) => x.trim()).filter(Boolean);
  const errs = [];
  for (const name of order) {
    if (!hasKey(env, P, name)) continue;
    try {
      const text = await callOne(env, name, prompt);
      return `[由 ${name.replace("ask_", "")} 回覆]\n${text}`;
    } catch (e) {
      errs.push(`${name}: ${String(e.message || e).slice(0, 150)}`);
    }
  }
  throw new Error("所有免費 AI 都失敗：\n" + (errs.join("\n") || "沒有任何已設定的 key"));
}

async function handle(env, req) {
  const { id, method, params } = req || {};
  if (id === undefined || id === null) return null; // notification
  const ok = (result) => ({ jsonrpc: "2.0", id, result });
  try {
    if (method === "initialize") {
      return ok({
        protocolVersion: params?.protocolVersion || "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "free-ai", version: "3.1.0-cloud" },
      });
    }
    if (method === "ping") return ok({});
    if (method === "tools/list") return ok({ tools: tools(env) });
    if (method === "tools/call") {
      const { name, arguments: args = {} } = params || {};
      try {
        const text = name === "ask_free" ? await askFree(env, args.prompt) : await callOne(env, name, args.prompt, args.model);
        return ok({ content: [{ type: "text", text }] });
      } catch (e) {
        return ok({ content: [{ type: "text", text: String(e.message || e) }], isError: true });
      }
    }
    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
  } catch (e) {
    return { jsonrpc: "2.0", id, error: { code: -32603, message: String(e.message || e) } };
  }
}

// 比對密碼時用固定時間比較，避免被逐字猜出
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/mcp\/([^/]+)\/?$/);

    if (url.pathname === "/") return new Response("free-ai MCP 雲端版運作中", { status: 200 });
    if (!m) return new Response("Not found", { status: 404 });
    if (!env.MCP_SECRET || env.MCP_SECRET.length < 16) return new Response("伺服器未設定 MCP_SECRET（至少 16 字）", { status: 500 });
    if (!safeEqual(decodeURIComponent(m[1]), env.MCP_SECRET)) return new Response("Not found", { status: 404 });

    if (request.method === "GET") return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
    if (request.method === "DELETE") return new Response(null, { status: 200 });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }

    if (Array.isArray(body)) {
      const out = (await Promise.all(body.map((r) => handle(env, r)))).filter(Boolean);
      return out.length ? json(out) : new Response(null, { status: 202 });
    }
    const out = await handle(env, body);
    return out ? json(out) : new Response(null, { status: 202 });
  },
};
