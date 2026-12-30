// New organic leads per day per state, from Merdeka's All Time Organic export.
// Built by scripts/load-organic-intake.py (counts only, no contact details).
// basis "phone" = state guessed from the phone's area code because the lead
// had no state on it.

import RAW from './organic-intake.json';

type Row = [day: string, state: string, basis: 'address' | 'phone' | 'none', n: number, noAddress?: number];
const DATA = RAW as unknown as { generated: string; through: string; counts: Row[] };

export const INTAKE_GENERATED = DATA.generated;
export const INTAKE_THROUGH = DATA.through;

export interface IntakeTable {
  cols: { key: string; label: string }[]; // days, or weeks when the range is long
  rows: { state: string; byPhone: number; noAddress: number; cells: number[]; total: number }[];
  colTotals: number[];
  total: number;
  byPhone: number;
  /** Leads with no street number and street, or no 5-digit ZIP. */
  noAddress: number;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
// Sunday that starts the Sun-Sat sales week.
const mondayOf = (iso: string) => addDays(iso, -new Date(iso + 'T12:00:00Z').getUTCDay());

export function intakeTable(range: { start: string; end: string }): IntakeTable {
  const end = range.end < DATA.through ? range.end : DATA.through;
  const span = (Date.parse(range.end) - Date.parse(range.start)) / 864e5 + 1;
  const daily = span <= 10;
  const cols: IntakeTable['cols'] = [];
  if (daily) {
    for (let d = range.start; d <= end; d = addDays(d, 1)) cols.push({ key: d, label: fmt(d, { weekday: 'short', month: 'numeric', day: 'numeric' }) });
  } else {
    for (let w = mondayOf(range.start); w <= end; w = addDays(w, 7)) cols.push({ key: w, label: `Wk of ${fmt(w, { month: 'short', day: 'numeric' })}` });
  }
  const colOf = (day: string) => cols.findIndex(c => c.key === (daily ? day : mondayOf(day)));

  const byState = new Map<string, { byPhone: number; noAddress: number; cells: number[] }>();
  for (const [day, state, basis, n, noAddr = 0] of DATA.counts) {
    if (day < range.start || day > end) continue;
    const i = colOf(day);
    if (i < 0) continue;
    const s = byState.get(state) ?? { byPhone: 0, noAddress: 0, cells: cols.map(() => 0) };
    s.cells[i] += n;
    s.noAddress += noAddr;
    if (basis === 'phone') s.byPhone += n;
    byState.set(state, s);
  }
  const rows = [...byState.entries()]
    .map(([state, v]) => ({ state, ...v, total: v.cells.reduce((a, b) => a + b, 0) }))
    .sort((a, b) => (a.state === 'Unknown' ? 1 : b.state === 'Unknown' ? -1 : 0) || b.total - a.total || a.state.localeCompare(b.state));
  const colTotals = cols.map((_, i) => rows.reduce((s, r) => s + r.cells[i], 0));
  return { cols, rows, colTotals, total: rows.reduce((s, r) => s + r.total, 0), byPhone: rows.reduce((s, r) => s + r.byPhone, 0), noAddress: rows.reduce((s, r) => s + r.noAddress, 0) };
}
