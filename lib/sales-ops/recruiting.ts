// Recruiting: new recruits (docs sent), signed and onboarded per division,
// against a weekly goal each Divisional sets. Dealers count as their own
// division for now. Data lives in recruiting-data.json, loaded by
// scripts/load-recruiting.py. IDs only: the page is open to anyone with the link.

import RAW from './recruiting-data.json';
import { FORECAST_REGIONS } from './fake-bookings-data';
import { isoWeekKey } from './epc-money';

export type RecruitType = 'rep' | 'dealer';

export interface Recruit {
  recruit_id: string;
  type: RecruitType;
  division: string;
  team: string | null;
  docs_sent_at: string;
  signed_at: string | null;
  onboarded_at: string | null;
  dropped_at: string | null;
  onboarding_step: string | null; // dealers: where they are in onboarding
}

interface RecruitingData { generated: string; recruits: Recruit[] }
const DATA = RAW as RecruitingData;

export const RECRUITS = DATA.recruits;
export const RECRUITING_DATA_NOTE = DATA.generated;
export const RECRUITING_IS_MOCK = DATA.generated.toLowerCase().includes('mock');

// Same division list as the Bookings forecast table, Dealer included.
export const DIVISIONS: string[] = FORECAST_REGIONS.filter(r => r !== 'Unassigned' && r !== 'Company');

const dayMT = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(new Date(iso)) : null;
const inRange = (iso: string | null, r: { start: string; end: string }) => {
  const d = dayMT(iso);
  return !!d && d >= r.start && d <= r.end;
};

export type RecruitStage = 'Docs sent' | 'Signed' | 'Onboarded' | 'Dropped';
export function recruitStage(r: Recruit): RecruitStage {
  if (r.dropped_at) return 'Dropped';
  if (r.onboarded_at) return 'Onboarded';
  if (r.signed_at) return 'Signed';
  return 'Docs sent';
}

// ISO week keys (2026-W51) touched by a date range, with the share of each
// week inside it, so a month or quarter view sums the weekly goals.
export function weeksInRange(r: { start: string; end: string }): Array<{ key: string; weight: number }> {
  const out = new Map<string, number>();
  const d = new Date(r.start + 'T12:00:00Z');
  const end = new Date(r.end + 'T12:00:00Z');
  let guard = 0;
  while (d <= end && guard++ < 800) {
    const k = isoWeekKey(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    out.set(k, (out.get(k) ?? 0) + 1 / 7);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return [...out].map(([key, w]) => ({ key, weight: Math.round(w * 1000) / 1000 }));
}

export const recruitGoalKey = (division: string, week: string) => `${division}|recruit:${week}`;

export interface DivisionRow {
  division: string;
  newRecruits: number;
  signed: number;
  onboarded: number;
  inOnboarding: number; // live: signed, not onboarded, not dropped
  goal: number | null;
  variance: number | null; // signed minus goal
}

export function buildRecruitingReport(range: { start: string; end: string }, goals: Map<string, number>) {
  const weeks = weeksInRange(range);
  const singleWeek = weeks.length === 1 && weeks[0].weight === 1 ? weeks[0].key : null;
  const round1 = (n: number) => Math.round(n * 10) / 10;

  const rows: DivisionRow[] = DIVISIONS.map(division => {
    const rs = RECRUITS.filter(r => r.division === division);
    let goal: number | null = null;
    for (const w of weeks) {
      const g = goals.get(recruitGoalKey(division, w.key));
      if (g !== undefined) goal = (goal ?? 0) + g * w.weight;
    }
    goal = goal === null ? null : round1(goal);
    const signed = rs.filter(r => inRange(r.signed_at, range)).length;
    return {
      division,
      newRecruits: rs.filter(r => inRange(r.docs_sent_at, range)).length,
      signed,
      onboarded: rs.filter(r => inRange(r.onboarded_at, range)).length,
      inOnboarding: rs.filter(r => r.signed_at && !r.onboarded_at && !r.dropped_at).length,
      goal,
      variance: goal === null ? null : round1(signed - goal),
    };
  }).sort((a, b) => b.newRecruits - a.newRecruits || a.division.localeCompare(b.division));

  const sum = (k: 'newRecruits' | 'signed' | 'onboarded' | 'inOnboarding') => rows.reduce((s, r) => s + r[k], 0);
  const withGoal = rows.filter(r => r.goal !== null);
  const totalGoal = withGoal.length ? round1(withGoal.reduce((s, r) => s + (r.goal as number), 0)) : null;

  const dealers = RECRUITS.filter(r => r.type === 'dealer');
  const dealerPipeline = dealers
    .filter(r => !r.onboarded_at && !r.dropped_at)
    .sort((a, b) => a.docs_sent_at.localeCompare(b.docs_sent_at));

  const list = RECRUITS
    .filter(r => inRange(r.docs_sent_at, range) || inRange(r.signed_at, range) || inRange(r.onboarded_at, range))
    .sort((a, b) => b.docs_sent_at.localeCompare(a.docs_sent_at));

  return {
    singleWeek,
    rows,
    totals: {
      newRecruits: sum('newRecruits'),
      signed: sum('signed'),
      onboarded: sum('onboarded'),
      inOnboarding: sum('inOnboarding'),
      goal: totalGoal,
      variance: totalGoal === null ? null : round1(sum('signed') - totalGoal),
    },
    dealers: {
      // Same rule as the division table: signed, not onboarded yet.
      inOnboarding: dealerPipeline.filter(r => r.signed_at).length,
      awaitingSignature: dealerPipeline.filter(r => !r.signed_at).length,
      pipeline: dealerPipeline,
    },
    list,
  };
}

export function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
}
