import { readJSON, removeKey, writeJSON } from "../storage";
import { getSupabase } from "./client";

/**
 * A sign-in that switches accounts must carry this device's guest entries
 * across a full-page redirect (Google) — so the intent is kept on the device.
 *  - "link":   guest → same account gains a Google/email identity (data stays put).
 *  - "signin": guest → a different, existing account (guest entries get imported).
 */
const KEY = "et.pending-auth";
// Email sign-in links stay valid for an hour (Supabase default), so the intent must too.
const MAX_AGE_MS = 60 * 60_000;

export interface PendingAuth {
  from: string | null;
  mode: "link" | "signin";
  at: number;
}

export type PendingResult = { kind: "linked" } | { kind: "import"; from: string } | { kind: "signed-in" } | null;

export const savePending = (from: string | null, mode: PendingAuth["mode"]) =>
  writeJSON(KEY, { from, mode, at: Date.now() } satisfies PendingAuth);

export const loadPending = () => readJSON<PendingAuth | null>(KEY, null);
export const clearPending = () => removeKey(KEY);

/** Decides what a finished sign-in means for the current user, then forgets it. */
export const resolvePending = (userId: string, isAnonymous: boolean): PendingResult => {
  const p = loadPending();
  if (!p) return null;
  if (Date.now() - p.at > MAX_AGE_MS) {
    clearPending();
    return null;
  }
  if (p.from === userId) {
    // Same account: done only once it's no longer a guest (identity linked).
    if (p.mode === "link" && !isAnonymous) {
      clearPending();
      return { kind: "linked" };
    }
    return null; // redirect still in progress
  }
  clearPending();
  return p.from ? { kind: "import", from: p.from } : { kind: "signed-in" };
};

/** Reads (and removes) an OAuth error from the redirect URL, if any. */
export const takeRedirectError = (): { code: string; description: string } | null => {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const get = (k: string) => query.get(k) ?? hash.get(k);
  const code = get("error_code") ?? get("error");
  if (!code) return null;
  const description = (get("error_description") ?? code).replace(/\+/g, " ");
  window.history.replaceState(null, "", window.location.pathname);
  return { code, description };
};

const sb = () => {
  const client = getSupabase();
  if (!client) throw new Error("Cloud sync is not configured");
  return client;
};

/**
 * Where Google sign-in and email links send the user back. NEXT_PUBLIC_SITE_URL pins it
 * (e.g. the production domain); otherwise it's the site the user is on.
 * Either way the URL must be listed in Supabase → Authentication → URL Configuration.
 */
export const redirectTo = (): string => {
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return `${(site || window.location.origin).replace(/\/+$/, "")}/`;
};

export const signInWithGoogle = async (from: string | null) => {
  savePending(from, "signin");
  const { error } = await sb().auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirectTo() } });
  if (error) {
    clearPending();
    throw error;
  }
};

/**
 * Guest → link Google to this same account (keeps the id and data).
 * Falls back to a normal sign-in when linking isn't possible up front.
 * (If the Google account already exists, Supabase redirects back with
 * `identity_already_exists`; see `continueAfterRedirectError`.)
 */
export const continueWithGoogle = async (userId: string | null, isAnonymous: boolean) => {
  if (isAnonymous) {
    savePending(userId, "link");
    const { error } = await sb().auth.linkIdentity({ provider: "google", options: { redirectTo: redirectTo() } });
    if (!error) return;
    console.warn("Google linking unavailable, signing in instead:", error.message);
  }
  await signInWithGoogle(userId);
};

/** Handles a failed Google redirect. Returns a message to show, or null if it recovered. */
export const continueAfterRedirectError = async (err: { code: string; description: string }) => {
  const pending = loadPending();
  if (err.code === "identity_already_exists" && pending?.mode === "link") {
    // This Google account already has its own data: sign in to it and bring the guest entries along.
    await signInWithGoogle(pending.from);
    return null;
  }
  clearPending();
  if (err.code === "access_denied") return "Google sign-in was cancelled.";
  return `Google sign-in failed: ${err.description}`;
};
