import { describe, expect, it } from "vitest";
import {
  applySpaceOutbox,
  buildSpace,
  clearSpacesCache,
  combineSync,
  enqueueSpaceOp,
  filterBySpace,
  loadActiveSpace,
  loadSpacesCache,
  sanitizeSpaces,
  saveActiveSpace,
  saveSpacesCache,
  validateSpaceInput,
} from "@/lib/spaces";
import type { Space, SpaceOutboxOp, Transaction } from "@/lib/types";

const trip = { name: " Goa Trip ", kind: "trip" as const, budget: "40000" };

describe("validateSpaceInput", () => {
  it("accepts a valid trip and a plain family space", () => {
    expect(validateSpaceInput(trip)).toBeNull();
    expect(validateSpaceInput({ name: "Family", kind: "family" })).toBeNull();
  });
  it.each([
    { ...trip, name: "  " },
    { ...trip, name: "x".repeat(21) },
    { ...trip, budget: "-5" },
    { ...trip, budget: "abc" },
    { ...trip, budget: 1e11 },
  ])("rejects %j", (input) => expect(validateSpaceInput(input)).toEqual(expect.any(String)));
  it("ignores budget problems for non-trip spaces (they are dropped)", () => {
    expect(validateSpaceInput({ ...trip, kind: "friends", budget: "abc" })).toBeNull();
  });
});

describe("buildSpace", () => {
  it("trims, rounds the budget and defaults the emoji", () => {
    const s = buildSpace({ ...trip, budget: "40000.555" });
    expect(s).toMatchObject({ name: "Goa Trip", kind: "trip", emoji: "✈️", budget: 40000.56 });
  });
  it("keeps ids on edit and drops trip-only fields for other kinds", () => {
    const s = buildSpace(trip);
    const edited = buildSpace({ ...trip, emoji: "🏖️", budget: "" }, s);
    expect([edited.id, edited.createdAt, edited.emoji, edited.budget]).toEqual([s.id, s.createdAt, "🏖️", null]);
    expect(buildSpace({ ...trip, kind: "family" })).toMatchObject({ budget: null, emoji: "👨‍👩‍👧" });
  });
});

it("sanitizes cached spaces", () => {
  const s = buildSpace(trip);
  expect(sanitizeSpaces([s, null, { id: "x" }, { ...s, id: "y", kind: "weird" }])).toEqual([s]);
  expect(sanitizeSpaces("nope")).toEqual([]);
  expect(sanitizeSpaces([{ ...s, budget: "x" }])).toEqual([{ ...s, budget: null }]);
});

it("per-user spaces cache and active space round-trip", () => {
  const s = buildSpace(trip);
  const outbox: SpaceOutboxOp[] = [{ seq: 1, kind: "delete", id: "z" }];
  saveSpacesCache("u1", [s], outbox);
  expect(loadSpacesCache("u1")).toEqual({ spaces: [s], outbox });
  expect(loadSpacesCache("u2")).toEqual({ spaces: [], outbox: [] });
  clearSpacesCache("u1");
  expect(loadSpacesCache("u1").spaces).toEqual([]);
  expect(loadActiveSpace("u1")).toBeNull();
  saveActiveSpace("u1", s.id);
  expect(loadActiveSpace("u1")).toBe(s.id);
  saveActiveSpace("u1", null);
  expect(loadActiveSpace("u1")).toBeNull();
});

it("space outbox keeps the latest op per id and overlays server rows", () => {
  const a = { id: "a", name: "A" } as Space;
  let box: SpaceOutboxOp[] = [];
  box = enqueueSpaceOp(box, { kind: "upsert", space: a }, 1);
  box = enqueueSpaceOp(box, { kind: "delete", id: "a" }, 2);
  expect(box).toEqual([{ seq: 2, kind: "delete", id: "a" }]);
  const b = { id: "b", name: "B" } as Space;
  expect(applySpaceOutbox([a], [{ seq: 3, kind: "upsert", space: b }, { seq: 2, kind: "delete", id: "a" }])).toEqual([b]);
});

it("filterBySpace: null = Personal (also old entries without a spaceId)", () => {
  const list = [
    { id: "1", spaceId: null },
    { id: "2", spaceId: "s" },
    { id: "3" },
  ] as Transaction[];
  expect(filterBySpace(list, null).map((t) => t.id)).toEqual(["1", "3"]);
  expect(filterBySpace(list, "s").map((t) => t.id)).toEqual(["2"]);
});

it("combineSync shows the most important status", () => {
  expect(combineSync("saved", "error")).toBe("error");
  expect(combineSync("offline", "saving")).toBe("offline");
  expect(combineSync("saved", "loading")).toBe("loading");
  expect(combineSync("saving", "saved")).toBe("saving");
  expect(combineSync("local", "local")).toBe("local");
});

it("getSpaceBreakdown totals spending per space, biggest first, Personal included", async () => {
  const { getSpaceBreakdown } = await import("@/lib/spaces");
  const goa = buildSpace({ name: "Goa", kind: "trip" });
  const fam = buildSpace({ name: "Family", kind: "family" });
  const t = (amount: number, spaceId: string | null, type: Transaction["type"] = "expense") =>
    ({ id: String(Math.random()), amount, type, spaceId }) as Transaction;
  const rows = getSpaceBreakdown(
    [t(100, null), t(300, goa.id), t(50, goa.id), t(1000, goa.id, "income"), t(50, "deleted-space")],
    [goa, fam]
  );
  expect(rows.map((r) => [r.id, r.name, r.spent, r.count])).toEqual([
    [goa.id, "Goa", 350, 2],
    [null, "Personal", 150, 2],
  ]);
  expect(rows[0].percent).toBe(70);
});

it("filterBySpace with known ids: entries of a deleted space show in Personal", () => {
  const list = [{ id: "1", spaceId: null }, { id: "2", spaceId: "gone" }, { id: "3", spaceId: "s" }] as Transaction[];
  const known = new Set(["s"]);
  expect(filterBySpace(list, null, known).map((t) => t.id)).toEqual(["1", "2"]);
  expect(filterBySpace(list, "s", known).map((t) => t.id)).toEqual(["3"]);
});
