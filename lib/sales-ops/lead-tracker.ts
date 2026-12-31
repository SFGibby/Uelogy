// Lead page, S8 v2 logic (SFG_Lead_Page_S8v2_logic_2026-12-22.md).
// Data lives in lead-tracker-data.json, built by scripts/merdeka-campaigns-to-lead-tracker.py
// and loaded by scripts/load-lead-tracker.py. No customer names, phones or e-mails are stored.
//
// Programs (was "campaigns") are lead sources, appointment sources or both. Every lead has a
// lead_source and an appt_source (the setter, a group). Every count is a cohort: the leads whose
// count-by day falls in the view, then how far each one got by today. Rejected is tested first;
// every later test only sees rows that are not rejected.

import RAW from './lead-tracker-data.json';
import MANUAL from './lead-tracker-manual.json';
import { todayMT } from './windows';
import { isMock } from './is-mock';
import { BOOKED_BY_LEAD } from './organic-bookings';

export type ProgramRole = 'lead' | 'appointment' | 'both';
export type ProgramStatus = 'live' | 'pilot' | 'setup' | 'paused';
export type ScrubResult = 'clean' | 'duplicate' | 'bot' | 'bad_info';
export type Outcome = 'open' | 'no_show' | 'cancelled' | 'not_qualified' | 'not_interested' | 'follow_up' | 'closed';
export type DqReason = 'unserviceable_area' | 'wrong_number' | 'not_real_number' | 'other' | 'no_address' | 'no_contact' | 'ty_unqualified';

export interface Program {
  id: string;
  code: string;
  name: string;
  role: ProgramRole;
  status: ProgramStatus;
  contact: string | null;
  routing: string;
}

export interface ProgramLead {
  lead_id: string;
  lead_source: string;
  appt_source: string | null;
  received_at: string;
  state: string | null;
  scrub_result: ScrubResult | null;
  scrubbed_at: string | null;
  first_call_at: string | null;
  call_attempts: number;
  /** Who works the lead: a person for In-house leads, the group name for Cobalt, Guiding Light and Ashborn. */
  setter?: string | null;
  manual_note?: string;
  /** Latest Merdeka lead status, for website leads. */
  merdeka_status?: string | null;
  /** Website handoff check (Merdeka -> Ty -> Enzy), from the handoff-check workbook. */
  handoff?: Handoff;
  appt_set_at: string | null;
  appt_at: string | null;
  /** Last time anyone changed the lead in Merdeka ("Lead Updated At"). Merdeka leads only. */
  last_touch_at?: string | null;
  closer: string | null;
  outcome: Outcome;
  qualified: boolean | null;
  booked_at: string | null;
  dq_reason: DqReason | null;
  pnb_reason: string | null;
}

export interface Handoff {
  on_ty: boolean; dropped: boolean; merdeka_status: string | null; enzy: 'yes' | 'no' | 'phone_only';
  enzy_at: string | null; enzy_status: string | null; appt_at: string | null; checked: string;
  /** Row on the check workbook's Lead reconciliation tab, so the lead can be found without a name here. */
  row?: number;
}
interface LeadData { generated: string; sources: Program[]; leads: ProgramLead[]; handoff_check?: string }

/** First day Arbor leads count. */
export const ARBOR_START = '2026-12-01';
// Copies, never the imported JSON itself: a module reload must not add the hand-entered
// leads twice or stack booked overrides on shared objects.
const RAW_DATA = RAW as unknown as LeadData;
const DATA: LeadData = {
  ...RAW_DATA,
  // Hand-entered leads (lead-tracker-manual.json) that the exports don't have yet.
  leads: [...RAW_DATA.leads, ...((MANUAL as unknown as { leads: ProgramLead[] }).leads)]
    // Arbor counts from Dec 1, 2026, when we started paying for it (Sam 2026-12-29).
    .filter(l => l.lead_source !== 'arbor' || l.received_at.slice(0, 10) >= ARBOR_START)
    .map(l => ({ ...l })),
};
// An organic lead that later booked a deal in Merdeka (organic-bookings.json) is booked,
// whatever its last disposition said.
for (const l of DATA.leads) {
  const b = BOOKED_BY_LEAD.get(l.lead_id.split('-')[1]);
  if (!b) continue;
  l.outcome = 'closed';
  l.booked_at = `${b.booked_date}T12:00:00-07:00`;
  l.closer = l.closer ?? b.rep;
}
// Closers Sam assigned that the exports don't carry yet (lead-tracker-manual.json "closers").
const CLOSERS = ((MANUAL as unknown as { closers?: Record<string, string> }).closers) ?? {};
for (const l of DATA.leads) if (CLOSERS[l.lead_id]) l.closer = CLOSERS[l.lead_id];
// Ty's appointments by state (e.g. all CA goes to Cobalt), unless the lead already has a closer.
const CLOSER_BY_STATE = ((MANUAL as unknown as { closer_by_state?: Record<string, string> }).closer_by_state) ?? {};
for (const l of DATA.leads) {
  if (!l.closer && l.setter === 'Tyw' && l.appt_set_at && l.state && CLOSER_BY_STATE[l.state]) l.closer = CLOSER_BY_STATE[l.state];
}
export const PROGRAMS = DATA.sources;

// QC (replaces "scrub", Kapil 2026-12-28): the check a lead passes before anyone works it.
// Website, Aged and PNB leads are QC'd by our scrub before they are handed out. Arbor and
// Ashborn send leads and appointments that are already QC'd on their side.
export const QC_BY: Record<string, string> = {
  organic: 'Our scrub, before the lead is assigned',
  historic: 'Our scrub, before the list went out',
  pnb: 'Our scrub, before the list went out',
  arbor: 'Arbor, before it reaches us',
  ashborn: 'Ashborn, before it reaches us',
};
export const qcBy = (id: string) => QC_BY[id] ?? 'Comes with the lead source';
export const LEAD_SOURCES = PROGRAMS.filter(p => p.role !== 'appointment');
export const APPT_SOURCES = PROGRAMS.filter(p => p.role !== 'lead');
export const LEAD_DATA_NOTE = DATA.generated;
export const IS_MOCK = isMock(DATA.generated);
export const NOT_ASSIGNED = 'not_assigned';
// A lead with no state (or one we can't be sure of) is Undetermined, never guessed.
export const UNDETERMINED = 'undetermined';
export const stateKey = (l: ProgramLead) => l.state ?? UNDETERMINED;
export const stateName = (id: string) => (id === UNDETERMINED ? 'Undetermined' : id);
const byCount = (a: [string, number], b: [string, number]) =>
  (a[0] === UNDETERMINED ? 1 : 0) - (b[0] === UNDETERMINED ? 1 : 0) || b[1] - a[1] || a[0].localeCompare(b[0]);
/** Every state on file, most leads first, Undetermined last. For the State filter. */
export const LEAD_STATES = [...DATA.leads.reduce((m, l) => m.set(stateKey(l), (m.get(stateKey(l)) ?? 0) + 1), new Map<string, number>())]
  .sort(byCount).map(([code, leads]) => ({ code, leads }));
export interface LeadFilter { leadSource?: string; apptSource?: string; state?: string; by?: CountBy }
const matches = (l: ProgramLead, o: LeadFilter) =>
  (!o.leadSource || o.leadSource === 'all' || l.lead_source === o.leadSource)
  && (!o.apptSource || o.apptSource === 'all' || apptKey(l) === o.apptSource)
  && (!o.state || o.state === 'all' || stateKey(l) === o.state);
export const programName = (id: string | null) =>
  id == null || id === NOT_ASSIGNED ? 'Not assigned' : PROGRAMS.find(p => p.id === id)?.name ?? id;

// ---------------------------------------------------------------------------
// Definitions (spec §5). Days are Denver days.
// ---------------------------------------------------------------------------

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : null);
const PITCH_OUTCOMES: Outcome[] = ['not_qualified', 'not_interested', 'follow_up', 'closed'];

/** Failed QC: duplicate, bot or bad info. Counts in In only. */
export const isRejected = (l: ProgramLead) => l.scrub_result === 'duplicate' || l.scrub_result === 'bot' || l.scrub_result === 'bad_info';
export const isClean = (l: ProgramLead) => !isRejected(l);
/** Has a booked date. booked_at wins over outcome. */
export const isBooked = (l: ProgramLead) => isClean(l) && !!l.booked_at;
/** Appointment held and pitched. A booking counts as pitched. */
export const isPitched = (l: ProgramLead, today = todayMT()) =>
  isBooked(l) || (isClean(l) && !!l.appt_at && day(l.appt_at)! <= today && PITCH_OUTCOMES.includes(l.outcome));
/** Appointment set. Every pitched lead counts as set. */
export const isSet = (l: ProgramLead, today = todayMT()) => isClean(l) && (!!l.appt_set_at || isPitched(l, today));
export const isUnqualified = (l: ProgramLead) => isClean(l) && !isBooked(l) && l.outcome === 'not_qualified';

const pct = (a: number, b: number) => (b ? a / b : null);

// Latest stamp on or before today, for "count by last update".
export function lastUpdate(l: ProgramLead, today = todayMT()): string {
  return [l.received_at, l.scrubbed_at, l.first_call_at, l.appt_set_at, l.appt_at, l.booked_at]
    .map(day).filter((d): d is string => !!d && d <= today)
    .reduce((m, d) => (d > m ? d : m), day(l.received_at)!);
}
export type CountBy = 'received' | 'updated';
const countDay = (l: ProgramLead, by: CountBy) => (by === 'updated' ? lastUpdate(l) : day(l.received_at)!);

// ---------------------------------------------------------------------------
// Dispositions (where every lead lands; the six always add up to In)
// ---------------------------------------------------------------------------

export type Disposition = 'Booked' | 'Scheduled' | 'Interested' | 'Not interested' | 'Unqualified' | 'Other';
export const DISPOSITIONS: Array<{ id: Disposition; label: string; help: string }> = [
  { id: 'Booked', label: 'Booked', help: 'Has a booked date.' },
  { id: 'Scheduled', label: 'Scheduled', help: 'Appointment set, no result yet.' },
  { id: 'Interested', label: 'Interested', help: 'Wants a follow-up.' },
  { id: 'Not interested', label: 'Not interested', help: 'Said no.' },
  { id: 'Unqualified', label: 'DQ', help: 'Spam, no workable address or contact info, or unqualified.' },
  { id: 'Other', label: 'Other', help: 'No-shows, cancels, no appointment yet, and closed with no booking date.' },
];
export function dispositionOf(l: ProgramLead): Disposition {
  if (isRejected(l)) return 'Unqualified';
  if (isBooked(l)) return 'Booked';
  if (l.outcome === 'follow_up') return 'Interested';
  if (l.outcome === 'not_interested') return 'Not interested';
  if (l.outcome === 'not_qualified') return 'Unqualified';
  if (l.outcome === 'open' && l.appt_set_at) return 'Scheduled';
  return 'Other';
}

/** Every DQ reason. Failed QC (spam, duplicate, bad info) is a DQ reason too. */
export const DQ_REASONS: Array<{ id: string; label: string }> = [
  { id: 'no_address', label: 'No address' },
  { id: 'no_contact', label: 'No contact' },
  { id: 'ty_unqualified', label: 'DQ by Ty' },
  { id: 'qc_bot', label: 'Spam' },
  { id: 'qc_duplicate', label: 'Duplicate' },
  { id: 'qc_bad_info', label: 'Bad info' },
  { id: 'unserviceable_area', label: 'Out of area' },
  { id: 'wrong_number', label: 'Wrong number' },
  { id: 'not_real_number', label: 'Fake number' },
  { id: 'other', label: 'Other' },
  { id: 'none', label: 'Not noted' },
];
/** Why a lead is DQ (a DQ_REASONS id), or null. A lead with an appointment is never DQ. */
export function dqKind(l: ProgramLead, today = todayMT()): string | null {
  if (isRejected(l)) return `qc_${l.scrub_result}`;
  if (isSet(l, today) || isBooked(l)) return null;
  if (l.outcome === 'not_qualified') return l.dq_reason ?? 'none';
  return null;
}
export const isDq = (l: ProgramLead, today = todayMT()) => dqKind(l, today) !== null;
export const dqLabel = (id: string) => DQ_REASONS.find(r => r.id === id)?.label ?? id;

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface StageCounts {
  dq: number;
  in: number; rejected: number; clean: number; set: number; pitched: number; pnb: number;
  booked: number; unqualified: number; qualifiedYes: number; qualifiedNo: number;
  setRate: number | null; bookRate: number | null; qualifiedRate: number | null;
}
export interface SourceRow extends StageCounts { id: string; name: string; code: string | null; status: ProgramStatus | null }
export interface DispositionRow { id: string; name: string; total: number; counts: Record<Disposition, number>; apptRatio: number | null; bookRatio: number | null }
export interface DqRow { id: string; name: string; total: number; counts: Record<string, number> }
export interface PnbRow { id: string; name: string; total: number; counts: Record<string, number> }
export interface CloserRow { name: string; appts: number; pitched: number; booked: number; bookRate: number | null; noShows: number }
export type Range = { start: string; end: string };

export interface LeadReport {
  range: Range; qtdRange: Range;
  totals: StageCounts;
  byLead: SourceRow[]; byAppt: SourceRow[]; byState: SourceRow[];
  grid: { lead: SourceRow[]; appt: string[]; cells: Record<string, { set: number; booked: number }> };
  dispositions: Record<'view' | 'qtd', { all: DispositionRow; byLead: DispositionRow[]; byAppt: DispositionRow[] }>;
  dq: Record<'view' | 'qtd', { all: DqRow; byLead: DqRow[]; byAppt: DqRow[] }>;
  pnb: { reasons: string[]; all: PnbRow; byLead: PnbRow[]; byAppt: PnbRow[] };
  closers: CloserRow[];
  attention: { awaitingScrub: number; awaitingCall: number; pastNoResult: number };
}

export function stageCounts(ls: ProgramLead[], today = todayMT()): StageCounts {
  const clean = ls.filter(isClean);
  const set = clean.filter(l => isSet(l, today)).length;
  const pitched = clean.filter(l => isPitched(l, today)).length;
  const booked = clean.filter(isBooked).length;
  const qy = clean.filter(l => l.qualified === true).length;
  const qn = clean.filter(l => l.qualified === false).length;
  return {
    dq: ls.filter(l => isDq(l, today)).length,
    in: ls.length, rejected: ls.length - clean.length, clean: clean.length, set, pitched,
    pnb: clean.filter(l => isPitched(l, today) && !isBooked(l)).length,
    booked, unqualified: clean.filter(isUnqualified).length, qualifiedYes: qy, qualifiedNo: qn,
    setRate: pct(set, ls.length), bookRate: pct(booked, pitched), qualifiedRate: pct(qy, qy + qn),
  };
}

const apptKey = (l: ProgramLead) => l.appt_source ?? NOT_ASSIGNED;

function dispRow(id: string, name: string, ls: ProgramLead[], today: string): DispositionRow {
  const counts = Object.fromEntries(DISPOSITIONS.map(d => [d.id, 0])) as Record<Disposition, number>;
  for (const l of ls) counts[dispositionOf(l)]++;
  const s = stageCounts(ls, today);
  return { id, name, total: ls.length, counts, apptRatio: s.setRate, bookRatio: s.bookRate };
}
function dqRow(id: string, name: string, ls: ProgramLead[], today = todayMT()): DqRow {
  const counts: Record<string, number> = Object.fromEntries(DQ_REASONS.map(r => [r.id, 0]));
  let total = 0;
  for (const l of ls) { const k = dqKind(l, today); if (k) { counts[k] = (counts[k] ?? 0) + 1; total++; } }
  return { id, name, total, counts };
}
function pnbRow(id: string, name: string, ls: ProgramLead[], today: string): PnbRow {
  const p = ls.filter(l => isPitched(l, today) && !isBooked(l));
  const counts: Record<string, number> = {};
  for (const l of p) if (l.pnb_reason) counts[l.pnb_reason] = (counts[l.pnb_reason] ?? 0) + 1;
  return { id, name, total: p.length, counts };
}

export function buildLeadReport(
  range: Range,
  opts: LeadFilter = {},
): LeadReport {
  const today = todayMT();
  const by = opts.by ?? 'received';
  const ls = opts.leadSource ?? 'all';
  const as = opts.apptSource ?? 'all';
  const all = DATA.leads.filter(l => matches(l, opts));
  const inRange = (l: ProgramLead, r: Range) => { const d = countDay(l, by); return d >= r.start && d <= r.end; };
  const inWin = all.filter(l => inRange(l, range));

  // Quarter to date: calendar quarter the view ends in, through the view's end (or today).
  const endDay = range.end > today ? today : range.end;
  const [qy, qm] = endDay.split('-').map(Number);
  const qtdRange = { start: `${qy}-${String(Math.floor((qm - 1) / 3) * 3 + 1).padStart(2, '0')}-01`, end: endDay };
  const inQtd = all.filter(l => inRange(l, qtdRange));

  const leadIds = LEAD_SOURCES.filter(p => ls === 'all' || p.id === ls).map(p => p.id);
  const apptIds = [...APPT_SOURCES.filter(p => as === 'all' || p.id === as).map(p => p.id)];
  if ((as === 'all' || as === NOT_ASSIGNED) && all.some(l => !l.appt_source)) apptIds.push(NOT_ASSIGNED);
  const prog = (id: string) => PROGRAMS.find(p => p.id === id);
  const srcRow = (id: string, rows: ProgramLead[]): SourceRow =>
    ({ id, name: programName(id), code: prog(id)?.code ?? null, status: prog(id)?.status ?? null, ...stageCounts(rows, today) });

  const byLead = leadIds.map(id => srcRow(id, inWin.filter(l => l.lead_source === id)));
  const byAppt = apptIds.map(id => srcRow(id, inWin.filter(l => apptKey(l) === id)));
  const stateIds = [...new Set(inWin.map(stateKey))];
  const byState = stateIds
    .map(id => ({ ...srcRow(id, inWin.filter(l => stateKey(l) === id)), name: stateName(id), code: null, status: null }))
    .sort((a, b) => byCount([a.id, a.in], [b.id, b.in]));
  const cells: Record<string, { set: number; booked: number }> = {};
  for (const l of inWin) {
    const k = `${l.lead_source}|${apptKey(l)}`;
    const c = (cells[k] ??= { set: 0, booked: 0 });
    if (isSet(l, today)) c.set++;
    if (isBooked(l)) c.booked++;
  }

  const sets = (rows: ProgramLead[]) => ({
    all: dispRow('all', 'All', rows, today),
    byLead: leadIds.map(id => dispRow(id, programName(id), rows.filter(l => l.lead_source === id), today)),
    byAppt: apptIds.map(id => dispRow(id, programName(id), rows.filter(l => apptKey(l) === id), today)),
  });
  const dqs = (rows: ProgramLead[]) => ({
    all: dqRow('all', 'All', rows),
    byLead: leadIds.map(id => dqRow(id, programName(id), rows.filter(l => l.lead_source === id))),
    byAppt: apptIds.map(id => dqRow(id, programName(id), rows.filter(l => apptKey(l) === id))),
  });
  const pnbReasons = [...new Set(all.map(l => l.pnb_reason).filter((x): x is string => !!x))].sort();

  const closerMap = new Map<string, ProgramLead[]>();
  for (const l of inWin) if (l.closer && isClean(l)) closerMap.set(l.closer, [...(closerMap.get(l.closer) ?? []), l]);
  const closers: CloserRow[] = [...closerMap.entries()].map(([name, rows]) => {
    const pitched = rows.filter(l => isPitched(l, today)).length;
    const booked = rows.filter(isBooked).length;
    return { name, appts: rows.filter(l => l.appt_at).length, pitched, booked, bookRate: pct(booked, pitched), noShows: rows.filter(l => l.outcome === 'no_show').length };
  }).filter(c => c.appts || c.pitched || c.booked || c.noShows) // a closer only assigned to open leads has nothing to show yet
    .sort((x, y) => y.booked - x.booked || y.pitched - x.pitched || x.name.localeCompare(y.name));

  // Needs attention is about right now, across all dates.
  const open = (l: ProgramLead) => isClean(l) && !isBooked(l) && l.outcome === 'open';
  const since30 = addDay(today, -29);
  const recent = all.filter(l => day(l.received_at)! >= since30 || (!!l.appt_at && day(l.appt_at)! >= since30));
  return {
    range, qtdRange,
    totals: stageCounts(inWin, today),
    byLead, byAppt, byState,
    grid: { lead: byLead, appt: apptIds, cells },
    dispositions: { view: sets(inWin), qtd: sets(inQtd) },
    dq: { view: dqs(inWin), qtd: dqs(inQtd) },
    pnb: {
      reasons: pnbReasons,
      all: pnbRow('all', 'All', inWin, today),
      byLead: leadIds.map(id => pnbRow(id, programName(id), inWin.filter(l => l.lead_source === id), today)),
      byAppt: apptIds.map(id => pnbRow(id, programName(id), inWin.filter(l => apptKey(l) === id), today)),
    },
    closers,
    attention: {
      // Last 30 days only (Sam 2026-12-28): older leads are history, not something to act on.
      awaitingScrub: recent.filter(l => !l.scrubbed_at && !l.scrub_result).length,
      awaitingCall: recent.filter(l => open(l) && !l.first_call_at && !l.call_attempts && !l.appt_set_at).length,
      pastNoResult: recent.filter(l => open(l) && !!l.appt_at && day(l.appt_at)! < today && day(l.appt_at)! >= since30).length,
    },
  };
}

// ---------------------------------------------------------------------------
// Drill: the leads behind one number on the page (?drill=metric.dim.id.scope)
// ---------------------------------------------------------------------------

export interface Drill { metric: string; dim: 'all' | 'lead' | 'appt' | 'closer' | 'state' | 'rep'; id: string; scope: 'view' | 'qtd' }
/** Drill metric for one PNB reason ('' = not noted). Dots are escaped so the drill key still splits on '.'. */
export const pnbReasonMetric = (reason: string) => `pnbr:${encodeURIComponent(reason).replace(/\./g, '%2E')}`;
export const drillKey = (d: Drill) => [d.metric, d.dim, d.id, d.scope].join('.');
export function parseDrill(s: string | undefined): Drill | null {
  const [metric, dim, id, scope] = (s ?? '').split('.');
  if (!metric || !['all', 'lead', 'appt', 'closer', 'state', 'rep'].includes(dim) || !id) return null;
  return { metric, dim: dim as Drill['dim'], id, scope: scope === 'qtd' ? 'qtd' : 'view' };
}
const STAGE_LABEL: Record<string, string> = {
  'ho:in': 'In', 'ho:ni': 'Not interested', 'ho:dq': 'DQ', 'ho:calling': 'Calling', 'ho:set': 'Appointment set',
  in: 'In', clean: 'Passed QC', set: 'Appointment set', pitched: 'Pitched', pnb: 'PNB', booked: 'Booked', rejected: 'DQ', dqall: 'DQ',
  appts: 'Appointments', noshow: 'No shows', open: 'Still open',
};
export function drillTitle(d: Drill): string {
  const [kind, val] = d.metric.split(':');
  const what = kind === 'ho' ? STAGE_LABEL[d.metric] : kind === 'disp' ? val : kind === 'dq' ? `DQ: ${dqLabel(val)}` : kind === 'pnbr' ? `PNB: ${val ? decodeURIComponent(val) : 'Not noted'}` : STAGE_LABEL[kind] ?? kind;
  const who = d.dim === 'all' ? 'All leads' : d.dim === 'closer' || d.dim === 'rep' ? d.id : d.dim === 'state' ? stateName(d.id) : programName(d.id);
  return `${what} · ${who}`;
}
export interface DrillLead {
  id: string; leadSource: string; apptSource: string; rep: string; received: string; setDay: string | null; apptDay: string | null;
  disposition: Disposition; closer: string | null; booked: string | null; state: string | null; reason: string | null;
  setter: string | null; status: string | null; row: number | null;
  /** Full appointment time when the source gives one (Ashborn, Enzy handoff), else null. */
  apptAt: string | null; lastTouch: string | null;
}

export function drillLeads(range: Range, opts: LeadFilter, d: Drill): DrillLead[] {
  const today = todayMT();
  const by = opts.by ?? 'received';
  const endDay = range.end > today ? today : range.end;
  const [qy, qm] = endDay.split('-').map(Number);
  const r = d.scope === 'qtd' ? { start: `${qy}-${String(Math.floor((qm - 1) / 3) * 3 + 1).padStart(2, '0')}-01`, end: endDay } : range;
  const [kind, val] = d.metric.split(':');
  const test: (l: ProgramLead) => boolean = {
    in: () => true, clean: isClean, set: (l: ProgramLead) => isSet(l, today), pitched: (l: ProgramLead) => isPitched(l, today),
    pnb: (l: ProgramLead) => isPitched(l, today) && !isBooked(l), booked: isBooked, rejected: isRejected,
    appts: (l: ProgramLead) => !!l.appt_at, noshow: (l: ProgramLead) => l.outcome === 'no_show',
    open: (l: ProgramLead) => isClean(l) && !isBooked(l) && l.outcome === 'open',
    ho: (l: ProgramLead) => val === 'in' || handoffBucket(l, today) === val,
    disp: (l: ProgramLead) => dispositionOf(l) === val,
    pnbr: (l: ProgramLead) => isPitched(l, today) && !isBooked(l) && (val ? l.pnb_reason === decodeURIComponent(val) : !l.pnb_reason),
    dq: (l: ProgramLead) => dqKind(l, today) === val, dqall: (l: ProgramLead) => isDq(l, today),
  }[kind] ?? (() => false);
  return DATA.leads
    .filter(l => matches(l, opts))
    .filter(l => { const c = countDay(l, kind === 'ho' ? 'received' : by); return c >= r.start && c <= r.end; })
    .filter(l => d.dim === 'all' || (d.dim === 'lead' && l.lead_source === d.id) || (d.dim === 'appt' && apptKey(l) === d.id)
      || (d.dim === 'closer' && l.closer === d.id && isClean(l)) || (d.dim === 'state' && stateKey(l) === d.id)
      || (d.dim === 'rep' && assignee(l) === d.id))
    .filter(test)
    .map(l => ({
      id: l.lead_id, leadSource: programName(l.lead_source), apptSource: programName(apptKey(l)), rep: assignee(l),
      received: day(l.received_at)!, setDay: day(l.appt_set_at), apptDay: day(l.appt_at),
      disposition: dispositionOf(l), closer: l.closer, booked: day(l.booked_at), state: stateName(stateKey(l)),
      setter: l.setter ?? null, status: l.merdeka_status ?? null, row: l.handoff?.row ?? null,
      apptAt: l.appt_at && !l.appt_at.includes('T12:00:00') ? l.appt_at : null, lastTouch: day(l.last_touch_at ?? null),
      reason: kind === 'ho' ? (websiteDqReason(l, today) ?? (isSet(l, today) ? null : callingStatus(l))) : l.manual_note ? l.manual_note : isRejected(l) ? `Failed QC: ${l.scrub_result}` : l.dq_reason ? DQ_REASONS.find(x => x.id === l.dq_reason)?.label ?? l.dq_reason : l.pnb_reason,
    }))
    .sort((a, b) => b.received.localeCompare(a.received));
}

// ---------------------------------------------------------------------------
// One source up close (?src=lead.organic): its numbers in the view, and how each
// person it was handed to is doing with it. Website leads are worked by our own reps,
// so this is where you see who has them and what happened to the appointments.
// ---------------------------------------------------------------------------

export const NO_REP = 'No closer yet';
/** The lead's closer, or NO_REP until one is assigned. */
export function assignee(l: ProgramLead): string {
  return l.closer || NO_REP;
}
export interface RepProgress {
  name: string; leads: number; qcFailed: number; contacted: number; set: number; upcoming: number; sat: number;
  noShows: number; booked: number; open: number; nextAppt: string | null; lastUpdate: string; setRate: number | null; bookRate: number | null;
}
export interface SourceDetail { dim: 'lead' | 'appt'; id: string; name: string; qc: string; totals: StageCounts; reps: RepProgress[]; manual: number }

export function parseSrc(s: string | undefined): { dim: 'lead' | 'appt'; id: string } | null {
  const [dim, id] = (s ?? '').split('.');
  if ((dim !== 'lead' && dim !== 'appt') || !id) return null;
  if (dim === 'lead' && !LEAD_SOURCES.some(p => p.id === id)) return null;
  if (dim === 'appt' && !APPT_SOURCES.some(p => p.id === id) && id !== NOT_ASSIGNED) return null;
  return { dim, id };
}

export function sourceDetail(range: Range, opts: LeadFilter, src: { dim: 'lead' | 'appt'; id: string }): SourceDetail {
  const today = todayMT();
  const by = opts.by ?? 'received';
  const rows = DATA.leads
    .filter(l => matches(l, opts))
    .filter(l => (src.dim === 'lead' ? l.lead_source === src.id : apptKey(l) === src.id))
    .filter(l => { const d = countDay(l, by); return d >= range.start && d <= range.end; });
  const groups = new Map<string, ProgramLead[]>();
  for (const l of rows) groups.set(assignee(l), [...(groups.get(assignee(l)) ?? []), l]);
  const reps = [...groups.entries()].map(([name, ls]): RepProgress => {
    const clean = ls.filter(isClean);
    const set = clean.filter(l => isSet(l, today)).length;
    const sat = clean.filter(l => isPitched(l, today)).length;
    const booked = clean.filter(isBooked).length;
    const next = clean.map(l => day(l.appt_at)).filter((d): d is string => !!d && d >= today && !clean.find(x => day(x.appt_at) === d && isPitched(x, today))).sort()[0] ?? null;
    return {
      name, leads: ls.length, qcFailed: ls.length - clean.length,
      contacted: clean.filter(l => !!l.first_call_at || l.call_attempts > 0 || !!l.appt_set_at).length,
      set, upcoming: clean.filter(l => !!l.appt_at && day(l.appt_at)! >= today && l.outcome === 'open' && !isBooked(l)).length,
      sat, noShows: clean.filter(l => l.outcome === 'no_show').length, booked,
      open: clean.filter(l => !isBooked(l) && l.outcome === 'open').length,
      nextAppt: next, lastUpdate: ls.map(l => lastUpdate(l, today)).sort().at(-1)!,
      setRate: pct(set, ls.length), bookRate: pct(booked, sat),
    };
  }).sort((a, b) => (a.name === NO_REP ? 1 : 0) - (b.name === NO_REP ? 1 : 0) || b.leads - a.leads || a.name.localeCompare(b.name));
  return { ...src, name: programName(src.id), qc: qcBy(src.id), totals: stageCounts(rows, today), reps, manual: rows.filter(l => l.manual_note).length };
}

// ---------------------------------------------------------------------------
// Intake: every lead counted the day it came in, whatever the source, before
// QC. One row per lead source, one column per day (per week on long views).
// ---------------------------------------------------------------------------

export interface IntakeRow { id: string; name: string; cells: number[]; total: number; dq: number; ni: number; calling: number; set: number }
export interface Intake { cols: { key: string; label: string }[]; rows: IntakeRow[]; total: IntakeRow }

const addDay = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Sunday that starts the Sun-Sat sales week.
const monOf = (iso: string) => addDay(iso, -new Date(iso + 'T12:00:00Z').getUTCDay());
const short = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });

export function intake(range: Range, opts: LeadFilter, today = todayMT()): Intake {
  const end = range.end < today ? range.end : today;
  const span = (Date.parse(range.end) - Date.parse(range.start)) / 864e5;
  const unit = span < 10 ? 'day' : span < 45 ? 'week' : 'month';
  const keyOf = (d: string) => (unit === 'day' ? d : unit === 'week' ? monOf(d) : d.slice(0, 7));
  const cols: Intake['cols'] = [];
  if (unit === 'day') for (let d = range.start; d <= end; d = addDay(d, 1)) cols.push({ key: d, label: short(d, { weekday: 'short', month: 'numeric', day: 'numeric' }) });
  else if (unit === 'week') for (let w = monOf(range.start); w <= end; w = addDay(w, 7)) cols.push({ key: w, label: `Wk of ${short(w < range.start ? range.start : w, { month: 'short', day: 'numeric' })}` });
  else for (let m = range.start.slice(0, 7); m <= end.slice(0, 7); m = addDay(`${m}-28`, 7).slice(0, 7)) cols.push({ key: m, label: short(`${m}-15`, { month: 'short' }) });
  const ls = DATA.leads.filter(l => matches(l, opts)).filter(l => { const d = day(l.received_at)!; return d >= range.start && d <= end; });
  const row = (id: string, name: string, xs: ProgramLead[]): IntakeRow => {
    const cells = cols.map(() => 0);
    for (const l of xs) { const d = day(l.received_at)!; const i = cols.findIndex(c => c.key === keyOf(d)); if (i >= 0) cells[i]++; }
    const b = xs.map(l => handoffBucket(l, today));
    const n = (k: HandoffBucket) => b.filter(x => x === k).length;
    return { id, name, cells, total: xs.length, dq: n('dq'), ni: n('ni'), calling: n('calling'), set: n('set') };
  };
  const rows = PROGRAMS.filter(p => p.role !== 'appointment')
    .map(p => row(p.id, p.name, ls.filter(l => l.lead_source === p.id)))
    .filter(r => r.total)
    .sort((a, b) => b.total - a.total);
  return { cols, rows, total: row('all', 'Total', ls) };
}

// ---------------------------------------------------------------------------
// Website: every website lead lands in DQ, Not interested, Calling or Appointment set.
// ---------------------------------------------------------------------------

/** Website buckets (Sam 2026-12-29). Every lead that came in is exactly one of these. */
export type HandoffBucket = 'dq' | 'ni' | 'calling' | 'set';
export function websiteDqReason(l: ProgramLead, today = todayMT()): string | null {
  const k = dqKind(l, today);
  return k ? dqLabel(k) : null;
}
export const handoffBucket = (l: ProgramLead, today = todayMT()): HandoffBucket =>
  isSet(l, today) || isBooked(l) ? 'set' : isDq(l, today) ? 'dq' : l.outcome === 'not_interested' ? 'ni' : 'calling';
export const callingStatus = (l: ProgramLead) => l.merdeka_status || (l.first_call_at || l.call_attempts ? 'Called' : 'Not called yet');

export interface HandoffRow {
  id: string; row: number | null; received: string; state: string | null; enzyAt: string | null; enzyStatus: string | null; closer: string | null; appt: string | null;
}
export interface HandoffReport {
  checked: string | null;
  steps: { cameIn: number; dq: number; ni: number; calling: number; apptSet: number };
  dqReasons: { label: string; n: number }[];
  handedOff: HandoffRow[];
}

export function websiteHandoff(range: Range, opts: LeadFilter, today = todayMT()): HandoffReport {
  const ls = DATA.leads.filter(l => l.lead_source === 'organic' && matches(l, opts))
    .filter(l => { const d = day(l.received_at)!; return d >= range.start && d <= range.end; });
  const b = ls.map(l => handoffBucket(l, today));
  const why = new Map<string, number>();
  for (const l of ls) { const r = websiteDqReason(l, today); if (r) why.set(r, (why.get(r) ?? 0) + 1); }
  const handedOff = ls.filter(l => l.handoff?.enzy_at).map(l => ({
    id: l.lead_id, row: l.handoff!.row ?? null, received: day(l.received_at)!, state: l.state,
    enzyAt: l.handoff!.enzy_at, enzyStatus: l.handoff!.enzy_status, closer: l.closer, appt: l.handoff!.appt_at,
  })).sort((x, y) => (x.appt ?? '9').localeCompare(y.appt ?? '9'));
  return {
    checked: DATA.handoff_check ?? null,
    steps: { cameIn: ls.length, dq: b.filter(x => x === 'dq').length, ni: b.filter(x => x === 'ni').length, calling: b.filter(x => x === 'calling').length, apptSet: b.filter(x => x === 'set').length },
    dqReasons: [...why].map(([label, n]) => ({ label, n })).sort((x, y) => y.n - x.n),
    handedOff,
  };
}
