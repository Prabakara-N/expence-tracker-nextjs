import { expect, it } from "vitest";
import { guessCategory } from "@/lib/categories";
import { filterByRange, getCategoryBreakdown, getTotals, getTrend, groupByDate } from "@/lib/stats";
import type { Transaction } from "@/lib/types";

let n = 0;
const tx = (o: Partial<Transaction>): Transaction => ({
  id: `t${n++}`, title: "x", amount: 0, type: "expense", date: "2026-11-01", category: "other",
  categorySource: "ai", categoryStatus: "done", createdAt: 0, updatedAt: 0, spaceId: null, ...o,
});
const LIST = [
  tx({ amount: 300, category: "food", date: "2026-11-02" }),
  tx({ amount: 100, category: "food", date: "2026-11-09" }),
  tx({ amount: 600, category: "rent", date: "2026-11-09" }),
  tx({ type: "income", amount: 5000, category: "salary", date: "2026-11-01" }),
  tx({ amount: 999, category: "rent", date: "2026-10-31" }),
];
const NOV = { start: "2026-11-01", end: "2026-11-30" };

it("totals and breakdown", () => {
  const nov = filterByRange(LIST, NOV);
  expect(getTotals(nov)).toEqual({ income: 5000, expense: 1000, balance: 4000 });
  expect(getCategoryBreakdown(nov).map((c) => [c.id, c.amount, c.count, c.percent])).toEqual([
    ["rent", 600, 1, 60],
    ["food", 400, 2, 40],
  ]);
  expect(getCategoryBreakdown([])).toEqual([]);
});

it("trend buckets and grouping", () => {
  const buckets = [
    { key: "a", label: "a", start: "2026-11-01", end: "2026-11-07" },
    { key: "b", label: "b", start: "2026-11-08", end: "2026-11-14" },
  ];
  expect(getTrend(LIST, buckets).map((b) => b.amount)).toEqual([300, 700]);
  expect(groupByDate(LIST).map((g) => g.date)).toEqual(["2026-11-09", "2026-11-02", "2026-11-01", "2026-10-31"]);
});

it.each([
  ["Swiggy dinner", "expense", "food"],
  ["Petrol fill", "expense", "fuel"],
  ["Jio recharge", "expense", "bills"],
  ["Random thing", "expense", "other"],
  ["November salary", "income", "salary"],
  ["Mystery money", "income", "other_income"],
] as const)("guessCategory(%s) → %s", (title, type, expected) => {
  expect(guessCategory(title, type)).toBe(expected);
});
