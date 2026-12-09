import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSummaryInput, loadCachedSummary, saveCachedSummary, summaryKey } from "@/lib/ai-summary";
import { summarizeRemote } from "@/lib/ai-client";
import type { Transaction } from "@/lib/types";

let n = 0;
const tx = (o: Partial<Transaction>): Transaction => ({
  id: `t${n++}`, title: "x", amount: 100, type: "expense", date: "2026-11-10", category: "other",
  categorySource: "ai", categoryStatus: "done", createdAt: 0, updatedAt: 0, spaceId: null, ...o,
});

// 2026-11-07 is a Saturday, 2026-11-09 a Monday.
const current = [
  tx({ title: "Swiggy", amount: 600, category: "food", date: "2026-11-07" }),
  tx({ title: "Rent", amount: 9000, category: "rent", date: "2026-11-09" }),
  tx({ title: "Tea", amount: 20, category: "food", date: "2026-11-09" }),
  tx({ title: "Salary", amount: 50000, type: "income", category: "salary", date: "2026-11-01" }),
];
const previous = [tx({ title: "Swiggy", amount: 300, category: "food", date: "2026-10-10" })];
const range = { start: "2026-11-01", end: "2026-11-30", label: "Nov 2026" };

describe("buildSummaryInput", () => {
  it("sends totals, category changes, weekday/weekend averages and the biggest entries", () => {
    const input = buildSummaryInput(current, previous, range, "last month", new Date(2026, 10, 30));
    expect(input).toMatchObject({
      period: "Nov 2026",
      comparedWith: "last month",
      spent: 9620,
      previousSpent: 300,
      income: 50000,
    });
    expect(input.categories).toEqual([
      { name: "Rent & Housing", amount: 9000, previous: 0 },
      { name: "Food & Dining", amount: 620, previous: 300 },
    ]);
    // Nov 2026: 9 weekend days, 21 weekdays.
    expect(input.weekendDailyAvg).toBeCloseTo(600 / 9, 5);
    expect(input.weekdayDailyAvg).toBeCloseTo(9020 / 21, 5);
    expect(input.biggest.map((b) => b.title)).toEqual(["Rent", "Swiggy", "Tea"]);
  });

  it("only counts days up to today for the current period", () => {
    const input = buildSummaryInput(current, [], range, "last month", new Date(2026, 10, 9));
    // 1–9 Nov: 3 weekend days (1, 7, 8), 6 weekdays.
    expect(input.weekendDailyAvg).toBeCloseTo(600 / 3, 5);
    expect(input.weekdayDailyAvg).toBeCloseTo(9020 / 6, 5);
  });

  it("ignores entries dated after today when averaging", () => {
    const future = [...current, tx({ amount: 5000, date: "2026-11-28" })];
    const input = buildSummaryInput(future, [], range, "last month", new Date(2026, 10, 9));
    expect(input.weekendDailyAvg).toBeCloseTo(600 / 3, 5);
    expect(input.weekdayDailyAvg).toBeCloseTo(9020 / 6, 5);
  });
});

it("caches summaries per user by input, and forgets them when the data changes", () => {
  const input = buildSummaryInput(current, previous, range, "last month", new Date(2026, 10, 30));
  const key = summaryKey(input);
  expect(loadCachedSummary("u1", key)).toBeNull();
  saveCachedSummary("u1", key, ["Line 1", "Line 2"]);
  expect(loadCachedSummary("u1", key)).toEqual(["Line 1", "Line 2"]);
  expect(loadCachedSummary("u2", key)).toBeNull();
  const changed = summaryKey({ ...input, spent: input.spent + 1 });
  expect(changed).not.toBe(key);
  expect(loadCachedSummary("u1", changed)).toBeNull();
});

describe("summarizeRemote", () => {
  const input = buildSummaryInput(current, previous, range, "last month", new Date(2026, 10, 30));
  const respond = (b: unknown, status = 200) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(b), { status })));
  beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
  afterEach(() => vi.unstubAllGlobals());

  it("posts the input with the token and returns the lines", async () => {
    respond({ lines: ["A", "B"] });
    await expect(summarizeRemote(input, "tok")).resolves.toEqual(["A", "B"]);
    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/summary");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body as string)).toEqual(input);
  });

  it("explains failures in plain words", async () => {
    await expect(summarizeRemote(input, null)).rejects.toThrow(/sign/i);
    respond({ error: "limit" }, 429);
    await expect(summarizeRemote(input, "tok")).rejects.toThrow(/limit/i);
    respond({ lines: [] });
    await expect(summarizeRemote(input, "tok")).rejects.toThrow(/couldn't/i);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    await expect(summarizeRemote(input, "tok")).rejects.toThrow(/couldn't/i);
  });
});
