import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { categorizeRemote } from "@/lib/ai-client";

const tx = { title: "Dinner", amount: 500, type: "expense" as const };
const respond = (b: unknown, status = 200) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(b), { status })));

beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.unstubAllGlobals());

it("posts to /api/categorize with token + categories", async () => {
  respond({ category: "food" });
  await expect(categorizeRemote(tx, "tok")).resolves.toBe("food");
  const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
  expect(url).toBe("/api/categorize");
  expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  expect(JSON.parse(init.body as string).categories).toContainEqual({ id: "food", label: "Food & Dining" });
});

it("returns null on invalid answers, errors, limits, or no token", async () => {
  respond({ category: "salary" });
  await expect(categorizeRemote(tx, "tok")).resolves.toBeNull();
  respond({ error: "limit" }, 429);
  await expect(categorizeRemote(tx, "tok")).resolves.toBeNull();
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
  await expect(categorizeRemote(tx, "tok")).resolves.toBeNull();
  await expect(categorizeRemote(tx, null)).resolves.toBeNull();
});
