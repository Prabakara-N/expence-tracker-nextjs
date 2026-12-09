import { describe, expect, it } from "vitest";
import { comparePeriods, describeComparison, previousLabel } from "@/lib/insights";
import type { Transaction } from "@/lib/types";

let n = 0;
const tx = (o: Partial<Transaction>): Transaction => ({
  id: `t${n++}`, title: "x", amount: 0, type: "expense", date: "2026-11-01", category: "other",
  categorySource: "ai", categoryStatus: "done", createdAt: 0, updatedAt: 0, spaceId: null, ...o,
});

const prev = [
  tx({ amount: 1000, category: "food" }),
  tx({ amount: 5000, category: "rent" }),
  tx({ amount: 400, category: "transport" }),
  tx({ type: "income", amount: 9999, category: "salary" }),
];
const curr = [
  tx({ amount: 1180, category: "food" }),
  tx({ amount: 5000, category: "rent" }),
  tx({ amount: 2400, category: "shopping" }),
];

describe("comparePeriods", () => {
  it("compares totals and ranks category changes by size", () => {
    const c = comparePeriods(curr, prev);
    expect([c.current, c.previous, c.diff, c.pct]).toEqual([8580, 6400, 2180, 34]);
    expect(c.categories.map((x) => [x.id, x.current, x.previous, x.diff, x.pct])).toEqual([
      ["shopping", 2400, 0, 2400, null],
      ["transport", 0, 400, -400, -100],
      ["food", 1180, 1000, 180, 18],
    ]);
  });

  it("has no percentage when there is nothing to compare with", () => {
    expect(comparePeriods(curr, []).pct).toBeNull();
    expect(comparePeriods([], [])).toMatchObject({ current: 0, previous: 0, pct: null, categories: [] });
  });
});

describe("describeComparison", () => {
  it("writes short, plain sentences", () => {
    const lines = describeComparison(comparePeriods(curr, prev), "last month");
    expect(lines[0]).toBe("You spent 34% more than last month (₹8,580 vs ₹6,400).");
    expect(lines).toContain("New: Shopping ₹2,400.");
    expect(lines).toContain("Transport down 100% (−₹400).");
    expect(lines).toHaveLength(4);
  });

  it("handles less, same, and nothing to compare", () => {
    expect(describeComparison(comparePeriods(prev, curr), "last week")[0]).toBe(
      "You spent 25% less than last week (₹6,400 vs ₹8,580)."
    );
    expect(describeComparison(comparePeriods(prev, prev), "last week")).toEqual(["Same spending as last week (₹6,400)."]);
    expect(describeComparison(comparePeriods(curr, []), "last month")[0]).toBe("No spending last month to compare with.");
    expect(describeComparison(comparePeriods([], []), "last month")).toEqual([]);
  });

  it("says 'more on Food' for a growing category", () => {
    const lines = describeComparison(comparePeriods([tx({ amount: 118, category: "food" })], [tx({ amount: 100, category: "food" })]), "last month");
    expect(lines).toContain("You spent 18% more on Food & Dining than last month.");
  });
});

it("previousLabel names the period being compared with", () => {
  expect(previousLabel("month", 0, "Nov 2026")).toBe("last month");
  expect(previousLabel("week", 0, "x")).toBe("last week");
  expect(previousLabel("3m", 0, "x")).toBe("the previous 3 months");
  expect(previousLabel("6m", 0, "x")).toBe("the previous 6 months");
  expect(previousLabel("1y", 0, "x")).toBe("the previous year");
  expect(previousLabel("month", -2, "Sep 2026")).toBe("Sep 2026");
});

it("treats tiny changes (rounding to 0%) and float noise as 'about the same'", () => {
  const c = comparePeriods([tx({ amount: 10000, category: "food" })], [tx({ amount: 10020, category: "food" })]);
  expect(c.categories).toEqual([]);
  expect(describeComparison(c, "last month")).toEqual(["About the same as last month (₹10,000 vs ₹10,020)."]);
  const f = comparePeriods([tx({ amount: 0.1 }), tx({ amount: 0.2 })], [tx({ amount: 0.3 })]);
  expect(f.diff).toBe(0);
  expect(describeComparison(f, "last week")[0]).toBe("Same spending as last week (₹0.3).");
});
