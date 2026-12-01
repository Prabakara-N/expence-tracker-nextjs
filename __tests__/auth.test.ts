import { beforeEach, describe, expect, it, vi } from "vitest";

const a = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInAnonymously: vi.fn(),
  updateUser: vi.fn(),
  signInWithOtp: vi.fn(),
  verifyOtp: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("@/lib/supabase/client", () => ({ getSupabase: () => ({ auth: a }), isCloudConfigured: () => true }));

import { ensureSession, isValidEmail, sendEmailCode, signOut, verifyEmailCode } from "@/lib/supabase/auth";

beforeEach(() => vi.clearAllMocks());

it("validates emails", () => {
  expect(isValidEmail(" me@x.com ")).toBe(true);
  expect(isValidEmail("me@x")).toBe(false);
});

describe("ensureSession", () => {
  it("reuses an existing session", async () => {
    a.getSession.mockResolvedValue({ data: { session: { id: "s" } } });
    await expect(ensureSession()).resolves.toEqual({ id: "s" });
    expect(a.signInAnonymously).not.toHaveBeenCalled();
  });

  it("creates exactly one guest even when called twice at once", async () => {
    a.getSession.mockResolvedValue({ data: { session: null } });
    a.signInAnonymously.mockResolvedValue({ data: { session: { id: "anon" } }, error: null });
    const [s1, s2] = await Promise.all([ensureSession(), ensureSession()]);
    expect(s2).toBe(s1);
    expect(a.signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it("surfaces errors", async () => {
    a.getSession.mockResolvedValue({ data: { session: null } });
    a.signInAnonymously.mockResolvedValue({
      data: { session: null },
      error: { code: "anonymous_provider_disabled", status: 422, message: "Anonymous sign-ins are disabled" },
    });
    await expect(ensureSession()).rejects.toThrow(/Allow anonymous sign-ins/);
    a.signInAnonymously.mockResolvedValue({ data: { session: null }, error: { message: "Failed to fetch" } });
    await expect(ensureSession()).rejects.toThrow(/Couldn't connect/);
  });
});

describe("email code", () => {
  it("guest links email to the same account", async () => {
    a.updateUser.mockResolvedValue({ error: null });
    await expect(sendEmailCode(" Me@X.com ", true)).resolves.toBe("link");
    expect(a.updateUser).toHaveBeenCalledWith(
      { email: "me@x.com" },
      { emailRedirectTo: "http://localhost:3000/" }
    );
  });

  it("existing account → sign in instead", async () => {
    a.updateUser.mockResolvedValue({ error: { code: "email_exists", message: "exists" } });
    a.signInWithOtp.mockResolvedValue({ error: null });
    await expect(sendEmailCode("me@x.com", true)).resolves.toBe("signin");
    expect(a.signInWithOtp).toHaveBeenCalledWith({
      email: "me@x.com",
      options: { shouldCreateUser: true, emailRedirectTo: "http://localhost:3000/" },
    });
    a.updateUser.mockResolvedValue({ error: new Error("rate limited") });
    await expect(sendEmailCode("me@x.com", true)).rejects.toThrow("rate limited");
  });

  it("verifies with the right OTP type and signs out", async () => {
    a.verifyOtp.mockResolvedValue({ data: { session: {} }, error: null });
    await verifyEmailCode("me@x.com", " 123456 ", "link");
    expect(a.verifyOtp).toHaveBeenLastCalledWith({ email: "me@x.com", token: "123456", type: "email_change" });
    await verifyEmailCode("me@x.com", "123456", "signin");
    expect(a.verifyOtp).toHaveBeenLastCalledWith({ email: "me@x.com", token: "123456", type: "email" });
    a.signOut.mockResolvedValue({ error: null });
    await expect(signOut()).resolves.toBeUndefined();
  });
});
