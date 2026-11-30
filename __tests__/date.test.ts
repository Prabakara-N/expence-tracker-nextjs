import { describe, expect, it } from "vitest";
import { formatDayHeading, getPeriodRange, isInRange } from "@/lib/date";
import type { PeriodId } from "@/lib/types";

const NOW = new Date(2026, 10, 30); // Mon 30 Nov 2026

describe("getPeriodRange", () => {
  it("week starts Monday with 7 daily buckets", () => {
    const r = getPeriodRange("week", 0, NOW);
    expect([r.start, r.end]).toEqual(["2026-11-30", "2026-12-06"]);
    expect(r.buckets).toHaveLength(7);
    expect(r.buckets[0].label).toBe("Mo");
    expect(getPeriodRange("week", -1, NOW).start).toBe("2026-11-23");
  });

  it("month uses calendar month with weekly buckets", () => {
    const r = getPeriodRange("month", 0, NOW);
    expect([r.start, r.end, r.label]).toEqual(["2026-11-01", "2026-11-30", "Nov 2026"]);
    expect(r.buckets.map((b) => b.label)).toEqual(["1-7", "8-14", "15-21", "22-28", "29-30"]);
    expect(getPeriodRange("month", -11, NOW).start).toBe("2025-12-01");
  });

  it.each([
    ["3m", "2026-09-01", 3],
    ["6m", "2026-06-01", 6],
    ["1y", "2025-12-01", 12],
  ] as [PeriodId, string, number][])("%s ends this month with monthly buckets", (id, start, n) => {
    const r = getPeriodRange(id, 0, NOW);
    expect([r.start, r.end]).toEqual([start, "2026-11-30"]);
    expect(r.buckets).toHaveLength(n);
  });

  it("steps back whole periods and rejects unknown ones", () => {
    expect(getPeriodRange("3m", -1, NOW)).toMatchObject({ start: "2026-06-01", end: "2026-08-31" });
    expect(() => getPeriodRange("decade" as PeriodId, 0, NOW)).toThrow();
  });
});

it("helpers", () => {
  expect(isInRange("2026-11-30", { start: "2026-11-01", end: "2026-11-30" })).toBe(true);
  expect(isInRange("2026-12-01", { start: "2026-11-01", end: "2026-11-30" })).toBe(false);
  expect(formatDayHeading("2026-11-30", NOW)).toBe("Today");
  expect(formatDayHeading("2026-11-29", NOW)).toBe("Yesterday");
  expect(formatDayHeading("2026-11-20", NOW)).toBe("Fri, 20 Nov");
  expect(formatDayHeading("2025-11-20", NOW)).toBe("Thu, 20 Nov 2025");
});
