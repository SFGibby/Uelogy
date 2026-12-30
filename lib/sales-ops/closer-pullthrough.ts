// Closer pullthrough for 2026 signed deals, from WIN's "Closer Pullthrough 2026" HTML.
// Rebuild: python3 -I scripts/load-closer-pullthrough.py <html>. Rules match WIN's file:
// pullthrough = installed in 2026 / signed in 2026, cancels stay in signed, HVAC is out.
// Counts are kept per rep, channel and state so both can be filtered. "??" = no state on the deal.
import raw from './closer-pullthrough.json';
import enzyStatus from './enzy-active-reps.json';
import topRepsRaw from './pullthrough-top-reps.json';
import { MOCK_BOOKINGS } from './fake-bookings-data';
import { todayMT } from './windows';

export type Channel = 'Direct' | '3rd Party' | 'SolRite';
type Cell = [s: number, i: number, a: number, c: number, last?: string];
interface RawRep { rep: string; team: string; by: Partial<Record<Channel, Record<string, Cell>>> }
interface Raw { asof: string; channels: Channel[]; reps: RawRep[]; months: Record<string, Partial<Record<Channel, Record<string, Cell>>>> }

const DATA = raw as unknown as Raw;
export const PT_ASOF = DATA.asof;
export const PT_CHANNELS = DATA.channels;

export interface RepRow {
  rep: string; team: string;
  signed: number; installed: number; active: number; cancelled: number;
  pt: number; last: string; states: string[]; moreStates: string[];
  /** Signed in this channel across every state; min signed is checked against this so a state filter still shows reps. */
  totalSigned: number;
  /** Active: Active in Enzy, or booked a deal in the last 60 days and not deactivated in Enzy (Sam, 2026-12-22). */
  current: boolean;
}

const normName = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, '').split(' ').filter(Boolean).join(' ');
const ES = enzyStatus as { asof: string; active: string[]; deactivated: string[] };
const ENZY_ACTIVE = new Set(ES.active.map(normName));
const ENZY_DEACTIVATED = new Set(ES.deactivated.map(normName));
export const ACTIVE_ASOF = ES.asof;
// Latest booking per rep from the Big Board, which runs later than the pullthrough export.
const BB_LAST = new Map<string, string>();
for (const b of MOCK_BOOKINGS) {
  const k = normName(b.rep ?? '');
  if (k && b.date > (BB_LAST.get(k) ?? '')) BB_LAST.set(k, b.date);
}
const sixtyDaysAgo = () => new Date(new Date(`${todayMT()}T12:00:00Z`).getTime() - 60 * 86_400_000).toISOString().slice(0, 10);
function isCurrent(rep: string, lastSold: string, since: string): boolean {
  const k = normName(rep);
  if (ENZY_ACTIVE.has(k)) return true;
  if (ENZY_DEACTIVATED.has(k)) return false;
  const last = [lastSold, BB_LAST.get(k) ?? ''].reduce((a, b) => (b > a ? b : a), '');
  return last >= since;
}
export interface MonthRow { month: string; signed: number; installed: number; active: number; cancelled: number; pt: number }

// Active is judged on the rep's whole record (every channel and state), so a state
// filter never turns a busy rep "inactive" just because their last deal there was old.
const lastAnywhere = (r: RawRep) => {
  let last = '';
  for (const by of Object.values(r.by)) if (by) for (const v of Object.values(by)) if ((v[4] ?? '') > last) last = v[4] ?? '';
  return last;
};
const currentCache = new Map<string, boolean>();
function repCurrent(r: RawRep, since: string): boolean {
  const k = `${r.rep}|${since}`;
  let v = currentCache.get(k);
  if (v === undefined) { v = isCurrent(r.rep, lastAnywhere(r), since); currentCache.set(k, v); }
  return v;
}

const inCh = (ch: Channel | 'all') => (k: string) => ch === 'all' || k === ch;
const inSt = (st: string) => (k: string) => st === 'all' || k === st;

/** States with signed deals in this channel, most signed first. Inactive reps count only when they are shown. */
export function stateOptions(ch: Channel | 'all', withInactive = false): { code: string; signed: number }[] {
  const keep = inCh(ch);
  const since = sixtyDaysAgo();
  const tot: Record<string, number> = {};
  for (const r of DATA.reps) {
    if (!withInactive && !repCurrent(r, since)) continue;
    for (const [k, by] of Object.entries(r.by)) if (by && keep(k))
      for (const [st, v] of Object.entries(by)) if (st !== '??') tot[st] = (tot[st] ?? 0) + v[0];
  }
  return Object.entries(tot).map(([code, signed]) => ({ code, signed })).sort((a, b) => b.signed - a.signed || a.code.localeCompare(b.code));
}

export function repRows(ch: Channel | 'all', state = 'all'): RepRow[] {
  const keepCh = inCh(ch), keepSt = inSt(state);
  const since = sixtyDaysAgo();
  const out: RepRow[] = [];
  for (const r of DATA.reps) {
    let s = 0, i = 0, a = 0, c = 0, last = '', total = 0;
    const seen: Record<string, string> = {};
    for (const [k, by] of Object.entries(r.by)) {
      if (!by || !keepCh(k)) continue;
      for (const [st, v] of Object.entries(by)) {
        total += v[0];
        if (!keepSt(st)) continue;
        s += v[0]; i += v[1]; a += v[2]; c += v[3];
        const d = v[4] ?? '';
        if (d > last) last = d;
        if (st !== '??' && (!seen[st] || d > seen[st])) seen[st] = d;
      }
    }
    if (!s) continue;
    const states = Object.entries(seen).sort((x, y) => (x[1] < y[1] ? 1 : -1)).map(x => x[0]);
    out.push({
      rep: r.rep, team: r.team, signed: s, installed: i, active: a, cancelled: c, pt: i / s, last, states: states.slice(0, 1), moreStates: states.slice(1), // shown: only the state they sold in most recently
      totalSigned: total, current: repCurrent(r, since),
    });
  }
  return out;
}

export function monthRows(ch: Channel | 'all', state = 'all'): MonthRow[] {
  const keepCh = inCh(ch), keepSt = inSt(state);
  return Object.entries(DATA.months).map(([month, byCh]) => {
    let s = 0, i = 0, a = 0, c = 0;
    for (const [k, by] of Object.entries(byCh)) if (by && keepCh(k))
      for (const [st, v] of Object.entries(by)) if (keepSt(st)) { s += v[0]; i += v[1]; a += v[2]; c += v[3]; }
    return { month, signed: s, installed: i, active: a, cancelled: c, pt: s ? i / s : 0 };
  }).filter(m => m.signed);
}

// Top 50 active closers with a phone number (pullthrough-top-reps.json, from Enzy).
// The list is fixed at the time of the Enzy pull; stats come live from the data above,
// for the channel and state picked, so a TX filter shows each rep's TX numbers.
export interface TopRep extends RepRow { phone: string | null }
export const TOP_REPS_ASOF = (topRepsRaw as { asof: string }).asof;
export function topReps(ch: Channel | 'all' = 'all', state = 'all'): TopRep[] {
  const rows = new Map(repRows(ch, state).map(r => [r.rep, r]));
  return (topRepsRaw as { reps: Array<{ rep: string; phone: string | null }> }).reps
    .map(t => { const r = rows.get(t.rep); return r ? { ...r, phone: t.phone } : null; })
    .filter((x): x is TopRep => x !== null)
    .sort((a, b) => b.pt - a.pt || b.signed - a.signed);
}
