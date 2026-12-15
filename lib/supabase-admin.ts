// The one server-side Supabase client for the whole site. It uses the service
// role key, which bypasses row level security, so it must never reach the
// browser: import it only from API routes, server components and server-only
// lib modules.
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

/** True when both the project URL and the service role key are set. */
export function hasSupabaseAdmin(): boolean {
  return !!SUPABASE_URL && !!SERVICE_ROLE_KEY;
}

if (!hasSupabaseAdmin()) {
  // Deferred error so the build does not fail on missing env; callers check
  // hasSupabaseAdmin() or surface the failed query.
  console.warn('[supabase-admin] Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
}

// createClient throws on an empty URL, so fall back to a placeholder that
// fails at query time instead of at import time.
export const supabaseAdmin = createClient(
  SUPABASE_URL || 'http://supabase.invalid',
  SERVICE_ROLE_KEY || 'missing-service-role-key',
  { auth: { persistSession: false } },
);
