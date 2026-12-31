// RT Management pipeline: every RT / Enlite project in Peak's portal, from Supabase
// sales_ops_snapshots (row 'rt_pipeline'), built by scripts/load-rt-pipeline.py.
// Homeowner names are not in the repo (public). Read with the service role key, and
// only called from /rt-management after the site login check. Server-only.

import { supabaseAdmin, hasSupabaseAdmin } from '../supabase-admin';

export type Bucket = 'funded' | 'installed' | 'scheduled' | 'stuck' | 'cancelled';

export interface PipelineProject {
  pe: string;
  name: string;
  rep: string;
  bucket: Bucket;
  why: string;
  status: string;
  stage: string;
  kw: number;
  batteries: number;
  source: string;
  signed: string | null;
  installSched: string | null;
  installDone: string | null;
  pto: string | null;
  cancelled: string | null;
  changed: string | null;
  blitz: boolean;
  note: string;
  fundingStatus?: string;
  installFunded?: string | null;
  ptoFunded?: string | null;
  fundingRejected?: string | null;
}

export interface PipelineSnapshot {
  asOf: string;
  source: string;
  /** Sam's pay per kW, from RT_RATE_PER_KW when the snapshot was built. */
  ratePerKw?: number;
  prevAsOf: string | null;
  moves: { pe: string; from: Bucket | null; to: Bucket }[];
  projects: PipelineProject[];
}

export async function loadPipeline(): Promise<PipelineSnapshot | null> {
  if (!hasSupabaseAdmin()) return null;
  try {
    const { data, error } = await supabaseAdmin.from('sales_ops_snapshots').select('data').eq('key', 'rt_pipeline').maybeSingle();
    if (error || !data) return null;
    return data.data as PipelineSnapshot;
  } catch {
    return null;
  }
}
