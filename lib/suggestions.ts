import type { Transaction, TxType } from "./types";

/** A title becomes a suggestion once it has been used this many times. */
export const MIN_USES = 2;
export const MAX_SUGGESTIONS = 5;

export interface TitleSuggestion {
  /** Spelling from the most recent entry, with spaces tidied. */
  title: string;
  type: TxType;
  /** Category of the most recent settled entry; "" when none is known yet. */
  category: string;
  count: number;
  lastUsed: number;
}

const tidy = (s: string): string => s.trim().replace(/\s+/g, " ");
const normalize = (s: string): string => tidy(s).toLowerCase();

const byUsage = (a: TitleSuggestion, b: TitleSuggestion): number => b.count - a.count || b.lastUsed - a.lastUsed;

/** Titles the user keeps entering, most used first. Same title as income and expense stays separate. */
export const buildTitleSuggestions = (list: Transaction[], minUses: number = MIN_USES): TitleSuggestion[] => {
  const groups = new Map<string, Transaction[]>();
  for (const tx of list) {
    const key = `${tx.type}:${normalize(tx.title)}`;
    // Local accumulator only; the input list is never changed.
    const entries = groups.get(key);
    if (entries) entries.push(tx);
    else groups.set(key, [tx]);
  }
  return [...groups.values()]
    .filter((entries) => entries.length >= minUses)
    .map((entries): TitleSuggestion => {
      const newest = [...entries].sort((a, b) => b.createdAt - a.createdAt);
      const settled = newest.find((t) => t.categoryStatus === "done");
      return {
        title: tidy(newest[0].title),
        type: newest[0].type,
        category: settled?.category ?? "",
        count: entries.length,
        lastUsed: newest[0].createdAt,
      };
    })
    .sort(byUsage);
};

/**
 * Suggestions for what's typed so far: titles starting with it first, then titles
 * with a word starting with it. Nothing typed → the most used titles.
 */
export const matchSuggestions = (
  suggestions: TitleSuggestion[],
  query: string,
  type: TxType,
  limit: number = MAX_SUGGESTIONS
): TitleSuggestion[] => {
  const q = normalize(query);
  const ofType = suggestions.filter((s) => s.type === type && normalize(s.title) !== q);
  if (!q) return ofType.slice(0, limit);
  const starts = ofType.filter((s) => normalize(s.title).startsWith(q));
  const wordStarts = ofType.filter((s) => !starts.includes(s) && normalize(s.title).includes(` ${q}`));
  return [...starts, ...wordStarts].slice(0, limit);
};
