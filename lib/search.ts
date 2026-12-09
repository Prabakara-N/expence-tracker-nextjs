import { getCategory } from "./categories";
import type { Transaction, TxType } from "./types";

export interface Filters {
  /** Words to find in the title or category name. */
  query: string;
  type: "all" | TxType;
  /** Amount range as typed; "" = no limit. */
  min: string;
  max: string;
  /** Date range "YYYY-MM-DD"; "" = no limit. */
  from: string;
  to: string;
}

export const EMPTY_FILTERS: Filters = { query: "", type: "all", min: "", max: "", from: "", to: "" };

const toNumber = (s: string): number | null => {
  const n = Number(s);
  return s.trim() !== "" && Number.isFinite(n) ? n : null;
};

export const isFiltering = (f: Filters): boolean =>
  Boolean(
    f.query.trim() || f.type !== "all" || toNumber(f.min) !== null || toNumber(f.max) !== null || f.from || f.to
  );

/** Every word must appear in the title or the category name (case-insensitive). */
export const filterTransactions = (list: Transaction[], f: Filters): Transaction[] => {
  const words = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  const min = toNumber(f.min);
  const max = toNumber(f.max);
  return list.filter((t) => {
    if (f.type !== "all" && t.type !== f.type) return false;
    if (min !== null && t.amount < min) return false;
    if (max !== null && t.amount > max) return false;
    if (f.from && t.date < f.from) return false;
    if (f.to && t.date > f.to) return false;
    if (!words.length) return true;
    const text = `${t.title} ${getCategory(t.category).label}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
};
