// Deterministic fake Scorecard numbers for the Sales Ops beta.
// Seeded by YYYY-MM-DD so refreshes within a day are stable.
// The people are real: divisions, teams and reps come from the master roster
// (lib/sales-ops/roster.ts). Only the metrics are made up.

import { DIVISIONS, TEAMS_BY_DIVISION, REPS, findRep } from './roster';

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Keyed by the Mountain Time date so the server-rendered Reporting scorecard and
// the browser-rendered sales scorecard draw the same numbers on the same day.
function daySeed(d = new Date()): number {
  const key = d.toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type Cadence = 'day' | 'week' | 'month' | 'qtr';

function jitter(rand: () => number, base: number, pct: number): number {
  const delta = base * pct * (rand() * 2 - 1);
  return base + delta;
}

// Reps the roster has no team for roll up under this label.
export const NO_TEAM = 'No team';

// Scorecard scopes read the master roster. Divisions with nobody on the
// roster yet (no bookings) are left off so the Scorecard has no empty rows.
export const REGIONS = DIVISIONS.filter(d => REPS.some(r => r.division === d));
export const TEAMS_BY_REGION: Record<string, string[]> = TEAMS_BY_DIVISION;

export type Scope = 'company' | 'region' | 'team' | 'rep';

export interface ScopeRow {
  key: string;         // stable id (region name, team name, or rep name)
  kind: 'region' | 'team' | 'rep';
  label: string;
  context: string;     // '4 teams \u00b7 24 reps' / 'Movement \u00b7 6 reps' / 'Blue Raven \u00b7 Shockwave'
  region?: string;
  team?: string;
  knocks: number;
  convos: number;       // doors where they got a conversation
  appts: number;        // appointments set
  apptToPitch: number;  // % of appointments that became pitches
  pitchToSale: number;  // % of pitches that became a verified sale or an assist
  sits: number;         // shown as Pitches
  closes: number;       // shown as Verified sales
  assists: number;      // deals they helped close for someone else (setter/ride-along credit)
  leadToConversion: number;
  pullThrough: number;
  installs: number;
  recruited: number;     // shown as Recruits
  solidRecruits: number; // recruits who stuck (shown as Solid recruits)
  activeReps: number;   // 1 per rep; summed up at team/region/company
  overall: number;
  // Deterministic 8-point trend history for the overall score, oldest -> newest.
  // Used by the HeroScore sparkline. Values hover around `overall` with small
  // deterministic variation so the shape reads as a direction, not noise.
  overallTrend: number[];
}

function aggregateRows(rows: ScopeRow[]): Omit<ScopeRow, 'key' | 'kind' | 'label' | 'context' | 'region' | 'team'> {
  if (rows.length === 0) {
    return { knocks: 0, convos: 0, appts: 0, apptToPitch: 0, pitchToSale: 0, sits: 0, closes: 0, assists: 0, leadToConversion: 0, pullThrough: 0, installs: 0, recruited: 0, solidRecruits: 0, activeReps: 0, overall: 0, overallTrend: [] };
  }
  const sum = (f: (r: ScopeRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
  const avg = (f: (r: ScopeRow) => number) => Math.round(sum(f) / rows.length);
  // Average trend element-by-element across rows. Falls back to [overall] if
  // rows carry no trend history yet.
  const trendLen = rows[0].overallTrend?.length ?? 0;
  const overallTrend = trendLen > 0
    ? Array.from({ length: trendLen }, (_, i) => Math.round(sum(r => r.overallTrend[i] ?? r.overall) / rows.length))
    : [avg(r => r.overall)];
  return {
    knocks: sum(r => r.knocks),
    convos: sum(r => r.convos),
    appts: sum(r => r.appts),
    apptToPitch: pct(sum(r => r.sits), sum(r => r.appts)),
    pitchToSale: pct(sum(r => r.closes + r.assists), sum(r => r.sits)),
    sits: sum(r => r.sits),
    closes: sum(r => r.closes),
    assists: sum(r => r.assists),
    leadToConversion: avg(r => r.leadToConversion),
    pullThrough: avg(r => r.pullThrough),
    installs: sum(r => r.installs),
    recruited: sum(r => r.recruited),
    solidRecruits: sum(r => r.solidRecruits),
    activeReps: sum(r => r.activeReps),
    overall: avg(r => r.overall),
    overallTrend,
  };
}

export function buildScopeRows(
  cadence: Cadence,
  scope: Scope,
  regionFilter: string | null,
  teamFilter: string | null,
  now: Date = new Date(),
): ScopeRow[] {
  // Always start from a full roster of rep rows. Each rep is tagged with
  // their region/team so we can roll up or filter however we want.
  const all = buildAllRepRows(cadence, now);

  if (scope === 'rep') {
    // Company-wide rep view. Region and team filters are optional — when
    // null, every rep shows up; when set, narrow to that region or team.
    const filtered = all.filter(r =>
      (regionFilter == null || r.region === regionFilter) &&
      (teamFilter == null || r.team === teamFilter),
    );
    return [...filtered].sort((a, b) => b.overall - a.overall);
  }

  if (scope === 'team') {
    const filtered = all.filter(r =>
      (regionFilter == null || r.region === regionFilter) &&
      (teamFilter == null || r.team === teamFilter),
    );
    return [...filtered].sort((a, b) => b.overall - a.overall);
  }

  if (scope === 'region') {
    const region = regionFilter;
    if (!region) return [];
    // Roster teams with at least one rep, plus "No team" when reps have none.
    const teams = [...(TEAMS_BY_REGION[region] ?? []), NO_TEAM].filter(t => all.some(r => r.region === region && r.team === t));
    return teams.map(team => {
      const inTeam = all.filter(r => r.region === region && r.team === team);
      const agg = aggregateRows(inTeam);
      return {
        key: team,
        kind: 'team' as const,
        label: team,
        context: `${region} \u00b7 ${inTeam.length} ${inTeam.length === 1 ? 'rep' : 'reps'}`,
        region,
        team,
        ...agg,
      };
    }).sort((a, b) => b.overall - a.overall);
  }

  // Company
  return REGIONS.map(region => {
    const teams = TEAMS_BY_REGION[region] ?? [];
    const inRegion = all.filter(r => r.region === region);
    const agg = aggregateRows(inRegion);
    return {
      key: region,
      kind: 'region' as const,
      label: region,
      context: `${teams.length} ${teams.length === 1 ? 'team' : 'teams'} \u00b7 ${inRegion.length} reps`,
      region,
      ...agg,
    };
  }).sort((a, b) => b.overall - a.overall);
}

export function buildCompanyAggregate(cadence: Cadence, now: Date = new Date()): ScopeRow {
  const all = buildAllRepRows(cadence, now);
  const agg = aggregateRows(all);
  return {
    key: 'company',
    kind: 'region',
    label: 'Company',
    context: `${REGIONS.length} divisions \u00b7 ${all.length} reps`,
    ...agg,
  };
}

// --- rep-level detail (deals / activity) --------------------------------

export interface RepDeal {
  id: string;
  customer: string;
  city: string;
  signedOn: string;      // ISO date
  stage: string;         // 'Signed' | 'Credit approved' | 'Install scheduled' | 'Installed' | 'PTO' | 'Cancelled'
  valueUsd: number;      // contract value
  pullThrough: 'live' | 'at-risk' | 'cancelled' | 'installed';
  daysInStage: number;
}

export interface RepDealsPayload {
  rep: string;
  team: string;
  region: string;
  signedCount: number;
  installedCount: number;
  pullThroughPct: number;
  avgDaysToInstall: number;
  deals: RepDeal[];
}

const CUSTOMERS = [
  'Thompson, L.', 'Hernandez, M.', 'Rowe, D.', 'Perkins, J.', 'Blount, R.',
  'Costa, A.', 'Fuentes, I.', 'Kim, S.', 'Nguyen, T.', 'Osei, K.',
  'Reyes, V.', 'Patel, N.', 'Walsh, B.', 'Jacobs, M.', 'Ruiz, E.',
  'Flannery, G.', 'Oyelowo, A.', 'Dvorak, P.', 'Castellanos, S.', 'Barros, J.',
];
// One city per state, for the fake deal list. The rep's state comes from the roster.
const CITY_BY_STATE: Record<string, string> = {
  AZ: 'Phoenix', CA: 'Sacramento', CO: 'Denver', CT: 'Hartford', FL: 'Tampa', GA: 'Atlanta',
  IL: 'Chicago', MA: 'Boston', MI: 'Grand Rapids', NC: 'Raleigh', NJ: 'Trenton', NV: 'Las Vegas',
  NY: 'Albany', OH: 'Columbus', OR: 'Portland', PA: 'Philadelphia', SC: 'Columbia', TX: 'San Antonio',
  UT: 'Salt Lake City', VA: 'Richmond', WA: 'Tacoma',
};
const STAGE_PROGRESSION: Array<{ stage: string; pt: RepDeal['pullThrough']; targetDays: number }> = [
  { stage: 'Signed',             pt: 'live',       targetDays: 3 },
  { stage: 'Credit approved',    pt: 'live',       targetDays: 4 },
  { stage: 'Site survey done',   pt: 'live',       targetDays: 6 },
  { stage: 'Design in review',   pt: 'live',       targetDays: 5 },
  { stage: 'Permit submitted',   pt: 'live',       targetDays: 6 },
  { stage: 'NTP',                pt: 'live',       targetDays: 4 },
  { stage: 'Install scheduled',  pt: 'live',       targetDays: 10 },
  { stage: 'Installed',          pt: 'installed',  targetDays: 2 },
  { stage: 'PTO',                pt: 'installed',  targetDays: 32 },
];

export function buildRepDeals(repName: string, cadence: Cadence, now: Date = new Date()): RepDealsPayload {
  // Keyed by rep name so numbers are stable across reloads.
  const seed = daySeed(now) ^ Math.imul(hashString(repName), 16777619) ^ cadence.length;
  const rand = mulberry32(seed);

  // Division, team and state come from the master roster.
  const who = findRep(repName);
  const region = who?.division ?? 'Unknown';
  const team = who?.team ?? NO_TEAM;
  const st = who?.state ?? null;
  const cities = [st ? `${CITY_BY_STATE[st] ? `${CITY_BY_STATE[st]}, ` : ''}${st}` : '\u2014'];

  const countBase = cadence === 'day' ? 1 : cadence === 'week' ? 4 : cadence === 'month' ? 18 : 48;
  const signedCount = Math.max(1, Math.round(countBase * (0.75 + rand() * 0.5)));
  const deals: RepDeal[] = [];
  const msPerDay = 86400000;

  for (let i = 0; i < signedCount; i++) {
    const stageIdx = Math.min(STAGE_PROGRESSION.length - 1, Math.floor(rand() * STAGE_PROGRESSION.length));
    // Older deals have progressed further on average; newer deals cluster earlier.
    const ageDays = Math.round(rand() * (cadence === 'day' ? 1 : cadence === 'week' ? 7 : cadence === 'month' ? 30 : 90));
    const signedOn = new Date(now.getTime() - ageDays * msPerDay).toISOString().slice(0, 10);
    const def = STAGE_PROGRESSION[Math.min(STAGE_PROGRESSION.length - 1, Math.max(0, stageIdx - Math.floor(rand() * 2)))];
    const atRiskRoll = rand();
    const cancelledRoll = rand();
    let pt: RepDeal['pullThrough'] = def.pt;
    let stage = def.stage;
    if (cancelledRoll < 0.06) { pt = 'cancelled'; stage = 'Cancelled'; }
    else if (atRiskRoll < 0.15 && def.pt === 'live') pt = 'at-risk';
    const valueUsd = Math.round(28000 + rand() * 36000);
    const daysInStage = Math.max(0, Math.round(jitter(rand, def.targetDays, 0.6)));
    deals.push({
      id: `D-${(seed % 10000).toString().padStart(4, '0')}-${i.toString().padStart(2, '0')}`,
      customer: CUSTOMERS[(i + Math.floor(rand() * CUSTOMERS.length)) % CUSTOMERS.length],
      city: cities[Math.floor(rand() * cities.length)],
      signedOn,
      stage,
      valueUsd,
      pullThrough: pt,
      daysInStage,
    });
  }

  deals.sort((a, b) => (a.signedOn < b.signedOn ? 1 : -1));

  const installed = deals.filter(d => d.pullThrough === 'installed');
  const live = deals.filter(d => d.pullThrough === 'live' || d.pullThrough === 'at-risk');
  const pullThroughBase = installed.length / Math.max(1, installed.length + deals.filter(d => d.pullThrough === 'cancelled').length);
  const pullThroughPct = Math.round((pullThroughBase || 0.88) * 100);
  const avgDaysToInstall = Math.round(STAGE_PROGRESSION.slice(0, 7).reduce((s, p) => s + p.targetDays, 0) * (0.9 + rand() * 0.3));

  return {
    rep: repName,
    team,
    region,
    signedCount: deals.length,
    installedCount: installed.length,
    pullThroughPct,
    avgDaysToInstall,
    deals,
  };
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Internal helper: full roster of rep rows regardless of filter, assigned
// deterministically to a region/team so rollups stay consistent.
function buildAllRepRows(cadence: Cadence, now: Date): ScopeRow[] {
  // Every rep on the master roster, in their real division and team.
  const assignments = REPS.map(r => ({ rep: r.name, region: r.division, team: r.team ?? NO_TEAM }));

  return assignments.map(({ rep, region, team }) => {
    const perRep = mulberry32(daySeed(now) ^ hashString(rep) ^ cadence.length);
    const knocksMonth = Math.round(1200 + perRep() * 600);
    const sitsMonth = Math.round(knocksMonth * (0.08 + perRep() * 0.05));
    const closesMonth = Math.round(sitsMonth * (0.3 + perRep() * 0.25));
    const leadToConversion = Math.round(jitter(perRep, 22, 0.3));
    const pullThrough = Math.round(jitter(perRep, 90, 0.07));
    const installsMonth = Math.round(closesMonth * (pullThrough / 100));
    const recruitedQtr = Math.round(perRep() * 4);
    // Each rep contributes 1 to the active-reps count; rolls up at team/
    // region/company. Real value will come from a Merdeka table later.
    const activeReps = 1;
    // Overall score drops Retention from the equal-weight average and rolls
    // the 7 remaining buckets. Active reps is a scope count, not a
    // performance score, so it doesn't belong in the composite.
    const score = Math.round(
      (Math.min(100, (knocksMonth / 1800) * 100) +
        Math.min(100, (sitsMonth / 150) * 100) +
        Math.min(100, (closesMonth / 20) * 100) +
        Math.min(100, (leadToConversion / 30) * 100) +
        Math.min(100, pullThrough) +
        Math.min(100, (installsMonth / 18) * 100) +
        Math.min(100, (recruitedQtr / 4) * 100)) / 7,
    );
    // 8-point overall-score history ending at today's score. Deterministic:
    // each point varies +/- 7 from a slow drift toward the final value, seeded
    // off the rep name so the same rep's trend is stable across renders.
    const overallTrend = (() => {
      const pts: number[] = [];
      for (let i = 0; i < 8; i++) {
        const progress = i / 7; // 0 at oldest, 1 at newest
        const drift = score - 10 + progress * 20; // climb toward score
        const wobble = (perRep() - 0.5) * 14;
        pts.push(Math.max(30, Math.min(100, Math.round(drift + wobble))));
      }
      pts[pts.length - 1] = score; // newest point locks to current score
      return pts;
    })();
    // Drawn after everything else so adding it didn't move any other number.
    const assistsMonth = Math.round(closesMonth * (0.15 + perRep() * 0.35));
    // Conversations sit between knocks and pitches.
    const convosMonth = Math.max(sitsMonth, Math.round(knocksMonth * (0.18 + perRep() * 0.12)));
    // Appointments sit between conversations and pitches (not every appointment gets pitched).
    const apptsMonth = Math.min(convosMonth, Math.max(sitsMonth, Math.round(sitsMonth / (0.6 + perRep() * 0.3))));
    // Some recruits become solid ones. Drawn last so no other number moved.
    const solidQtr = Math.round(recruitedQtr * (0.4 + perRep() * 0.4));
    const rate = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
    return {
      key: rep,
      kind: 'rep' as const,
      label: rep,
      context: `${region} \u00b7 ${team}`,
      region,
      team,
      knocks: scaleCount(knocksMonth, cadence),
      convos: scaleCount(convosMonth, cadence),
      appts: scaleCount(apptsMonth, cadence),
      apptToPitch: rate(sitsMonth, apptsMonth),
      pitchToSale: rate(closesMonth + assistsMonth, sitsMonth),
      sits: scaleCount(sitsMonth, cadence),
      closes: scaleCount(closesMonth, cadence),
      assists: scaleCount(assistsMonth, cadence),
      leadToConversion,
      pullThrough,
      installs: scaleCount(installsMonth, cadence),
      recruited: cadence === 'qtr' ? recruitedQtr : scaleCount(recruitedQtr, cadence),
      solidRecruits: cadence === 'qtr' ? solidQtr : scaleCount(solidQtr, cadence),
      activeReps,
      overall: score,
      overallTrend,
    };
  });
}

const CADENCE_MULT: Record<Cadence, number> = { day: 1 / 22, week: 1 / 4, month: 1, qtr: 3 };

function scaleCount(base: number, cadence: Cadence): number {
  return Math.max(0, Math.round(base * CADENCE_MULT[cadence]));
}
