/**
 * Server-only AI plumbing shared by the AI routes: config, session check,
 * per-user daily limit, and OpenAI → Gemini fallback.
 * Env: OPENAI_API_KEY and/or GEMINI_API_KEY, NEXT_PUBLIC_SUPABASE_URL,
 * NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; optional OPENAI_MODEL, GEMINI_MODEL, AI_DAILY_LIMIT.
 */

const TIMEOUT_MS = 15_000;

export interface ServerConfig {
  supabaseUrl: string;
  supabaseKey: string;
  openaiKey: string;
  geminiKey: string;
  openaiModel: string;
  geminiModel: string;
  dailyLimit: number;
}

export interface RouteResult {
  status: number;
  body: Record<string, unknown>;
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

export class UpstreamError extends Error {
  constructor(public status: number) {
    super(`HTTP ${status}`);
  }
}

export const fetchJSON = async (url: string, init: RequestInit): Promise<unknown> => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await res.text();
  if (!res.ok) throw new UpstreamError(res.status);
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
};

const reason = (err: unknown) => (err instanceof UpstreamError ? err.status : "network");

/** Strips ```json fences and parses; null when it isn't JSON. */
export const parseModelJSON = (text: unknown): Record<string, unknown> | null => {
  if (typeof text !== "string" || !text) return null;
  try {
    const json = JSON.parse(text.replace(/```(json)?/g, "").trim()) as unknown;
    return json && typeof json === "object" ? (json as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

export const isConfigured = (cfg: ServerConfig) =>
  Boolean(cfg.supabaseUrl && cfg.supabaseKey && (cfg.openaiKey || cfg.geminiKey));

const supabaseHeaders = (cfg: ServerConfig, token: string) => ({
  apikey: cfg.supabaseKey,
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json",
});

/**
 * Checks the user's session, then counts one AI call against their daily limit.
 * Returns an error result to send back, or null to go ahead.
 */
export const authorizeAndCount = async (token: string, cfg: ServerConfig, tag: string): Promise<RouteResult | null> => {
  if (!token) return { status: 401, body: { error: "Missing token" } };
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
    console.error(`${tag}: usage check failed (${reason(err)})`);
    return { status: 503, body: { error: "Usage check unavailable" } };
  }
  return null;
};

export interface Prompt {
  system: string;
  user: string;
  /** 0 = deterministic (categorizing); a little higher reads more naturally (summaries). */
  temperature?: number;
}

const askOpenAI = async (p: Prompt, cfg: ServerConfig): Promise<string | undefined> => {
  const body = (await fetchJSON("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.openaiKey}` },
    body: JSON.stringify({
      model: cfg.openaiModel,
      response_format: { type: "json_object" },
      ...(p.temperature !== undefined ? { temperature: p.temperature } : {}),
      messages: [
        { role: "system", content: p.system },
        { role: "user", content: p.user },
      ],
    }),
  })) as { choices?: { message?: { content?: string } }[] } | null;
  return body?.choices?.[0]?.message?.content;
};

const askGemini = async (p: Prompt, cfg: ServerConfig): Promise<string | undefined> => {
  const body = (await fetchJSON(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.geminiModel)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.geminiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: p.system }] },
        contents: [{ role: "user", parts: [{ text: p.user }] }],
        generationConfig: { responseMimeType: "application/json", temperature: p.temperature ?? 0 },
      }),
    }
  )) as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null;
  return body?.candidates?.[0]?.content?.parts?.[0]?.text;
};

/**
 * OpenAI first, Gemini as fallback. A provider whose answer `parse` rejects
 * counts as failed, so the next one gets a chance.
 */
export const askWithFallback = async <T>(
  prompt: Prompt,
  cfg: ServerConfig,
  parse: (text: string | undefined) => T | null,
  tag: string
): Promise<{ value: T; provider: string } | null> => {
  const providers: [string, typeof askOpenAI][] = [];
  if (cfg.openaiKey) providers.push(["openai", askOpenAI]);
  if (cfg.geminiKey) providers.push(["gemini", askGemini]);
  for (const [name, ask] of providers) {
    try {
      const value = parse(await ask(prompt, cfg));
      if (value !== null) return { value, provider: name };
    } catch (err) {
      console.error(`${tag}: ${name} failed (${reason(err)})`);
    }
  }
  return null;
};
