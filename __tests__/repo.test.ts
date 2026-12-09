import { beforeEach, expect, it, vi } from "vitest";

const q = vi.hoisted(() => {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {};
  const chain = () => builder;
  for (const m of ["select", "order", "range", "upsert", "delete", "in"]) builder[m] = vi.fn(chain);
  builder.abortSignal = vi.fn();
  return builder;
});
vi.mock("@/lib/supabase/client", () => ({ getSupabase: () => ({ from: () => q }) }));

import { deleteMany, fetchAll, toRow, upsertMany } from "@/lib/supabase/expenses-repo";
import { formatCompact, formatMoney } from "@/lib/format";
import type { Transaction } from "@/lib/types";

const tx = (i: number): Transaction => ({
  id: `id${i}`, title: "t", amount: 1, type: "expense", date: "2026-11-01", category: "other",
  categorySource: "keyword", categoryStatus: "done", createdAt: 0, updatedAt: 0, spaceId: null,
});
const row = (i: number) => toRow(tx(i));

beforeEach(() => vi.clearAllMocks());

it("pages through all rows", async () => {
  q.abortSignal
    .mockResolvedValueOnce({ data: Array.from({ length: 1000 }, (_, i) => row(i)), error: null })
    .mockResolvedValueOnce({ data: [row(1000)], error: null });
  const all = await fetchAll();
  expect(all).toHaveLength(1001);
  expect(q.range).toHaveBeenNthCalledWith(2, 1000, 1999);
});

it("writes, skips empty batches, and surfaces errors", async () => {
  await upsertMany([]);
  await deleteMany([]);
  expect(q.upsert).not.toHaveBeenCalled();
  q.abortSignal.mockResolvedValueOnce({ error: null });
  await deleteMany(["a"]);
  expect(q.in).toHaveBeenCalledWith("id", ["a"]);
  q.abortSignal.mockResolvedValueOnce({ error: { message: "RLS violation" } });
  await expect(upsertMany([tx(1)])).rejects.toThrow("RLS violation");
});

it("formats Indian rupees", () => {
  expect(formatMoney(123456.5)).toBe("₹1,23,456.5");
  expect(formatMoney(Number.NaN)).toBe("₹0");
  expect(formatCompact(250000)).toBe("₹2.5L");
});
