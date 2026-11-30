/**
 * Server-only AI categorization (used by app/api/categorize/route.ts).
 * Env: OPENAI_API_KEY and/or GEMINI_API_KEY, NEXT_PUBLIC_SUPABASE_URL,
 * NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; optional OPENAI_MODEL, GEMINI_MODEL, AI_DAILY_LIMIT.
 */

const TIMEOUT_MS = 15_000;
const MAX_CATEGORIES = 40;

export interface CategorizeInput {
  title: string;
  amount: number;
  type: "income" | "expense";
  categories: { id: string; label: string }[];
}

export interface ServerConfig {
  supabaseUrl: string;
  supabaseKey: string;
  openaiKey: string;
  geminiKey: string;
  openaiModel: string;
  geminiModel: string;
  dailyLimit: number;
}

const env = (name: string, fallback = "") => (process.env[name] || fallback).trim();

export const readConfig = (): ServerConfig => ({
  supabaseUrl: env("NEXT_PUBLIC_SUPABASE_URL").replace(/\/$/, ""),
  supabaseKey: env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  openaiKey: env("OPENAI_API_KEY"),
  geminiKey: env("GEMINI_API_KEY"),
  openaiModel: env("OPENAI_MODEL", "gpt-4o-mini"),
  geminiModel: env("GEMINI_MODEL", "gemini-2.5-flash"),
  dailyLimit: Number(env("AI_DAILY_LIMIT", "300")) || 300,
});

class UpstreamError extends Error {
  constructor(public status: number) {
    super(`HTTP ${status}`);
  }
}

const fetchJSON = async (url: string, init: RequestInit): Promise<unknown> => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await res.text();
  if (!res.ok) throw new UpstreamError(res.status);
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
};

export const validateInput = (body: unknown): CategorizeInput | null => {
  const b = (body ?? {}) as Record<string, unknown>;
  const title = typeof b.title === "string" ? b.title.trim().slice(0, 80) : "";
  const amount = Number(b.amount);
  const type = b.type === "income" || b.type === "expense" ? b.type : null;
  const categories = Array.isArray(b.categories)
    ? b.categories
        .slice(0, MAX_CATEGORIES)
        .filter(
          (c): c is { id: string; label: string } =>
            !!c && /^[a-z_]{1,30}$/.test(c.id) && typeof c.label === "string"
        )
        .map((c) => ({ id: c.id, label: c.label.slice(0, 40) }))
    : [];
  if (!title || !Number.isFinite(amount) || !type || categories.length < 2) return null;
  return { title, amount, type, categories };
};

const buildPrompt = ({ type, categories }: CategorizeInput) =>
  [
    `You categorize personal ${type} transactions for a user in India.`,
    `Pick exactly one category id from this list:\n${categories.map((c) => `- ${c.id}: ${c.label}`).join("\n")}`,
    'Reply with JSON only, like {"category":"<id>"}.',
  ].join("\n\n");

const userMessage = ({ title, amount }: CategorizeInput) =>
  `Transaction: ${JSON.stringify(title)}, amount ₹${amount}`;

export const parseCategory = (text: unknown, categories: CategorizeInput["categories"]) => {
  if (typeof text !== "string" || !text) return null;
  try {
    const json = JSON.parse(text.replace(/```(json)?/g, "").trim()) as { category?: unknown };
    const id = String(json.category ?? "").trim().toLowerCase();
    return categories.some((c) => c.id === id) ? id : null;
  } catch {
    return null;
  }
};

type Provider = (input: CategorizeInput, cfg: ServerConfig) => Promise<string | null>;

const askOpenAI: Provider = async (input, cfg) => {
  const body = (await fetchJSON("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.openaiKey}` },
    body: JSON.stringify({
      model: cfg.openaiModel,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: buildPrompt(input) },
        { role: "user", content: userMessage(input) },
      ],
    }),
  })) as { choices?: { message?: { content?: string } }[] } | null;
  return parseCategory(body?.choices?.[0]?.message?.content, input.categories);
};

const askGemini: Provider = async (input, cfg) => {
  const body = (await fetchJSON(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.geminiModel)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.geminiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildPrompt(input) }] },
        contents: [{ role: "user", parts: [{ text: userMessage(input) }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0 },
      }),
    }
  )) as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null;
  return parseCategory(body?.candidates?.[0]?.content?.parts?.[0]?.text, input.categories);
};

/** OpenAI first, Gemini as fallback. */
export const categorize = async (input: CategorizeInput, cfg: ServerConfig) => {
  const providers: [string, Provider][] = [];
  if (cfg.openaiKey) providers.push(["openai", askOpenAI]);
  if (cfg.geminiKey) providers.push(["gemini", askGemini]);
  for (const [name, ask] of providers) {
    try {
      const category = await ask(input, cfg);
      if (category) return { category, provider: name };
    } catch (err) {
      console.error(`categorize: ${name} failed (${err instanceof UpstreamError ? err.status : "network"})`);
    }
  }
  return { category: null, reason: "no_answer" };
};

const supabaseHeaders = (cfg: ServerConfig, token: string) => ({
  apikey: cfg.supabaseKey,
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
});

/** Full request handling; returns status + JSON body. */
export const handleCategorize = async (
  token: string,
  body: unknown,
  cfg: ServerConfig = readConfig()
): Promise<{ status: number; body: Record<string, unknown> }> => {
  if (!cfg.supabaseUrl || !cfg.supabaseKey || (!cfg.openaiKey && !cfg.geminiKey)) {
    return { status: 503, body: { error: "AI categorization is not configured" } };
  }
  if (!token) return { status: 401, body: { error: "Missing token" } };

  const input = validateInput(body);
  if (!input) return { status: 400, body: { error: "Invalid request" } };

  try {
    await fetchJSON(`${cfg.supabaseUrl}/auth/v1/user`, { headers: supabaseHeaders(cfg, token) });
  } catch {
    return { status: 401, body: { error: "Invalid session" } };
  }

  try {
    const used = await fetchJSON(`${cfg.supabaseUrl}/rest/v1/rpc/bump_ai_usage`, {
      method: "POST",
      headers: supabaseHeaders(cfg, token),
      body: "{}",
    });
    if (Number(used) > cfg.dailyLimit) return { status: 429, body: { error: "Daily AI limit reached" } };
  } catch (err) {
    console.error(`categorize: usage check failed (${err instanceof UpstreamError ? err.status : "network"})`);
    return { status: 503, body: { error: "Usage check unavailable" } };
  }

  return { status: 200, body: await categorize(input, cfg) };
};
