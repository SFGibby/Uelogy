// Real Scorecard numbers for the internal Scorecard (/sales-ops/reporting/scorecard).
// Data: Supabase sales_ops_snapshots row 'scorecard', built from the daily data pull
// by scripts/load-scorecard.py. Rep names, division, team and counts only. It is not
// in the repo (public); loadScorecard() reads it with the service role key, and only
// for a visitor with the Sales Ops password. Server-only.
//
// Knocks and conversations come from the Enzy knock export, which only goes back to
// `knock_from`: a period that starts earlier gets null (shown as waiting).
// Recruits are per team (new Enzy accounts), so rep rows get null and teams carry them.

import { supabaseAdmin, hasSupabaseAdmin } from '../supabase-admin';
import { isSalesOpsAuthed } from '../sales-ops-auth';

export type Cadence = 'day' | 'week' | 'month' | 'qtr';

interface RepRaw { n: string; d: string; t: string; r?: string; a: number; c: Record<Cadence, (number | number[])[]> }
interface FileRaw {
  generated: string;
  as_of: string;
  counts: string[];
  periods: Record<Cadence, { start: string; end: string; label: string }>;
  targets: Record<Cadence, Record<string, number>>;
  knock_from: string | null;
  recruits: { d: string; t: string; c: Record<Cadence, [number, number]> }[];
  reps: RepRaw[];
}

export interface ScopeRow {
  key: string;
  kind: 'region' | 'team' | 'rep';
  label: string;
  context: string;
  region?: string;
  team?: string;
  knocks: number | null;
  convos: number | null;
  leads: number;
  appts: number;
  sits: number;
  assists: number;
  closes: number;
  installs: number;
  cancels: number;
  apptToPitch: number;
  pitchToSale: number;
  leadToConversion: number;
  pullThrough: number;
  recruited: number | null;
  solidRecruits: number | null;
  activeReps: number;
  overall: number;
  overallTrend: number[];
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

function repRows(DATA: FileRaw, cadence: Cadence): ScopeRow[] {
  const ix = Object.fromEntries(DATA.counts.map((k, i) => [k, i]));
  return DATA.reps.map(r => {
    const v = r.c[cadence];
    const g = (k: string) => v[ix[k]] as number;
    const trend = v[DATA.counts.length] as number[];
    const hasKnocks = DATA.knock_from != null && DATA.periods[cadence].start >= DATA.knock_from;
    return finish({
      key: r.n, kind: 'rep', label: r.n, context: [r.d, r.t, r.r].filter(Boolean).join(' · '), region: r.d, team: r.t,
      knocks: hasKnocks ? g('knocks') : null, convos: hasKnocks ? g('convos') : null, recruited: null, solidRecruits: null,
      leads: g('leads'), appts: g('appts'), sits: g('sits'), assists: g('assists'), closes: g('closes'), installs: g('installs'), cancels: g('cancels'),
      activeReps: r.a, overall: trend[trend.length - 1], overallTrend: trend,
    });
  });
}

type Base = Pick<ScopeRow, 'key' | 'kind' | 'label' | 'context' | 'region' | 'team' | 'knocks' | 'convos' | 'recruited' | 'solidRecruits' | 'leads' | 'appts' | 'sits' | 'assists' | 'closes' | 'installs' | 'cancels' | 'activeReps' | 'overall' | 'overallTrend'>;
function finish(b: Base): ScopeRow {
  return {
    ...b,
    apptToPitch: pct(b.sits, b.appts),
    pitchToSale: pct(b.closes + b.assists, b.sits),
    leadToConversion: pct(b.closes, b.leads),
    pullThrough: b.closes ? 100 - pct(b.cancels, b.closes) : 0,
  };
}

// Group score = average score of the reps who had numbers in that period (a rep with
// nothing scores 0 and is left out). Counts are summed and rates recomputed from the sums.
function rollup(rows: ScopeRow[], head: Pick<ScopeRow, 'key' | 'kind' | 'label' | 'context' | 'region' | 'team'>, rec: [number, number]): ScopeRow {
  const sum = (f: (r: ScopeRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const sumN = (f: (r: ScopeRow) => number | null) => (rows.some(r => f(r) == null) ? null : rows.reduce((s, r) => s + (f(r) ?? 0), 0));
  const len = rows[0]?.overallTrend.length ?? 0;
  const avgAt = (f: (r: ScopeRow) => number) => {
    const on = rows.map(f).filter(v => v > 0);
    return on.length ? Math.round(on.reduce((a, b) => a + b, 0) / on.length) : 0;
  };
  return finish({
    ...head,
    knocks: sumN(r => r.knocks), convos: sumN(r => r.convos), recruited: rec[0], solidRecruits: rec[1],
    leads: sum(r => r.leads), appts: sum(r => r.appts), sits: sum(r => r.sits), assists: sum(r => r.assists),
    closes: sum(r => r.closes), installs: sum(r => r.installs), cancels: sum(r => r.cancels), activeReps: sum(r => r.activeReps),
    overall: avgAt(r => r.overall),
    overallTrend: Array.from({ length: len }, (_, i) => avgAt(r => r.overallTrend[i] ?? 0)),
  });
}

function recruitsFor(DATA: FileRaw, cadence: Cadence, div?: string, team?: string): [number, number] {
  let a = 0, b = 0;
  for (const r of DATA.recruits) {
    if ((div && r.d !== div) || (team && r.t !== team)) continue;
    a += r.c[cadence][0]; b += r.c[cadence][1];
  }
  return [a, b];
}


const divisionsOf = (DATA: FileRaw) => [...new Set(DATA.reps.map(r => r.d))].sort((a, b) => (a === 'Other' ? 1 : b === 'Other' ? -1 : a.localeCompare(b)));
const plural = (n: number, w: string) => `${n.toLocaleString('en-US')} ${n === 1 ? w : `${w}s`}`;

function buildScopeRows(DATA: FileRaw, cadence: Cadence, scope: 'company' | 'region' | 'team', region: string | null, team: string | null): ScopeRow[] {
  const all = repRows(DATA, cadence);
  if (scope === 'team') return all.filter(r => r.region === region && r.team === team).sort((a, b) => b.overall - a.overall);
  if (scope === 'region') {
    const inDiv = all.filter(r => r.region === region);
    const teams = [...new Set(inDiv.map(r => r.team!))];
    return teams.map(t => {
      const rs = inDiv.filter(r => r.team === t);
      return rollup(rs, { key: t, kind: 'team', label: t, context: `${region} · ${plural(rs.length, 'rep')}`, region: region!, team: t }, recruitsFor(DATA, cadence, region!, t));
    }).sort((a, b) => b.overall - a.overall);
  }
  return divisionsOf(DATA).map(d => {
    const rs = all.filter(r => r.region === d);
    const teams = new Set(rs.map(r => r.team)).size;
    return rollup(rs, { key: d, kind: 'region', label: d, context: `${plural(teams, 'team')} · ${plural(rs.length, 'rep')}`, region: d }, recruitsFor(DATA, cadence, d));
  }).sort((a, b) => b.overall - a.overall);
}

function buildCompanyAggregate(DATA: FileRaw, cadence: Cadence): ScopeRow {
  const all = repRows(DATA, cadence);
  return rollup(all, { key: 'company', kind: 'region', label: 'Company', context: `${plural(divisionsOf(DATA).length, 'division')} · ${plural(all.length, 'rep')}` }, recruitsFor(DATA, cadence));
}

export interface Scorecard {
  note: string;
  periods: FileRaw['periods'];
  regions: string[];
  buildScopeRows: (cadence: Cadence, scope: 'company' | 'region' | 'team', region: string | null, team: string | null) => ScopeRow[];
  buildCompanyAggregate: (cadence: Cadence) => ScopeRow;
}

export type ScorecardLoad = { ok: true; card: Scorecard } | { ok: false; reason: 'locked' | 'missing' | 'error' };

/** The Scorecard, or why not: 'locked' (no Sales Ops password), 'missing' (no data yet), 'error'. */
export async function loadScorecard(): Promise<ScorecardLoad> {
  if (!(await isSalesOpsAuthed())) return { ok: false, reason: 'locked' };
  if (!hasSupabaseAdmin()) return { ok: false, reason: 'error' };
  try {
    const { data, error } = await supabaseAdmin.from('sales_ops_snapshots').select('data').eq('key', 'scorecard').maybeSingle();
    if (error) return { ok: false, reason: 'error' };
    if (!data) return { ok: false, reason: 'missing' };
    const D = data.data as FileRaw;
    return {
      ok: true,
      card: {
        note: D.generated,
        periods: D.periods,
        regions: divisionsOf(D),
        buildScopeRows: (c, scope, region, team) => buildScopeRows(D, c, scope, region, team),
        buildCompanyAggregate: c => buildCompanyAggregate(D, c),
      },
    };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
