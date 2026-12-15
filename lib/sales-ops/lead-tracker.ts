// Lead Tracker: Lead and Digital Appointment Program (Memo GCS-76A).
// Data lives in lead-tracker-data.json, loaded by scripts/load-lead-tracker.py
// the same way the Big Board loads bookings. No customer names or phone numbers
// are stored: the page is open to anyone with the link.

import RAW from './lead-tracker-data.json';

export type SourceType = 'lead' | 'appointment';
export type SourceStatus = 'live' | 'pilot' | 'setup' | 'paused';
export type ScrubResult = 'clean' | 'duplicate' | 'bot' | 'bad_info';
export type Approval = 'approved' | 'pending' | 'denied';
export type Outcome = 'open' | 'no_show' | 'cancelled' | 'not_qualified' | 'not_interested' | 'follow_up' | 'closed';

export interface LeadSourceDef {
  id: string;
  name: string;
  type: SourceType;
  status: SourceStatus;
  contact: string;
  requires_approval: boolean;
  pilot_caps: Array<{ state: string; cap: number }>;
  cost_per_unit: number | null;
  routing: string;
}

export interface ProgramLead {
  lead_id: string;
  source: string;
  received_at: string;
  state: string;
  region: string;
  scrub_result: ScrubResult | null;
  scrubbed_at: string | null;
  assigned_at: string | null;
  setter: string | null;
  first_call_at: string | null;
  call_attempts: number;
  approval: Approval | null;
  approved_by: string | null;
  approved_at: string | null;
  appt_set_at: string | null;
  appt_at: string | null;
  closer: string | null;
  outcome: Outcome;
  qualified: boolean | null;
  deal_id: string | null;
  booked_at: string | null;
  revenue: number | null;
  self_gen_match_deal_id: string | null;
}

export interface SlaTargets { scrub: number; assign: number; first_call: number; appt_set: number; approval: number }

interface LeadData {
  generated: string;
  sources: LeadSourceDef[];
  sla_targets_hours: SlaTargets;
  leads: ProgramLead[];
}

const DATA = RAW as unknown as LeadData;
export const LEAD_SOURCES = DATA.sources;
export const SLA = DATA.sla_targets_hours;
export const LEAD_DATA_NOTE = DATA.generated;
export const IS_MOCK = /mock/i.test(DATA.generated);

// ---------------------------------------------------------------------------
// Windows (dates are Mountain time; received date = first 10 chars of the ISO)
// ---------------------------------------------------------------------------

export type LeadWindow = 'week' | 'last_week' | 'month' | 'quarter' | 'all' | 'custom';
export const LEAD_WINDOWS: Array<{ id: LeadWindow; label: string }> = [
  { id: 'week', label: 'This Week' },
  { id: 'last_week', label: 'Last Week' },
  { id: 'month', label: 'This Month' },
  { id: 'quarter', label: 'This Quarter' },
  { id: 'all', label: 'All' },
];

function todayMT(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(new Date());
}
const d2s = (d: Date) => d.toISOString().slice(0, 10);
const s2d = (s: string) => new Date(s + 'T00:00:00Z');
function addDays(s: string, n: number) { const d = s2d(s); d.setUTCDate(d.getUTCDate() + n); return d2s(d); }

export function leadWindowRange(w: LeadWindow, custom?: { start?: string; end?: string }): { start: string; end: string } {
  const t = todayMT();
  const dow = (s2d(t).getUTCDay() + 6) % 7; // 0 = Mon
  const mon = addDays(t, -dow);
  if (w === 'custom' && custom?.start && custom?.end) return { start: custom.start, end: custom.end };
  if (w === 'week') return { start: mon, end: addDays(mon, 6) };
  if (w === 'last_week') return { start: addDays(mon, -7), end: addDays(mon, -1) };
  const [y, m] = t.split('-').map(Number);
  if (w === 'month') return { start: `${y}-${String(m).padStart(2, '0')}-01`, end: d2s(new Date(Date.UTC(y, m, 0))) };
  if (w === 'quarter') {
    const q0 = Math.floor((m - 1) / 3) * 3;
    return { start: d2s(new Date(Date.UTC(y, q0, 1))), end: d2s(new Date(Date.UTC(y, q0 + 3, 0))) };
  }
  return { start: '2000-01-01', end: '2999-12-31' };
}

export function fmtRange(start: string, end: string): string {
  if (start === '2000-01-01') return 'All dates';
  const f = (s: string) => s2d(s).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${f(start)} to ${f(end)}`;
}

// ---------------------------------------------------------------------------
// Stage of a lead right now
// ---------------------------------------------------------------------------

export type Stage =
  | 'Awaiting scrub' | 'Rejected' | 'Awaiting setter' | 'Calling' | 'Awaiting approval' | 'Denied'
  | 'Awaiting closer' | 'Appt set' | 'No show' | 'Cancelled' | 'Not qualified' | 'Not interested' | 'Follow up' | 'Closed';

const RAN: Outcome[] = ['not_qualified', 'not_interested', 'follow_up', 'closed'];
export const ran = (l: ProgramLead) => RAN.includes(l.outcome);
export const isSet = (l: ProgramLead) => !!l.appt_set_at;
const srcOf = (id: string) => LEAD_SOURCES.find(s => s.id === id);

export function stageOf(l: ProgramLead): Stage {
  const src = srcOf(l.source);
  const OUT: Partial<Record<Outcome, Stage>> = {
    no_show: 'No show', cancelled: 'Cancelled', not_qualified: 'Not qualified',
    not_interested: 'Not interested', follow_up: 'Follow up', closed: 'Closed',
  };
  if (OUT[l.outcome]) return OUT[l.outcome]!;
  if (src?.type === 'lead') {
    if (!l.scrubbed_at) return 'Awaiting scrub';
    if (l.scrub_result !== 'clean') return 'Rejected';
    if (!l.assigned_at) return 'Awaiting setter';
    if (!l.appt_set_at) return 'Calling';
    return 'Appt set';
  }
  if (l.approval === 'denied') return 'Denied';
  if (l.approval === 'pending' && !l.appt_at) return 'Awaiting approval';
  if (!l.closer) return 'Awaiting closer';
  return 'Appt set';
}

// ---------------------------------------------------------------------------
// Durations
// ---------------------------------------------------------------------------

const hrs = (a: string | null, b: string | null) =>
  a && b ? (new Date(b).getTime() - new Date(a).getTime()) / 3_600_000 : null;

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function fmtHours(h: number | null): string {
  if (h == null) return '–';
  if (h < 1) return `${Math.round(h * 60)}m`;
  if (h < 48) return `${h < 10 ? h.toFixed(1).replace(/\.0$/, '') : Math.round(h)}h`;
  return `${Math.round(h / 24)}d`;
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface FunnelRow {
  id: string; name: string; type: SourceType; status: SourceStatus;
  in: number; clean: number | null; set: number; ran: number; closed: number;
  revenue: number; qualifiedPct: number | null;
}
export interface SlaRow { stage: string; help: string; target: number; n: number; median: number | null; onTime: number | null; lateOpen: number }
export interface PersonRow { name: string; a: number; b: number; c: number; extra: string }

export interface LeadReport {
  range: { start: string; end: string };
  source: string;
  totals: { in: number; set: number; ran: number; closed: number; closeRate: number | null; speedToLead: number | null; revenue: number };
  funnel: FunnelRow[];
  sla: SlaRow[];
  setters: PersonRow[];
  closers: PersonRow[];
  attention: {
    awaitingScrub: number; awaitingSetter: number; awaitingApproval: number;
    ranWithoutApproval: ProgramLead[]; selfGenMatches: ProgramLead[];
    pilot: Array<{ source: string; state: string; used: number; cap: number }>;
  };
  rows: ProgramLead[];
  dispositions: { view: DispositionSet; qtd: DispositionSet };
}

const pct = (a: number, b: number) => (b ? a / b : null);

export type CountBy = 'received' | 'updated';
export const LEAD_STATES: string[] = [...new Set(DATA.leads.map(l => l.state).filter(Boolean))].sort();

// Latest thing that happened to a lead (any timestamp), for "count by last update".
export function lastUpdate(l: ProgramLead): string {
  const ts = [l.received_at, l.scrubbed_at, l.assigned_at, l.first_call_at, l.approved_at, l.appt_set_at, l.appt_at, l.booked_at]
    .filter((x): x is string => !!x && new Date(x).getTime() <= Date.now()); // an upcoming appointment isn't an update yet
  return ts.reduce((m, x) => (x > m ? x : m), l.received_at);
}
const dayOf = (l: ProgramLead, by: CountBy) => (by === 'updated' ? lastUpdate(l) : l.received_at).slice(0, 10);
const scoped = (source: string, state: string) =>
  DATA.leads.filter(l => (source === 'all' || l.source === source) && (state === 'all' || l.state === state));

// ---------------------------------------------------------------------------
// Dispositions: where each lead ended up, for the view and quarter to date
// ---------------------------------------------------------------------------

export type Disposition = 'Scheduled' | 'Booked' | 'Interested' | 'Not interested' | 'Unqualified' | 'Other';
export const DISPOSITIONS: Array<{ id: Disposition; help: string }> = [
  { id: 'Booked', help: 'Closed: a deal was booked.' },
  { id: 'Scheduled', help: 'Appointment set and not run yet.' },
  { id: 'Interested', help: 'Ran and wants a follow up.' },
  { id: 'Not interested', help: 'Ran, said no.' },
  { id: 'Unqualified', help: 'Ran, but the closer marked them not qualified.' },
  { id: 'Other', help: 'Everything else: still being worked, no shows, cancels, scrub rejects and denied appointments.' },
];
export function dispositionOf(l: ProgramLead): Disposition {
  if (l.outcome === 'closed') return 'Booked';
  if (l.outcome === 'follow_up') return 'Interested';
  if (l.outcome === 'not_interested') return 'Not interested';
  if (l.outcome === 'not_qualified') return 'Unqualified';
  if (l.outcome === 'open' && l.appt_set_at) return 'Scheduled';
  return 'Other';
}

export interface DispositionSet {
  range: { start: string; end: string };
  total: number;
  counts: Record<Disposition, number>;
  apptRatio: number | null;  // leads with an appointment set / all leads
  closeRatio: number | null; // booked / ran
}

function dispositionSet(leads: ProgramLead[], range: { start: string; end: string }): DispositionSet {
  const counts = Object.fromEntries(DISPOSITIONS.map(d => [d.id, 0])) as Record<Disposition, number>;
  for (const l of leads) counts[dispositionOf(l)]++;
  const ranN = leads.filter(ran).length;
  return {
    range, total: leads.length, counts,
    apptRatio: pct(leads.filter(isSet).length, leads.length),
    closeRatio: pct(counts.Booked, ranN),
  };
}

export function buildLeadReport(
  range: { start: string; end: string },
  source: string,
  opts: { state?: string; by?: CountBy } = {},
): LeadReport {
  const state = opts.state ?? 'all';
  const by = opts.by ?? 'received';
  const all = scoped(source, state);
  const inRange = (l: ProgramLead, r: { start: string; end: string }) => { const d = dayOf(l, by); return d >= r.start && d <= r.end; };
  const inWin = all.filter(l => inRange(l, range));

  // Quarter to date: start of the quarter the view ends in, through the view's end (or today).
  const endDay = range.end > todayMT() ? todayMT() : range.end;
  const [qy, qm] = endDay.split('-').map(Number);
  const qStart = `${qy}-${String(Math.floor((qm - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
  const qtdRange = { start: qStart, end: endDay };
  const dispositions = {
    view: dispositionSet(inWin, range),
    qtd: dispositionSet(all.filter(l => inRange(l, qtdRange)), qtdRange),
  };
  const nowMs = Date.now();
  const late = (from: string | null, target: number) => !!from && (nowMs - new Date(from).getTime()) / 3_600_000 > target;

  const funnel: FunnelRow[] = LEAD_SOURCES.filter(s => source === 'all' || s.id === source).map(s => {
    const ls = inWin.filter(l => l.source === s.id);
    const ranLs = ls.filter(ran);
    const q = ls.filter(l => l.qualified != null);
    return {
      id: s.id, name: s.name, type: s.type, status: s.status,
      in: ls.length,
      clean: s.type === 'lead' ? ls.filter(l => l.scrub_result === 'clean').length
        : s.requires_approval ? ls.filter(l => l.approval === 'approved').length : null,
      set: ls.filter(isSet).length,
      ran: ranLs.length,
      closed: ls.filter(l => l.outcome === 'closed').length,
      revenue: ls.reduce((t, l) => t + (l.revenue ?? 0), 0),
      qualifiedPct: pct(q.filter(l => l.qualified).length, q.length),
    };
  });

  const web = inWin.filter(l => srcOf(l.source)?.type === 'lead');
  const appr = inWin.filter(l => srcOf(l.source)?.requires_approval);
  const stage = (label: string, help: string, target: number, pool: ProgramLead[], from: (l: ProgramLead) => string | null, to: (l: ProgramLead) => string | null, eligible: (l: ProgramLead) => boolean): SlaRow => {
    const done = pool.filter(l => from(l) && to(l)).map(l => hrs(from(l), to(l))!);
    const open = pool.filter(l => eligible(l) && from(l) && !to(l) && late(from(l), target)).length;
    return { stage: label, help, target, n: done.length, median: median(done), onTime: pct(done.filter(h => h <= target).length, done.length), lateOpen: open };
  };
  const sla: SlaRow[] = [];
  if (web.length) {
    sla.push(
      stage('Scrub', 'Website form received to Marketing scrub done.', SLA.scrub, web, l => l.received_at, l => l.scrubbed_at, () => true),
      stage('Assign', 'Clean lead to assigned to a setter (GCS).', SLA.assign, web.filter(l => l.scrub_result === 'clean'), l => l.scrubbed_at, l => l.assigned_at, () => true),
      stage('Speed to lead', 'Assigned to the setter\'s first call.', SLA.first_call, web, l => l.assigned_at, l => l.first_call_at, () => true),
      stage('Appt set', 'Lead received to appointment set.', SLA.appt_set, web.filter(l => l.scrub_result === 'clean'), l => l.received_at, l => l.appt_set_at, l => !!l.first_call_at && l.outcome === 'open'),
    );
  }
  if (appr.length) {
    sla.push(stage('Approval', 'Ashborn appointment received to approved or denied (KKL or GCS).', SLA.approval, appr, l => l.received_at, l => l.approved_at, l => l.approval === 'pending'));
  }

  const setterMap = new Map<string, ProgramLead[]>();
  for (const l of inWin) if (l.setter) setterMap.set(l.setter, [...(setterMap.get(l.setter) ?? []), l]);
  const setters: PersonRow[] = [...setterMap.entries()].map(([name, ls]) => ({
    name, a: ls.length, b: ls.filter(l => l.first_call_at).length, c: ls.filter(isSet).length,
    extra: fmtHours(median(ls.map(l => hrs(l.assigned_at, l.first_call_at)).filter((h): h is number => h != null))),
  })).sort((x, y) => y.c - x.c || y.a - x.a);

  const closerMap = new Map<string, ProgramLead[]>();
  for (const l of inWin) if (l.closer) closerMap.set(l.closer, [...(closerMap.get(l.closer) ?? []), l]);
  const closers: PersonRow[] = [...closerMap.entries()].map(([name, ls]) => ({
    name, a: ls.filter(l => l.appt_at).length, b: ls.filter(ran).length, c: ls.filter(l => l.outcome === 'closed').length,
    extra: ls.filter(l => l.outcome === 'no_show').length.toString(),
  })).sort((x, y) => y.c - x.c || y.b - x.b);

  // Attention is about right now, not the window.
  const pilot = LEAD_SOURCES.filter(s => source === 'all' || s.id === source).flatMap(s => s.pilot_caps.map(c => ({
    source: s.name, state: c.state, cap: c.cap,
    used: DATA.leads.filter(l => l.source === s.id && l.state === c.state && l.approval !== 'denied').length,
  })));

  const ranCount = inWin.filter(ran).length;
  const closedCount = inWin.filter(l => l.outcome === 'closed').length;
  return {
    range, source,
    totals: {
      in: inWin.length, set: inWin.filter(isSet).length, ran: ranCount, closed: closedCount,
      closeRate: pct(closedCount, ranCount),
      speedToLead: median(web.map(l => hrs(l.assigned_at, l.first_call_at)).filter((h): h is number => h != null)),
      revenue: inWin.reduce((t, l) => t + (l.revenue ?? 0), 0),
    },
    funnel, sla, setters, closers,
    attention: {
      awaitingScrub: all.filter(l => stageOf(l) === 'Awaiting scrub').length,
      awaitingSetter: all.filter(l => stageOf(l) === 'Awaiting setter').length,
      awaitingApproval: all.filter(l => stageOf(l) === 'Awaiting approval').length,
      ranWithoutApproval: all.filter(l => srcOf(l.source)?.requires_approval && l.approval !== 'approved' && l.appt_at),
      selfGenMatches: all.filter(l => l.self_gen_match_deal_id),
      pilot,
    },
    rows: [...inWin].sort((a, b) => b.received_at.localeCompare(a.received_at)),
    dispositions,
  };
}
