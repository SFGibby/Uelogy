// Plot / shared leaderboard and goal math. Used by Today, Admin > Goals and the
// office wallboard so every screen ranks and totals the same way. Everything
// here reads the DailyStat rows from useField().stats; nothing is stored.

import type { DailyStat, FieldUser, Goals, Membership } from '../../../lib/sales-ops/field/types';
import { addDays, dayKey } from '../../../lib/sales-ops/field/mock-data';
import { money } from '../../../lib/sales-ops/field/labels';

export type Board = 'setters' | 'closers' | 'dialers';
export type Range = 'today' | 'yesterday' | 'week' | 'last_week' | 'month' | 'custom';
export type Totals = Omit<DailyStat, 'day' | 'repId'>;
export const ZERO: Totals = { doors: 0, dials: 0, convos: 0, sets: 0, sits: 0, signed: 0, kw: 0, revenue: 0 };

export const BOARD_LABEL: Record<Board, string> = { setters: 'Door setters', closers: 'Closers', dialers: 'Callers' };

export const METRICS: Record<Board, Array<{ id: string; label: string }>> = {
  setters: [
    { id: 'sets', label: 'Sets' }, { id: 'sits', label: 'Sits' }, { id: 'signed', label: 'Signed' },
    { id: 'doors', label: 'Doors' }, { id: 'convos', label: 'Talked to' }, { id: 'set_rate', label: 'Set rate' },
  ],
  dialers: [
    { id: 'sets', label: 'Sets' }, { id: 'sits', label: 'Sits' }, { id: 'signed', label: 'Signed' },
    { id: 'dials', label: 'Dials' }, { id: 'convos', label: 'Talked to' }, { id: 'per100', label: 'Sets per 100 dials' },
  ],
  closers: [
    { id: 'signed', label: 'Signed' }, { id: 'sits', label: 'Sits' }, { id: 'close_rate', label: 'Close rate' },
    { id: 'kw', label: 'kW sold' }, { id: 'revenue', label: 'Contract value' },
  ],
};

export function boardPeople(users: FieldUser[], board: Board): FieldUser[] {
  if (board === 'setters') return users.filter(u => u.role === 'door_setter');
  if (board === 'dialers') return users.filter(u => u.role === 'phone_setter');
  return users.filter(u => u.role === 'closer' && u.status !== 'paused');
}

export function rangeBounds(range: Range, today: Date, custom: { from: string; to: string } = { from: '', to: '' }): [string, string] {
  const t = dayKey(today);
  if (range === 'today') return [t, t];
  if (range === 'yesterday') { const y = dayKey(addDays(today, -1)); return [y, y]; }
  // Sales week runs Sunday to Saturday (matches reporting and incentives).
  const sunday = addDays(today, -today.getDay());
  if (range === 'week') return [dayKey(sunday), t];
  if (range === 'last_week') return [dayKey(addDays(sunday, -7)), dayKey(addDays(sunday, -1))];
  if (range === 'month') return [dayKey(new Date(today.getFullYear(), today.getMonth(), 1)), t];
  return [custom.from || t, custom.to || t];
}

export function metricValue(m: string, t: Totals): number {
  switch (m) {
    case 'set_rate': return t.convos ? t.sets / t.convos : 0;
    case 'per100': return t.dials ? (t.sets / t.dials) * 100 : 0;
    case 'close_rate': return t.sits ? t.signed / t.sits : 0;
    default: return (t as unknown as Record<string, number>)[m] ?? 0;
  }
}

export function fmtMetric(m: string, v: number): string {
  if (m === 'set_rate' || m === 'close_rate') return `${Math.round(v * 100)}%`;
  if (m === 'per100') return v.toFixed(1);
  if (m === 'revenue') return money(v);
  if (m === 'kw') return v.toFixed(1);
  return String(Math.round(v));
}

function add(t: Totals, s: DailyStat) {
  t.doors += s.doors; t.dials += s.dials; t.convos += s.convos; t.sets += s.sets;
  t.sits += s.sits; t.signed += s.signed; t.kw += s.kw; t.revenue += s.revenue;
}

// Totals per person between two day keys (inclusive).
export function totalsByRep(stats: DailyStat[], from: string, to: string): Map<string, Totals> {
  const m = new Map<string, Totals>();
  for (const s of stats) {
    if (s.day < from || s.day > to) continue;
    let t = m.get(s.repId);
    if (!t) { t = { ...ZERO }; m.set(s.repId, t); }
    add(t, s);
  }
  return m;
}

// Ranked leaderboard rows for one board, highest first.
export function rankBoard(stats: DailyStat[], people: FieldUser[], from: string, to: string, metric: string) {
  const totals = totalsByRep(stats, from, to);
  return people
    .map(p => { const t = totals.get(p.id) ?? { ...ZERO }; return { p, t, v: metricValue(metric, t) }; })
    .sort((a, b) => b.v - a.v);
}

// ---------------------------------------------------------------------------
// Goals

export type GoalKey = 'doors' | 'dials' | 'sets' | 'sits' | 'signed' | 'kw';
export const GOAL_KEYS: GoalKey[] = ['doors', 'dials', 'sets', 'sits', 'signed', 'kw'];
export const GOAL_LABEL: Record<GoalKey, string> = { doors: 'Doors', dials: 'Dials', sets: 'Sets', sits: 'Sits', signed: 'Signed', kw: 'kW sold' };

// Company totals for the range. A sit is credited to both the setter and the
// closer, and a signature to both too, so sits, signed and kW are counted from
// the closers' rows only. Doors, dials and sets come from everyone.
export function companyTotals(stats: DailyStat[], users: FieldUser[], from: string, to: string): Record<GoalKey, number> {
  const closerIds = new Set(users.filter(u => u.role === 'closer').map(u => u.id));
  const out: Record<GoalKey, number> = { doors: 0, dials: 0, sets: 0, sits: 0, signed: 0, kw: 0 };
  for (const s of stats) {
    if (s.day < from || s.day > to) continue;
    out.doors += s.doors; out.dials += s.dials; out.sets += s.sets;
    if (closerIds.has(s.repId)) { out.sits += s.sits; out.signed += s.signed; out.kw += s.kw; }
  }
  return out;
}

export interface GoalLine { key: GoalKey; label: string; done: number; goal: number; pct: number; pace: number }

// How far into the sales week (Sun-Sat) we are, for an on-pace mark. Sunday is
// off, so pace builds Monday through Saturday (6 working days).
export function weekPace(today: Date): number {
  const dow = today.getDay(); // 0 = Sunday
  return Math.min(1, dow / 6);
}

export function goalLines(goal: Goals['company'], done: Record<GoalKey, number>, pace: number): GoalLine[] {
  return GOAL_KEYS.filter(k => (goal[k] ?? 0) > 0).map(k => {
    const g = goal[k] ?? 0;
    return { key: k, label: GOAL_LABEL[k], done: done[k], goal: g, pct: g ? done[k] / g : 0, pace };
  });
}

export function fmtGoal(k: GoalKey, v: number): string {
  return k === 'kw' ? v.toFixed(1) : String(Math.round(v));
}

// ---------------------------------------------------------------------------
// Org chart

// Where a person sits today. A loan that has ended puts them back home
// without anyone having to write that down.
export function effectiveUnit(m: Membership, todayKey: string): { unitId: string; onLoan: boolean } {
  if (m.loanUntil && m.homeUnitId) {
    if (todayKey <= m.loanUntil) return { unitId: m.unitId, onLoan: true };
    return { unitId: m.homeUnitId, onLoan: false };
  }
  return { unitId: m.unitId, onLoan: false };
}
