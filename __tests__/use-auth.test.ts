import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

type Cb = (event: string, session: unknown) => void;
const state = vi.hoisted(() => ({ cloud: true, cb: null as null | Cb, session: null as unknown }));
const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn((cb: Cb) => {
    state.cb = cb;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  }),
  getSession: vi.fn(async () => ({ data: { session: state.session } })),
}));
const ensureSession = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/client", () => ({
  getSupabase: () => (state.cloud ? { auth } : null),
  isCloudConfigured: () => state.cloud,
}));
vi.mock("@/lib/supabase/auth", () => ({ ensureSession }));

import { useAuth } from "@/hooks/use-auth";

const guest = { access_token: "g", user: { id: "guest-1", is_anonymous: true, email: "" } };
const member = { access_token: "m", user: { id: "user-2", is_anonymous: false, email: "me@x.com" } };

beforeEach(() => {
  vi.clearAllMocks();
  state.cloud = true;
  state.session = null;
});

it("device-only mode uses a local user", () => {
  state.cloud = false;
  const { result } = renderHook(() => useAuth());
  expect(result.current).toMatchObject({ status: "local", userId: "local", cloud: false });
});

it("starts a guest session, then follows sign-in and sign-out", async () => {
  ensureSession.mockResolvedValue(guest);
  state.session = guest;
  const { result } = renderHook(() => useAuth());
  expect(result.current.userId).toBeNull();
  await waitFor(() => expect(result.current.status).toBe("ready"));
  expect(result.current).toMatchObject({ userId: "guest-1", isAnonymous: true });
  await expect(result.current.getToken()).resolves.toBe("g");

  act(() => state.cb!("SIGNED_IN", member));
  expect(result.current).toMatchObject({ userId: "user-2", isAnonymous: false, email: "me@x.com", avatarUrl: "" });

  const google = {
    access_token: "o",
    user: { ...member.user, user_metadata: { avatar_url: "https://lh3.googleusercontent.com/a/pic" } },
  };
  act(() => state.cb!("SIGNED_IN", google));
  expect(result.current.avatarUrl).toBe("https://lh3.googleusercontent.com/a/pic");

  const unsafe = { access_token: "x", user: { ...member.user, user_metadata: { picture: "javascript:alert(1)" } } };
  act(() => state.cb!("SIGNED_IN", unsafe));
  expect(result.current.avatarUrl).toBe("");

  ensureSession.mockResolvedValue(guest);
  act(() => state.cb!("SIGNED_OUT", null));
  await waitFor(() => expect(result.current.userId).toBe("guest-1"));
});

it("reports connection errors and can retry", async () => {
  ensureSession.mockRejectedValueOnce(new Error("Failed to fetch"));
  const { result } = renderHook(() => useAuth());
  await waitFor(() => expect(result.current.status).toBe("error"));
  expect(result.current.error).toBe("Failed to fetch");
  ensureSession.mockResolvedValue(guest);
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.status).toBe("ready"));
});
