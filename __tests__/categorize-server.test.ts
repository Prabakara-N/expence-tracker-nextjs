import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleCategorize, type ServerConfig } from "@/lib/server/categorize";

const cfg: ServerConfig = {
  supabaseUrl: "https://sb.test", supabaseKey: "anon", openaiKey: "o", geminiKey: "g",
  openaiModel: "m1", geminiModel: "m2", dailyLimit: 2,
};
const cats = [{ id: "food", label: "Food" }, { id: "transport", label: "Transport" }];
const body = { title: "Uber", amount: 120, type: "expense", categories: cats };

let usage = 0;
let openaiFails = false;
const reply = (status: number, b: unknown) => new Response(JSON.stringify(b), { status });

beforeEach(() => {
  usage = 0;
  openaiFails = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
    const auth = (init.headers as Record<string, string>)?.Authorization;
    if (url.endsWith("/auth/v1/user")) return auth === "Bearer good" ? reply(200, { id: "u" }) : reply(401, {});
    if (url.endsWith("/rpc/bump_ai_usage")) return reply(200, ++usage);
    if (url.includes("openai")) return openaiFails ? reply(500, {}) : reply(200, { choices: [{ message: { content: '{"category":"food"}' } }] });
    if (url.includes("generativelanguage")) return reply(200, { candidates: [{ content: { parts: [{ text: '{"category":"transport"}' }] } }] });
    throw new Error(`unexpected ${url}`);
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe("handleCategorize", () => {
  it("rejects missing/invalid auth and bad input", async () => {
    expect((await handleCategorize("", body, cfg)).status).toBe(401);
    expect((await handleCategorize("bad", body, cfg)).status).toBe(401);
    expect((await handleCategorize("good", { ...body, title: "" }, cfg)).status).toBe(400);
    expect((await handleCategorize("good", { ...body, categories: [{ id: "DROP TABLE", label: "x" }, cats[0]] }, cfg)).status).toBe(400);
  });

  it("OpenAI first, Gemini fallback, then daily limit", async () => {
    expect(await handleCategorize("good", body, cfg)).toEqual({ status: 200, body: { category: "food", provider: "openai" } });
    openaiFails = true;
    expect((await handleCategorize("good", body, cfg)).body).toEqual({ category: "transport", provider: "gemini" });
    expect((await handleCategorize("good", body, cfg)).status).toBe(429);
  });

  it("is unavailable without AI keys", async () => {
    expect((await handleCategorize("good", body, { ...cfg, openaiKey: "", geminiKey: "" })).status).toBe(503);
  });
});
