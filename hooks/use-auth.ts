"use client";

import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { LOCAL_USER_ID } from "@/lib/constants";
import { ensureSession } from "@/lib/supabase/auth";
import { getSupabase, isCloudConfigured } from "@/lib/supabase/client";

export type AuthStatus = "local" | "loading" | "ready" | "error";

export interface AuthState {
  status: AuthStatus;
  error: string;
  cloud: boolean;
  userId: string | null;
  isAnonymous: boolean;
  email: string;
  /** Profile photo from Google sign-in; empty for email/guest users. */
  avatarUrl: string;
  retry: () => void;
  getToken: () => Promise<string | null>;
}

/** Google puts the photo in avatar_url (or picture). Only https URLs are trusted. */
const getAvatarUrl = (metadata: Record<string, unknown> | undefined): string => {
  const raw = metadata?.avatar_url ?? metadata?.picture;
  return typeof raw === "string" && raw.startsWith("https://") ? raw : "";
};

/**
 * Every visitor gets a user id without a login screen:
 * Supabase configured → anonymous account on first open (email can be added later);
 * otherwise a device-only "local" user.
 */
export const useAuth = (): AuthState => {
  const cloud = isCloudConfigured();
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>(cloud ? "loading" : "local");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;

    const boot = () =>
      ensureSession()
        .then((s) => {
          if (!active) return;
          setSession(s);
          setStatus("ready");
        })
        .catch((err: Error) => {
          if (!active) return;
          setError(err.message || "Could not connect");
          setStatus("error");
        });

    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (!active) return;
      if (s) {
        setSession(s);
        setStatus("ready");
      } else if (event === "SIGNED_OUT") {
        setSession(null);
        setStatus("loading");
        void boot(); // signed out → continue as a fresh guest
      }
    });
    void boot();

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [attempt]);

  const getToken = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }, []);

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  const user = session?.user ?? null;
  return {
    status,
    error,
    cloud,
    userId: cloud ? (user?.id ?? null) : status === "local" ? LOCAL_USER_ID : null,
    isAnonymous: Boolean(user?.is_anonymous),
    email: user?.email ?? "",
    avatarUrl: user?.is_anonymous ? "" : getAvatarUrl(user?.user_metadata),
    retry,
    getToken,
  };
};
