import { describe, expect, it } from "vitest";
import { EMPTY_FILTERS, filterTransactions, isFiltering } from "@/lib/search";
import type { Transaction } from "@/lib/types";

let n = 0;
const tx = (o: Partial<Transaction>): Transaction => ({
  id: `t${n++}`, title: "x", amount: 100, type: "expense", date: "2026-11-10", category: "other",
  categorySource: "ai", categoryStatus: "done", createdAt: 0, updatedAt: 0, spaceId: null, ...o,
});

const list = [
  tx({ id: "a", title: "Swiggy dinner", amount: 450, category: "food", date: "2026-11-02" }),
  tx({ id: "b", title: "SWIGGY lunch", amount: 220, category: "food", date: "2026-10-15" }),
  tx({ id: "c", title: "Uber", amount: 180, category: "transport", date: "2026-11-20" }),
  tx({ id: "d", title: "Salary", amount: 50000, type: "income", category: "salary", date: "2026-11-01" }),
];
const ids = (l: Transaction[]) => l.map((t) => t.id);

describe("filterTransactions", () => {
  it("returns everything with no filters", () => {
    expect(isFiltering(EMPTY_FILTERS)).toBe(false);
    expect(ids(filterTransactions(list, EMPTY_FILTERS))).toEqual(["a", "b", "c", "d"]);
  });

  it("matches title or category name, ignoring case and extra spaces", () => {
    expect(ids(filterTransactions(list, { ...EMPTY_FILTERS, query: "  swiggy " }))).toEqual(["a", "b"]);
    expect(ids(filterTransactions(list, { ...EMPTY_FILTERS, query: "transport" }))).toEqual(["c"]);
    expect(ids(filterTransactions(list, { ...EMPTY_FILTERS, query: "food dinner" }))).toEqual(["a"]);
  });

  it("filters by type, amount range and date range", () => {
    expect(ids(filterTransactions(list, { ...EMPTY_FILTERS, type: "income" }))).toEqual(["d"]);
    expect(ids(filterTransactions(list, { ...EMPTY_FILTERS, min: "200", max: "500" }))).toEqual(["a", "b"]);
    expect(ids(filterTransactions(list, { ...EMPTY_FILTERS, from: "2026-11-01", to: "2026-11-10" }))).toEqual(["a", "d"]);
    expect(ids(filterTransactions(list, { ...EMPTY_FILTERS, min: "abc" }))).toEqual(["a", "b", "c", "d"]);
  });

  it("knows when any filter is set", () => {
    expect(isFiltering({ ...EMPTY_FILTERS, query: " " })).toBe(false);
    expect(isFiltering({ ...EMPTY_FILTERS, query: "x" })).toBe(true);
    expect(isFiltering({ ...EMPTY_FILTERS, type: "expense" })).toBe(true);
    expect(isFiltering({ ...EMPTY_FILTERS, to: "2026-01-01" })).toBe(true);
  });
});

it("a blank amount box is not a filter", () => {
  expect(isFiltering({ ...EMPTY_FILTERS, min: " ", max: "" })).toBe(false);
  expect(isFiltering({ ...EMPTY_FILTERS, max: "0" })).toBe(true);
});
