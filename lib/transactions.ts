import { guessCategory, isValidCategory } from "./categories";
import { CACHE_PREFIX, MAX_AMOUNT, MAX_TITLE_LENGTH } from "./constants";
import { clearSummaryCache } from "./ai-summary";
import { clearSpacesCache } from "./spaces";
import { readJSON, removeKey, writeJSON } from "./storage";
import type { OutboxOp, Transaction, TransactionInput } from "./types";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns a user-facing error message, or null when valid. */
export const validateInput = ({ title, amount, date }: Partial<TransactionInput>): string | null => {
  if (!String(title ?? "").trim()) return "Please enter what it was for";
  if (String(title).trim().length > MAX_TITLE_LENGTH) return "Keep the description under 80 characters";
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return "Please enter an amount above 0";
  if (n > MAX_AMOUNT) return "That amount looks too large";
  if (!ISO_DATE.test(date ?? "")) return "Please pick a valid date";
  return null;
};

/**
 * A user-picked category is final ("manual"); otherwise the keyword guess
 * shows instantly and AI refines it in the background ("pending").
 */
export const buildTransaction = (
  { title, amount, type, date, category, spaceId = null }: TransactionInput,
  base: Partial<Pick<Transaction, "id" | "createdAt">> = {}
): Transaction => {
  const cleanTitle = title.trim();
  const manual = Boolean(category) && isValidCategory(type, category!);
  const now = Date.now();
  return {
    id: base.id ?? crypto.randomUUID(),
    createdAt: base.createdAt ?? now,
    updatedAt: now,
    title: cleanTitle,
    amount: Math.round(Math.abs(Number(amount)) * 100) / 100,
    type,
    date,
    category: manual ? category! : guessCategory(cleanTitle, type),
    categorySource: manual ? "manual" : "keyword",
    categoryStatus: manual ? "done" : "pending",
    spaceId: spaceId || null,
  };
};

const isTransaction = (t: unknown): t is Transaction => {
  const x = t as Transaction;
  return (
    !!x &&
    typeof x.id === "string" &&
    typeof x.title === "string" &&
    Number.isFinite(x.amount) &&
    (x.type === "income" || x.type === "expense") &&
    ISO_DATE.test(x.date ?? "")
  );
};

/** Valid entries only; entries saved before spaces existed become Personal. */
export const sanitizeList = (list: unknown): Transaction[] =>
  Array.isArray(list)
    ? list.filter(isTransaction).map((t) => ({ ...t, spaceId: t.spaceId ?? null }))
    : [];

const cacheKey = (userId: string) => `${CACHE_PREFIX}${userId}`;

/** Per-user device cache: instant startup + offline outbox. */
export const loadUserCache = (userId: string): { transactions: Transaction[]; outbox: OutboxOp[] } => {
  const cache = readJSON<{ transactions?: unknown; outbox?: unknown } | null>(cacheKey(userId), null);
  return {
    transactions: sanitizeList(cache?.transactions),
    outbox: Array.isArray(cache?.outbox) ? (cache.outbox as OutboxOp[]).filter((o) => o?.seq) : [],
  };
};

export const saveUserCache = (userId: string, transactions: Transaction[], outbox: OutboxOp[]) =>
  writeJSON(cacheKey(userId), { transactions, outbox });

/** Forgets everything this device keeps for the user (entries and spaces). */
export const clearUserCache = (userId: string) => {
  removeKey(cacheKey(userId));
  clearSpacesCache(userId);
  clearSummaryCache(userId);
};
