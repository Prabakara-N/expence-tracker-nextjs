import { beforeEach, describe, expect, it, vi } from "vitest";

const a = vi.hoisted(() => ({ linkIdentity: vi.fn(), signInWithOAuth: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ getSupabase: () => ({ auth: a }) }));

import {
  continueAfterRedirectError,
  continueWithGoogle,
  loadPending,
  resolvePending,
  savePending,
  takeRedirectError,
} from "@/lib/supabase/oauth";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  window.history.replaceState(null, "", "/");
});

describe("resolvePending", () => {
  it("guest linked an identity → same id, no longer anonymous", () => {
    savePending("guest", "link");
    expect(resolvePending("guest", true)).toBeNull(); // still redirecting
    expect(resolvePending("guest", false)).toEqual({ kind: "linked" });
    expect(loadPending()).toBeNull();
  });

  it("signed into a different existing account → import guest entries", () => {
    savePending("guest", "signin");
    expect(resolvePending("guest", true)).toBeNull();
    expect(resolvePending("member", false)).toEqual({ kind: "import", from: "guest" });
    expect(resolvePending("member", false)).toBeNull();
  });

  it("survives the wait for an email link (up to an hour)", () => {
    localStorage.setItem("et.pending-auth", JSON.stringify({ from: "g", mode: "signin", at: Date.now() - 50 * 60_000 }));
    expect(resolvePending("member", false)).toEqual({ kind: "import", from: "g" });
  });

  it("ignores stale intents", () => {
    localStorage.setItem("et.pending-auth", JSON.stringify({ from: "g", mode: "signin", at: Date.now() - 61 * 60_000 }));
    expect(resolvePending("member", false)).toBeNull();
  });
});

describe("Google", () => {
  it("guest links Google to the same account", async () => {
    a.linkIdentity.mockResolvedValue({ error: null });
    await continueWithGoogle("guest", true);
    expect(a.linkIdentity).toHaveBeenCalledWith({ provider: "google", options: { redirectTo: "http://localhost:3000/" } });
    expect(loadPending()).toMatchObject({ from: "guest", mode: "link" });
    expect(a.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("returns to NEXT_PUBLIC_SITE_URL when set", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://expenses.example.com/");
    a.linkIdentity.mockResolvedValue({ error: null });
    await continueWithGoogle("guest", true);
    expect(a.linkIdentity).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "https://expenses.example.com/" },
    });
    vi.unstubAllEnvs();
  });

  it("falls back to sign-in when linking is unavailable", async () => {
    a.linkIdentity.mockResolvedValue({ error: { message: "Manual linking is disabled" } });
    a.signInWithOAuth.mockResolvedValue({ error: null });
    await continueWithGoogle("guest", true);
    expect(a.signInWithOAuth).toHaveBeenCalled();
    expect(loadPending()).toMatchObject({ from: "guest", mode: "signin" });
  });

  it("existing Google account → redirect error → sign in to it and carry data", async () => {
    savePending("guest", "link");
    window.history.replaceState(null, "", "/?error=server_error&error_code=identity_already_exists&error_description=Identity+is+already+linked");
    const err = takeRedirectError();
    expect(err).toEqual({ code: "identity_already_exists", description: "Identity is already linked" });
    expect(window.location.search).toBe("");
    a.signInWithOAuth.mockResolvedValue({ error: null });
    await expect(continueAfterRedirectError(err!)).resolves.toBeNull();
    expect(loadPending()).toMatchObject({ from: "guest", mode: "signin" });
  });

  it("reports cancellation and other errors", async () => {
    savePending("guest", "link");
    window.history.replaceState(null, "", "/#error=access_denied&error_description=denied");
    await expect(continueAfterRedirectError(takeRedirectError()!)).resolves.toMatch(/cancelled/);
    expect(loadPending()).toBeNull();
    expect(takeRedirectError()).toBeNull();
    a.signInWithOAuth.mockResolvedValue({ error: new Error("provider is not enabled") });
    await expect(continueWithGoogle(null, false)).rejects.toThrow("not enabled");
    expect(loadPending()).toBeNull();
  });
});
