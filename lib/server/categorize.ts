/**
 * Server-only AI categorization (used by app/api/categorize/route.ts).
 * Config, auth, limits and providers live in ./ai.
 */
import {
  askWithFallback,
  authorizeAndCount,
  isConfigured,
  parseModelJSON,
  readConfig,
  type RouteResult,
  type ServerConfig,
} from "./ai";

export type { ServerConfig } from "./ai";

const MAX_CATEGORIES = 40;

export interface CategorizeInput {
  title: string;
  amount: number;
  type: "income" | "expense";
  categories: { id: string; label: string }[];
}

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
  const json = parseModelJSON(text);
  const id = String(json?.category ?? "").trim().toLowerCase();
  return id && categories.some((c) => c.id === id) ? id : null;
};

export const categorize = async (input: CategorizeInput, cfg: ServerConfig) => {
  const answer = await askWithFallback(
    { system: buildPrompt(input), user: userMessage(input) },
    cfg,
    (text) => parseCategory(text, input.categories),
    "categorize"
  );
  return answer ? { category: answer.value, provider: answer.provider } : { category: null, reason: "no_answer" };
};

/** Full request handling; returns status + JSON body. */
export const handleCategorize = async (
  token: string,
  body: unknown,
  cfg: ServerConfig = readConfig()
): Promise<RouteResult> => {
  if (!isConfigured(cfg)) return { status: 503, body: { error: "AI categorization is not configured" } };
  if (!token) return { status: 401, body: { error: "Missing token" } };
  const input = validateInput(body);
  if (!input) return { status: 400, body: { error: "Invalid request" } };
  const denied = await authorizeAndCount(token, cfg, "categorize");
  if (denied) return denied;
  return { status: 200, body: await categorize(input, cfg) };
};
