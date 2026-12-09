import { getCategory } from "./categories";
import { CACHE_PREFIX } from "./constants";
import { parseISODate, toISODate } from "./date";
import { readJSON, removeKey, writeJSON } from "./storage";
import type { Transaction } from "./types";

/** What the AI sees: totals and a few big entries, never the full list. */
export interface SummaryInput {
  period: string;
  comparedWith: string;
  spent: number;
  previousSpent: number;
  income: number;
  categories: { name: string; amount: number; previous: number }[];
  weekdayDailyAvg: number;
  weekendDailyAvg: number;
  biggest: { title: string; amount: number; category: string }[];
}

const MAX_CATEGORIES = 8;
const MAX_BIGGEST = 5;
const MAX_CACHED = 20;

const expenses = (list: Transaction[]) => list.filter((t) => t.type === "expense");
const sum = (list: Transaction[]) => list.reduce((s, t) => s + t.amount, 0);
const round2 = (n: number) => Math.round(n * 100) / 100;
const isWeekend = (iso: string) => [0, 6].includes(parseISODate(iso).getDay());

/** Weekend and weekday day counts in the range, stopping at today for a period still running. */
const countDays = (start: string, end: string, today: Date) => {
  const last = end < toISODate(today) ? end : toISODate(today);
  let weekend = 0;
  let weekday = 0;
  for (let d = parseISODate(start); toISODate(d) <= last; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    if (isWeekend(toISODate(d))) weekend += 1;
    else weekday += 1;
  }
  return { weekend, weekday };
};

export const buildSummaryInput = (
  current: Transaction[],
  previous: Transaction[],
  range: { start: string; end: string; label: string },
  comparedWith: string,
  today: Date = new Date()
): SummaryInput => {
  const spentNow = expenses(current);
  const spentBefore = expenses(previous);
  const byCategory = (list: Transaction[]) =>
    list.reduce((m, t) => m.set(t.category, (m.get(t.category) ?? 0) + t.amount), new Map<string, number>());
  const now = byCategory(spentNow);
  const before = byCategory(spentBefore);
  const days = countDays(range.start, range.end, today);
  // Averages cover only days so far; entries dated later in the period don't count yet.
  const soFar = spentNow.filter((t) => t.date <= toISODate(today));

  return {
    period: range.label,
    comparedWith,
    spent: round2(sum(spentNow)),
    previousSpent: round2(sum(spentBefore)),
    income: round2(sum(current.filter((t) => t.type === "income"))),
    categories: [...new Set([...now.keys(), ...before.keys()])]
      .map((id) => ({ name: getCategory(id).label, amount: round2(now.get(id) ?? 0), previous: round2(before.get(id) ?? 0) }))
      .sort((a, b) => b.amount - a.amount || b.previous - a.previous)
      .slice(0, MAX_CATEGORIES),
    weekdayDailyAvg: days.weekday ? sum(soFar.filter((t) => !isWeekend(t.date))) / days.weekday : 0,
    weekendDailyAvg: days.weekend ? sum(soFar.filter((t) => isWeekend(t.date))) / days.weekend : 0,
    biggest: [...spentNow]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, MAX_BIGGEST)
      .map((t) => ({ title: t.title, amount: t.amount, category: getCategory(t.category).label })),
  };
};

/** Same data → same key, so an unchanged month never costs a second AI call. */
export const summaryKey = (input: SummaryInput): string => {
  const text = JSON.stringify(input);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return `${input.period}:${(hash >>> 0).toString(36)}`;
};

type Cache = { key: string; lines: string[] }[];
const cacheKey = (userId: string) => `${CACHE_PREFIX}summary.${userId}`;

export const loadCachedSummary = (userId: string, key: string): string[] | null => {
  const hit = readJSON<Cache>(cacheKey(userId), []).find?.((c) => c.key === key);
  return hit && Array.isArray(hit.lines) ? hit.lines : null;
};

export const saveCachedSummary = (userId: string, key: string, lines: string[]) => {
  const rest = readJSON<Cache>(cacheKey(userId), []).filter?.((c) => c.key !== key) ?? [];
  writeJSON(cacheKey(userId), [{ key, lines }, ...rest].slice(0, MAX_CACHED));
};

export const clearSummaryCache = (userId: string) => removeKey(cacheKey(userId));
