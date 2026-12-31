// Loads the Scorecard snapshot from Supabase sales_ops_snapshots (row 'scorecard'),
// built from the daily data pull by scripts/load-scorecard.py. Rep names and numbers
// are not in the repo (public): this reads them with the service role key, and only
// for a visitor with the Sales Ops password. Server-only. Builders: scorecard-build.ts.

import { supabaseAdmin, hasSupabaseAdmin } from '../supabase-admin';
import { isSalesOpsAuthed } from '../sales-ops-auth';
import { makeScorecard, type Scorecard, type ScorecardRaw } from './scorecard-build';

export * from './scorecard-build';

export type ScorecardLoad = { ok: true; raw: ScorecardRaw; card: Scorecard } | { ok: false; reason: 'locked' | 'missing' | 'error' };

/** The Scorecard, or why not: 'locked' (no Sales Ops password), 'missing' (no data yet), 'error'. */
export async function loadScorecard(showOther = false): Promise<ScorecardLoad> {
  if (!(await isSalesOpsAuthed())) return { ok: false, reason: 'locked' };
  if (!hasSupabaseAdmin()) return { ok: false, reason: 'error' };
  try {
    const { data, error } = await supabaseAdmin.from('sales_ops_snapshots').select('data').eq('key', 'scorecard').maybeSingle();
    if (error) return { ok: false, reason: 'error' };
    if (!data) return { ok: false, reason: 'missing' };
    const raw = data.data as ScorecardRaw;
    return { ok: true, raw, card: makeScorecard(raw, showOther) };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
