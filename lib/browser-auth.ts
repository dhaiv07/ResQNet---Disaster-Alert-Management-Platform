"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Mode } from "./response";
import { browserAuthConfigured, supabasePublishableKey, supabaseUrl } from "./supabase-config";

let client: Promise<SupabaseClient> | undefined;

/** Browser Supabase client for Google sign-in, or null until Supabase is configured. */
export function browserAuth() {
  if (!browserAuthConfigured) return null;
  return (client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(supabaseUrl, supabasePublishableKey, {
      auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true },
    }),
  ));
}

export async function fetchWorkspace(mode: Mode, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  const auth = await browserAuth()?.catch(() => null);
  if (auth) {
    const { data } = await auth.auth.getSession();
    if (data.session) headers.set("Authorization", "Bearer " + data.session.access_token);
  }
  return fetch("/api/workspace?mode=" + mode, { ...init, headers, cache: "no-store" });
}
