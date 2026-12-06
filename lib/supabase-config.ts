// Central place for Supabase environment variables.
// NEXT_PUBLIC_* values are inlined into the browser bundle at build time, so they
// must be referenced literally (no dynamic lookups).

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";

/** Publishable (sb_publishable_…) key, or the legacy anon key. Safe for browsers. */
export const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

/** Server-only secret (sb_secret_…) key, or the legacy service_role key. */
export function supabaseSecretKey() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
}

export const browserAuthConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export function serverDatabaseConfigured() {
  return Boolean(supabaseUrl && supabaseSecretKey());
}
