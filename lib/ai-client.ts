import type { SummaryInput } from "./ai-summary";
import { categoriesFor, isValidCategory } from "./categories";
import { AI_TIMEOUT_MS } from "./constants";
import { fetchJSON, HttpError } from "./http";
import type { Transaction } from "./types";

/**
 * Asks our /api/categorize route (which holds the OpenAI/Gemini keys).
 * Resolves to a category id or null; never throws — the keyword guess is the fallback.
 */
export const categorizeRemote = async (
  tx: Pick<Transaction, "title" | "amount" | "type">,
  accessToken: string | null
): Promise<string | null> => {
  if (!accessToken) return null;
  try {
    const body = await fetchJSON<{ category?: string | null }>(
      "/api/categorize",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          title: tx.title,
          amount: tx.amount,
          type: tx.type,
          categories: categoriesFor(tx.type).map(({ id, label }) => ({ id, label })),
        }),
      },
      AI_TIMEOUT_MS
    );
    const id = body?.category;
    return id && isValidCategory(tx.type, id) ? id : null;
  } catch (err) {
    if (!(err instanceof HttpError && err.status === 429)) {
      console.warn("AI categorization unavailable:", err instanceof Error ? err.message : err);
    }
    return null;
  }
};

/** Asks /api/summary for 1–3 short lines about the period. Throws a user-facing message on failure. */
export const summarizeRemote = async (input: SummaryInput, accessToken: string | null): Promise<string[]> => {
  if (!accessToken) throw new Error("Sign in to use AI summaries");
  let lines: unknown;
  try {
    const body = await fetchJSON<{ lines?: unknown }>(
      "/api/summary",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(input),
      },
      AI_TIMEOUT_MS
    );
    lines = body?.lines;
  } catch (err) {
    if (err instanceof HttpError && err.status === 429) throw new Error("Daily AI limit reached. Try again tomorrow.");
    console.warn("AI summary unavailable:", err instanceof Error ? err.message : err);
    throw new Error("Couldn't get a summary right now. Please try again.");
  }
  const clean = Array.isArray(lines) ? lines.filter((l): l is string => typeof l === "string" && l.trim() !== "") : [];
  if (!clean.length) throw new Error("Couldn't get a summary right now. Please try again.");
  return clean;
};
