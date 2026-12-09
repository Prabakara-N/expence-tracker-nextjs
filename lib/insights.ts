import { getCategory } from "./categories";
import { formatMoney } from "./format";
import type { Category, PeriodId, Transaction, TxType } from "./types";

export interface CategoryChange extends Category {
  current: number;
  previous: number;
  diff: number;
  /** Whole-number % change; null when the previous amount was 0. */
  pct: number | null;
}

export interface Comparison {
  current: number;
  previous: number;
  diff: number;
  pct: number | null;
  /** Categories that changed, biggest change first. */
  categories: CategoryChange[];
}

const percent = (diff: number, previous: number) => (previous > 0 ? Math.round((diff / previous) * 100) : null);
/** Money in whole paise, so float noise (0.1 + 0.2) never looks like a change. */
const paise = (n: number) => Math.round(n * 100) / 100;

const totalsByCategory = (list: Transaction[], type: TxType) =>
  list
    .filter((t) => t.type === type)
    .reduce((m, t) => m.set(t.category, (m.get(t.category) ?? 0) + t.amount), new Map<string, number>());

/** This period vs the previous one, overall and per category. */
export const comparePeriods = (current: Transaction[], previous: Transaction[], type: TxType = "expense"): Comparison => {
  const now = totalsByCategory(current, type);
  const before = totalsByCategory(previous, type);
  const sumOf = (m: Map<string, number>) => paise([...m.values()].reduce((s, v) => s + v, 0));
  const cur = sumOf(now);
  const prev = sumOf(before);

  const categories = [...new Set([...now.keys(), ...before.keys()])]
    .map((id) => {
      const c = paise(now.get(id) ?? 0);
      const p = paise(before.get(id) ?? 0);
      const diff = paise(c - p);
      return { ...getCategory(id), id, current: c, previous: p, diff, pct: percent(diff, p) };
    })
    // A change that rounds to 0% isn't worth a line.
    .filter((c) => c.diff !== 0 && c.pct !== 0)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

  const diff = paise(cur - prev);
  return { current: cur, previous: prev, diff, pct: percent(diff, prev), categories };
};

const PREVIOUS: Record<PeriodId, string> = {
  week: "last week",
  month: "last month",
  "3m": "the previous 3 months",
  "6m": "the previous 6 months",
  "1y": "the previous year",
};

/** How to name the period we compare with: "last month", or its dates when looking back. */
export const previousLabel = (period: PeriodId, offset: number, previousRangeLabel: string): string =>
  offset === 0 ? PREVIOUS[period] : previousRangeLabel;

const MAX_CATEGORY_LINES = 3;

const describeCategory = (c: CategoryChange, prevLabel: string): string => {
  if (c.previous === 0) return `New: ${c.label} ${formatMoney(c.current)}.`;
  if (c.diff > 0) return `You spent ${c.pct}% more on ${c.label} than ${prevLabel}.`;
  return `${c.label} down ${Math.abs(c.pct ?? 0)}% (−${formatMoney(-c.diff)}).`;
};

/** Plain sentences: the overall change, then the biggest category moves. */
export const describeComparison = (c: Comparison, prevLabel: string): string[] => {
  if (c.current === 0 && c.previous === 0) return [];
  const amounts = `(${formatMoney(c.current)} vs ${formatMoney(c.previous)})`;
  let headline: string;
  if (c.previous === 0) headline = `No spending ${prevLabel} to compare with.`;
  else if (c.diff === 0) headline = `Same spending as ${prevLabel} (${formatMoney(c.current)}).`;
  else if (c.pct === 0) headline = `About the same as ${prevLabel} ${amounts}.`;
  else headline = `You spent ${Math.abs(c.pct ?? 0)}% ${c.diff > 0 ? "more" : "less"} than ${prevLabel} ${amounts}.`;
  return [headline, ...c.categories.slice(0, MAX_CATEGORY_LINES).map((x) => describeCategory(x, prevLabel))];
};
