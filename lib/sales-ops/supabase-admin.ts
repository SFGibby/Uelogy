// Server-only Supabase client using the service role key. Do NOT import from
// client components. Only API routes and server components.
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  // Deferred error so build does not fail on missing env; route handler surfaces it.
  console.warn('[supabase-admin] Missing SUPABASE_URL or SERVICE_ROLE_KEY');
}

export const supabaseAdmin = createClient(
  SUPABASE_URL ?? '',
  SERVICE_ROLE_KEY ?? '',
  { auth: { persistSession: false } },
);
