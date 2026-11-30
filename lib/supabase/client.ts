import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Publishable key: safe in the browser — row-level security protects the data.
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let client: SupabaseClient | null | undefined;

/** Browser Supabase client, or null when not configured (device-only mode). */
export const getSupabase = (): SupabaseClient | null => {
  if (client !== undefined) return client;
  client =
    url && key && typeof window !== "undefined"
      ? createClient(url, key, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            // Google sign-in returns with ?code=… which is exchanged for a session (PKCE).
            detectSessionInUrl: true,
            flowType: "pkce",
          },
        })
      : null;
  return client;
};

export const isCloudConfigured = () => Boolean(url && key);
