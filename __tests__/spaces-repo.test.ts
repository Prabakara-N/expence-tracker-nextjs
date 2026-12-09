import { beforeEach, expect, it, vi } from "vitest";

const q = vi.hoisted(() => {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {};
  const chain = () => builder;
  for (const m of ["select", "order", "upsert", "delete", "in"]) builder[m] = vi.fn(chain);
  builder.abortSignal = vi.fn();
  return builder;
});
vi.mock("@/lib/supabase/client", () => ({ getSupabase: () => ({ from: () => q }) }));

import { deleteMany, fetchAll, fromRow, toRow, upsertMany } from "@/lib/supabase/spaces-repo";
import { buildSpace } from "@/lib/spaces";

const space = buildSpace({ name: "Goa", kind: "trip", budget: 500 });

beforeEach(() => vi.clearAllMocks());

it("maps to DB rows and back (user_id comes from auth.uid())", () => {
  const row = toRow(space);
  expect(row).not.toHaveProperty("user_id");
  expect(row).toMatchObject({ name: "Goa", kind: "trip", budget: 500 });
  expect(fromRow({ ...row, budget: "500.00" })).toEqual(space);
  expect(fromRow({ ...row, budget: null }).budget).toBeNull();
});

it("fetches, upserts and deletes; throws on errors", async () => {
  q.abortSignal.mockResolvedValueOnce({ data: [toRow(space)], error: null });
  expect(await fetchAll()).toEqual([space]);

  q.abortSignal.mockResolvedValueOnce({ error: null });
  await upsertMany([space]);
  expect(q.upsert).toHaveBeenCalledWith([toRow(space)]);

  q.abortSignal.mockResolvedValueOnce({ error: { message: "nope" } });
  await expect(deleteMany(["a"])).rejects.toThrow("nope");

  await upsertMany([]);
  await deleteMany([]);
  expect(q.upsert).toHaveBeenCalledTimes(1);
});
