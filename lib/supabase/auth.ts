import type { Session } from "@supabase/supabase-js";
import { getSupabase } from "./client";
import { redirectTo } from "./oauth";

export type CodeMode = "link" | "signin";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isValidEmail = (email: string) => EMAIL.test(email.trim());

const sb = () => {
  const client = getSupabase();
  if (!client) throw new Error("Cloud sync is not configured");
  return client;
};

/** Turns Supabase auth errors into something the user (or developer) can act on. */
export const describeAuthError = (error: { code?: string; status?: number; message?: string } | null) => {
  if (error?.code === "anonymous_provider_disabled" || /anonymous sign-ins are disabled/i.test(error?.message ?? "")) {
    return "Guest accounts are turned off. In Supabase: Authentication → Sign In / Providers → enable “Allow anonymous sign-ins”.";
  }
  if (error?.status === 429 || error?.code === "over_request_rate_limit") {
    return "Too many sign-in attempts from this network. Please wait a minute and try again.";
  }
  if (error?.message && !/fetch/i.test(error.message)) return error.message;
  return "Couldn't connect. Check your internet and try again.";
};

let booting: Promise<Session> | null = null;

/** Current session, creating an anonymous (guest) user on first open. */
export const ensureSession = (): Promise<Session> => {
  booting ??= (async () => {
    const { data } = await sb().auth.getSession();
    if (data.session) return data.session;
    const { data: anon, error } = await sb().auth.signInAnonymously();
    if (error || !anon.session) throw new Error(describeAuthError(error));
    return anon.session;
  })().finally(() => {
    booting = null;
  });
  return booting;
};

const alreadyRegistered = (error: { code?: string; message?: string } | null) =>
  error?.code === "email_exists" || /already (been )?registered/i.test(error?.message ?? "");

/**
 * Sends a 6-digit code.
 *  - Guest → links the email to this account (same id, data kept): "link".
 *  - Email already has an account → sign in to it instead: "signin".
 */
export const sendEmailCode = async (email: string, isAnonymous: boolean): Promise<CodeMode> => {
  const clean = email.trim().toLowerCase();
  if (isAnonymous) {
    const { error } = await sb().auth.updateUser({ email: clean }, { emailRedirectTo: redirectTo() });
    if (!error) return "link";
    if (!alreadyRegistered(error)) throw error;
  }
  const { error } = await sb().auth.signInWithOtp({
    email: clean,
    options: { shouldCreateUser: true, emailRedirectTo: redirectTo() },
  });
  if (error) throw error;
  return "signin";
};

export const verifyEmailCode = async (email: string, code: string, mode: CodeMode) => {
  const { data, error } = await sb().auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: code.trim(),
    type: mode === "link" ? "email_change" : "email",
  });
  if (error) throw error;
  return data.session;
};

export const signOut = async () => {
  const { error } = await sb().auth.signOut();
  if (error) throw error;
};
