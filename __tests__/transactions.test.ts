import { describe, expect, it } from "vitest";
import { fromRow, toRow } from "@/lib/supabase/expenses-repo";
import { buildTransaction, clearUserCache, loadUserCache, sanitizeList, saveUserCache, validateInput } from "@/lib/transactions";

describe("validateInput", () => {
  const ok = { title: "Tea", amount: 20, date: "2026-11-30" };
  it("accepts valid input", () => expect(validateInput(ok)).toBeNull());
  it.each([
    { ...ok, title: "  " },
    { ...ok, title: "x".repeat(81) },
    { ...ok, amount: 0 },
    { ...ok, amount: "abc" },
    { ...ok, amount: 1e11 },
    { ...ok, date: "30/11/2026" },
  ])("rejects %j", (input) => expect(validateInput(input)).toEqual(expect.any(String)));
});

it("buildTransaction: auto → keyword + pending; manual → final", () => {
  expect(buildTransaction({ title: " Swiggy ", amount: 249.999, type: "expense", date: "2026-11-30" })).toMatchObject({
    title: "Swiggy", amount: 250, category: "food", categorySource: "keyword", categoryStatus: "pending",
  });
  expect(
    buildTransaction({ title: "x", amount: 1, type: "expense", date: "2026-11-30", category: "rent" })
  ).toMatchObject({ category: "rent", categorySource: "manual", categoryStatus: "done" });
  const edited = buildTransaction({ title: "x", amount: 1, type: "income", date: "2026-11-30" }, { id: "a", createdAt: 5 });
  expect([edited.id, edited.createdAt]).toEqual(["a", 5]);
});

it("per-user cache round-trip and sanitizing", () => {
  const t = buildTransaction({ title: "x", amount: 1, type: "expense", date: "2026-11-30" });
  saveUserCache("u1", [t], [{ seq: 1, kind: "delete", id: "z" }]);
  expect(loadUserCache("u1")).toEqual({ transactions: [t], outbox: [{ seq: 1, kind: "delete", id: "z" }] });
  expect(loadUserCache("u2")).toEqual({ transactions: [], outbox: [] });
  clearUserCache("u1");
  expect(loadUserCache("u1").transactions).toEqual([]);
  expect(sanitizeList([{ id: "1" }, null, t])).toEqual([t]);
});

it("maps to DB rows and back (user_id comes from auth.uid())", () => {
  const t = buildTransaction({ title: "Tea", amount: 12.5, type: "expense", date: "2026-11-30" });
  const row = toRow(t);
  expect(row).not.toHaveProperty("user_id");
  expect(fromRow({ ...row, amount: "12.50" })).toEqual(t);
});

describe("spaces on transactions", () => {
  const base = { title: "Fuel", amount: 500, type: "expense" as const, date: "2026-12-01" };

  it("defaults to Personal", () => {
    expect(buildTransaction(base).spaceId).toBeNull();
    expect(buildTransaction({ ...base, spaceId: "s1" }).spaceId).toBe("s1");
    expect(buildTransaction({ ...base, spaceId: "" }).spaceId).toBeNull();
  });

  it("old cached entries (no spaceId) load as Personal", () => {
    const t = buildTransaction(base);
    const old: Partial<typeof t> = { ...t };
    delete old.spaceId;
    expect(sanitizeList([old])).toEqual([{ ...old, spaceId: null }]);
  });

  it("maps space_id to rows and back", () => {
    const t = buildTransaction({ ...base, spaceId: "s1" });
    expect(toRow(t)).toMatchObject({ space_id: "s1" });
    expect(fromRow(toRow(t))).toEqual(t);
    expect(fromRow({ ...toRow(t), space_id: undefined as never }).spaceId).toBeNull();
  });
});
