import { getCategory } from "./categories";
import { isInRange } from "./date";
import type { Bucket, Category, Transaction, TxType } from "./types";

export interface CategoryTotal extends Category {
  amount: number;
  count: number;
  percent: number;
}

export interface TrendPoint extends Bucket {
  amount: number;
}

const sum = (list: Transaction[]) => list.reduce((s, t) => s + t.amount, 0);

export const filterByRange = (list: Transaction[], range: { start: string; end: string }) =>
  list.filter((t) => isInRange(t.date, range));

export const getTotals = (list: Transaction[]) => {
  const income = sum(list.filter((t) => t.type === "income"));
  const expense = sum(list.filter((t) => t.type === "expense"));
  return { income, expense, balance: income - expense };
};

export const getCategoryBreakdown = (list: Transaction[], type: TxType = "expense"): CategoryTotal[] => {
  const relevant = list.filter((t) => t.type === type);
  const total = sum(relevant);
  const groups = new Map<string, Transaction[]>();
  relevant.forEach((t) => groups.set(t.category, [...(groups.get(t.category) ?? []), t]));
  return [...groups.entries()]
    .map(([id, items]) => {
      const amount = sum(items);
      return {
        ...getCategory(id),
        id,
        amount,
        count: items.length,
        percent: total > 0 ? (amount / total) * 100 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);
};

export const getTrend = (list: Transaction[], buckets: Bucket[], type: TxType = "expense"): TrendPoint[] =>
  buckets.map((b) => ({
    ...b,
    amount: sum(list.filter((t) => t.type === type && isInRange(t.date, b))),
  }));

export const groupByDate = (list: Transaction[]) => {
  const sorted = [...list].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
  );
  return sorted.reduce<{ date: string; items: Transaction[] }[]>((groups, t) => {
    const last = groups[groups.length - 1];
    if (last && last.date === t.date) {
      return [...groups.slice(0, -1), { ...last, items: [...last.items, t] }];
    }
    return [...groups, { date: t.date, items: [t] }];
  }, []);
};
