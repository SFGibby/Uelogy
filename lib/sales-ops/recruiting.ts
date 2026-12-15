// Recruiting: weekly Enzy account counts per division against a weekly goal
// each Divisional sets. Dealers count as their own division for now.
// Data lives in recruiting-data.json, loaded by scripts/load-recruiting.py
// (one row per ISO week per division, no names). "Made first sale" is left
// off on purpose for now.

import RAW from './recruiting-data.json';
import { FORECAST_REGIONS } from './fake-bookings-data';
import { isoWeekKey } from './epc-money';

export interface RecruitWeek {
  iso_week: string;
  week_start: string;
  week_end: string;
  division: string;
  new_accounts: number | null;
  still_active: number | null;
  deactivated: number | null; // null before deactivation history starts (W46)
  reactivated: number | null;
  net_headcount_change: number | null;
  active_headcount_week_end: number | null;
}

interface RecruitingData { generated: string; source: string | null; excluded: string[]; weeks: RecruitWeek[] }
const DATA = RAW as RecruitingData;

export const RECRUITING_DATA_NOTE = DATA.generated;
export const RECRUITING_SOURCE = DATA.source;
export const RECRUITING_EXCLUDED = DATA.excluded;
export const RECRUITING_IS_MOCK = DATA.generated.toLowerCase().includes('mock');

// Same division list as the Bookings forecast table, Dealer included.
export const DIVISIONS: string[] = FORECAST_REGIONS.filter(r => r !== 'Unassigned' && r !== 'Company');

export const recruitGoalKey = (division: string, week: string) => `${division}|recruit:${week}`;

// ISO weeks (2026-W51) that touch a date range. The data is weekly, so a
// month or custom view counts every whole week it touches.
export function weeksInRange(r: { start: string; end: string }): string[] {
  const out: string[] = [];
  const d = new Date(r.start + 'T12:00:00Z');
  const end = new Date(r.end + 'T12:00:00Z');
  let guard = 0;
  while (d <= end && guard++ < 800) {
    const k = isoWeekKey(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    if (!out.includes(k)) out.push(k);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export interface RecruitCounts {
  newRecruits: number;
  stillActive: number;
  deactivated: number | null;
  reactivated: number | null;
  netChange: number | null;
  headcount: number | null; // active at the end of the last week with data
}

function addUp(rows: RecruitWeek[]): RecruitCounts {
  const sumOrNull = (k: keyof RecruitWeek) => {
    const vals = rows.map(r => r[k]).filter((v): v is number => typeof v === 'number');
    return vals.length ? vals.reduce((s, v) => s + v, 0) : null;
  };
  const lastWeek = rows.reduce<string | null>((m, r) => (r.active_headcount_week_end != null && (!m || r.iso_week > m) ? r.iso_week : m), null);
  return {
    newRecruits: sumOrNull('new_accounts') ?? 0,
    stillActive: sumOrNull('still_active') ?? 0,
    deactivated: sumOrNull('deactivated'),
    reactivated: sumOrNull('reactivated'),
    netChange: sumOrNull('net_headcount_change'),
    headcount: lastWeek
      ? rows.filter(r => r.iso_week === lastWeek).reduce((s, r) => s + (r.active_headcount_week_end ?? 0), 0)
      : null,
  };
}

export interface DivisionRow extends RecruitCounts {
  division: string;
  goal: number | null;
  variance: number | null; // new recruits minus goal
}

export function buildRecruitingReport(range: { start: string; end: string }, goals: Map<string, number>) {
  const weekKeys = weeksInRange(range);
  const inView = DATA.weeks.filter(w => weekKeys.includes(w.iso_week));
  const singleWeek = weekKeys.length === 1 ? weekKeys[0] : null;

  const rows: DivisionRow[] = DIVISIONS.map(division => {
    const c = addUp(inView.filter(w => w.division === division));
    let goal: number | null = null;
    for (const k of weekKeys) {
      const g = goals.get(recruitGoalKey(division, k));
      if (g !== undefined) goal = (goal ?? 0) + g;
    }
    return { division, ...c, goal, variance: goal === null ? null : c.newRecruits - goal };
  }).sort((a, b) => b.newRecruits - a.newRecruits || (b.headcount ?? 0) - (a.headcount ?? 0));

  const byWeek = weekKeys
    .map(k => {
      const ws = inView.filter(w => w.iso_week === k);
      return ws.length ? { week: k, start: ws[0].week_start, end: ws[0].week_end, ...addUp(ws) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const total = addUp(inView);
  const withGoal = rows.filter(r => r.goal !== null);
  const totalGoal = withGoal.length ? withGoal.reduce((s, r) => s + (r.goal as number), 0) : null;
  const dealer = rows.find(r => r.division === 'Dealer') ?? null;
  const latestWeek = DATA.weeks.reduce((m, w) => (w.iso_week > m ? w.iso_week : m), '');

  return {
    singleWeek,
    weekKeys,
    rows,
    byWeek,
    totals: { ...total, goal: totalGoal, variance: totalGoal === null ? null : total.newRecruits - totalGoal },
    dealer,
    hasData: inView.length > 0,
    latestWeek,
  };
}
