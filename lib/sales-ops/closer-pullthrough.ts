// Closer pullthrough for 2026 signed deals, from WIN's "Closer Pullthrough 2026" HTML.
// Rebuild: python3 -I scripts/load-closer-pullthrough.py <html>. Rules match WIN's file:
// pullthrough = installed in 2026 / signed in 2026, cancels stay in signed, HVAC is out.
import raw from './closer-pullthrough.json';

export type Channel = 'Direct' | '3rd Party' | 'SolRite';
interface Counts { s: number; i: number; a: number; c: number }
interface RepChannel extends Counts { last: string; st: Record<string, string> }
interface RawRep { rep: string; team: string; by: Partial<Record<Channel, RepChannel>> }
interface Raw { asof: string; channels: Channel[]; reps: RawRep[]; months: Record<string, Partial<Record<Channel, Counts>>> }

const DATA = raw as unknown as Raw;
export const PT_ASOF = DATA.asof;
export const PT_CHANNELS = DATA.channels;

export interface RepRow {
  rep: string; team: string;
  signed: number; installed: number; active: number; cancelled: number;
  pt: number; last: string; states: string[]; moreStates: string[];
}
export interface MonthRow { month: string; signed: number; installed: number; active: number; cancelled: number; pt: number }

const inCh = (ch: Channel | 'all') => (k: string) => ch === 'all' || k === ch;

export function repRows(ch: Channel | 'all'): RepRow[] {
  const keep = inCh(ch);
  const out: RepRow[] = [];
  for (const r of DATA.reps) {
    let s = 0, i = 0, a = 0, c = 0, last = '';
    const st: Record<string, string> = {};
    for (const [k, v] of Object.entries(r.by)) {
      if (!v || !keep(k)) continue;
      s += v.s; i += v.i; a += v.a; c += v.c;
      if (v.last > last) last = v.last;
      for (const [code, d] of Object.entries(v.st)) if (!st[code] || d > st[code]) st[code] = d;
    }
    if (!s) continue;
    const states = Object.entries(st).sort((x, y) => (x[1] < y[1] ? 1 : -1)).map(x => x[0]);
    out.push({ rep: r.rep, team: r.team, signed: s, installed: i, active: a, cancelled: c, pt: i / s, last, states: states.slice(0, 2), moreStates: states.slice(2) });
  }
  return out;
}

export function monthRows(ch: Channel | 'all'): MonthRow[] {
  const keep = inCh(ch);
  return Object.entries(DATA.months).map(([month, by]) => {
    let s = 0, i = 0, a = 0, c = 0;
    for (const [k, v] of Object.entries(by)) if (v && keep(k)) { s += v.s; i += v.i; a += v.a; c += v.c; }
    return { month, signed: s, installed: i, active: a, cancelled: c, pt: s ? i / s : 0 };
  }).filter(m => m.signed);
}
