// Reporting date windows. One module for every Reporting tab (Bookings,
// Lead Tracker, Recruiting) so the same window always means the same dates.
//
// Timezone: Mountain (America/Denver). "Today" is the calendar date in
// Mountain time, whatever timezone the server runs in. Every range is a pair
// of inclusive YYYY-MM-DD strings. Weeks run Sunday to Saturday, matching the
// sales week and incentives (Sam, 2026-12-30). Week numbers (WW) come from the
// ISO week of the Monday inside it, so Sun Dec 27 - Sat Jan 2 is 2026-W53.
//
// URL contract (shared by all three tabs and the Big Board PDF script):
//   ?window=week|last_week|month|quarter|year|custom
//   ?window=custom&start=YYYY-MM-DD&end=YYYY-MM-DD
// A bad or missing window, or a custom range with bad dates, falls back to week.

export const REPORTING_TZ = 'America/Denver';

export type ReportWindow = 'week' | 'last_week' | 'month' | 'quarter' | 'year' | 'custom';

export interface CustomRange {
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
}

export interface DateRange {
  start: string;
  end: string;
}

// The window bar. Same set and order on every tab.
export const WINDOW_OPTIONS: Array<{ id: ReportWindow; label: string }> = [
  { id: 'week',      label: 'This Week' },
  { id: 'last_week', label: 'Last Week' },
  { id: 'quarter',   label: 'Quarter' },
  { id: 'year',      label: 'Annual' },
  { id: 'custom',    label: 'Custom' },
];

// Longer labels for page headers. Month stays valid by URL.
export const WINDOW_LABELS: Record<ReportWindow, string> = {
  week:      'This Week',
  last_week: 'Last Week',
  month:     'This Month',
  quarter:   'This Quarter',
  year:      'This Year',
  custom:    'Custom Range',
};

const VALID = new Set<string>(['week', 'last_week', 'month', 'quarter', 'year', 'custom']);
export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------------
// Today, in Mountain time
// ---------------------------------------------------------------------------

/** Today's date in Mountain time as YYYY-MM-DD. */
export function todayMT(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: REPORTING_TZ }).format(now);
}

/**
 * Today in Mountain time as a local-midnight Date. Use this wherever a
 * function takes a `today: Date`; the date helpers below read local
 * calendar fields (getFullYear/getMonth/getDate).
 */
export function reportingToday(now: Date = new Date()): Date {
  const [y, m, d] = todayMT(now).split('-').map(Number);
  return new Date(y, m - 1, d);
}

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD from a Date's local calendar fields. */
export function isoDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local-midnight Date from YYYY-MM-DD. */
export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Sunday that starts the (Sun-Sat) week containing this date (local calendar fields). */
export function weekStartOf(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - d.getDay()); // 0 = Sunday
  return d;
}

/**
 * Week key "YYYY-Www" for the Sun-Sat week a date falls in: the ISO 8601 week
 * of the day after it, so a Sunday joins the Monday-Saturday that follow.
 * Takes a YYYY-MM-DD string or a Date (read by its local calendar fields).
 */
export function isoWeekKey(date: Date | string): string {
  const [y, m, dd] = typeof date === 'string'
    ? date.slice(0, 10).split('-').map(Number)
    : [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  const t = new Date(Date.UTC(y, m - 1, dd + 1)); // Sun-Sat: shift a day so Sunday leads its week
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day); // Thursday of this week decides the year
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  const wk = Math.ceil(((t.getTime() - yearStart) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${pad(wk)}`;
}

/** Sunday that starts a week key, as a UTC-midnight Date. */
export function weekStartOfKey(weekKey: string): Date {
  const [yearStr, wPart] = weekKey.split('-W');
  const year = Number(yearStr);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const mon = new Date(jan4);
  mon.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7) + (Number(wPart) - 1) * 7 - 1);
  return mon;
}

/** Week keys (Sun-Sat) that touch a date range, in order. */
export function weeksInRange(r: DateRange): string[] {
  const out: string[] = [];
  const d = new Date(r.start + 'T00:00:00Z');
  const end = new Date(r.end + 'T00:00:00Z');
  let guard = 0;
  while (d <= end && guard++ < 4000) {
    const k = isoWeekKey(d.toISOString().slice(0, 10));
    if (out[out.length - 1] !== k) out.push(k);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Windows
// ---------------------------------------------------------------------------

/** Inclusive [start, end] for a window. Today defaults to Mountain time. */
export function windowRange(
  window: ReportWindow,
  today: Date = reportingToday(),
  custom?: CustomRange,
): DateRange {
  if (window === 'custom' && custom?.start && custom?.end) {
    return { start: custom.start, end: custom.end };
  }
  const y = today.getFullYear();
  const m = today.getMonth(); // 0-based

  if (window === 'week' || window === 'last_week' || window === 'custom') {
    const sun = weekStartOf(today);
    if (window === 'last_week') sun.setDate(sun.getDate() - 7);
    const sat = new Date(sun);
    sat.setDate(sat.getDate() + 6);
    return { start: isoDateStr(sun), end: isoDateStr(sat) };
  }
  if (window === 'month') {
    return { start: isoDateStr(new Date(y, m, 1)), end: isoDateStr(new Date(y, m + 1, 0)) };
  }
  if (window === 'quarter') {
    const q0 = Math.floor(m / 3) * 3;
    return { start: isoDateStr(new Date(y, q0, 1)), end: isoDateStr(new Date(y, q0 + 3, 0)) };
  }
  return { start: `${y}-01-01`, end: `${y}-12-31` };
}

/**
 * Period key for a window, used as the second half of a forecast key.
 *   week -> "2026-W49", last_week -> "2026-W48", month -> "2026-11",
 *   quarter -> "2026-Q4", year -> "2026", custom -> "start_end".
 */
export function windowKey(
  window: ReportWindow,
  today: Date = reportingToday(),
  custom?: CustomRange,
): string {
  if (window === 'custom' && custom?.start && custom?.end) {
    return `${custom.start}_${custom.end}`;
  }
  const y = today.getFullYear();
  const m = today.getMonth();
  if (window === 'week' || window === 'custom') return isoWeekKey(today);
  if (window === 'last_week') {
    const d = new Date(today);
    d.setDate(d.getDate() - 7);
    return isoWeekKey(d);
  }
  if (window === 'month') return `${y}-${pad(m + 1)}`;
  if (window === 'quarter') return `${y}-Q${Math.floor(m / 3) + 1}`;
  return `${y}`;
}

/**
 * Read ?window, ?start, ?end. Unknown windows and bad custom ranges fall
 * back to week so a URL typo never breaks a page.
 */
export function parseWindowParams(sp: { window?: string; start?: string; end?: string }): {
  window: ReportWindow;
  custom?: CustomRange;
} {
  const raw = sp.window ?? 'week';
  const window = (VALID.has(raw) ? raw : 'week') as ReportWindow;
  if (window !== 'custom') return { window };
  const s = sp.start ?? '';
  const e = sp.end ?? '';
  if (ISO_DATE_RE.test(s) && ISO_DATE_RE.test(e) && s <= e) return { window, custom: { start: s, end: e } };
  return { window: 'week' };
}

// "Sun Nov 29 to Sat Dec 5"
export function fmtRange(start: string, end: string): string {
  const f = (s: string) =>
    new Date(s + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${f(start)} to ${f(end)}`;
}

// "2026-W49" -> "WW49"
export function wwLabel(isoWeek: string): string {
  const m = isoWeek.match(/W(\d+)$/);
  return m ? `WW${m[1]}` : isoWeek;
}

/** "Sun Nov 29 to Sat Dec 5", plus "WW49" on weekly windows. */
export function windowRangeLabel(window: ReportWindow, today: Date = reportingToday(), custom?: CustomRange): string {
  const range = windowRange(window, today, custom);
  const base = fmtRange(range.start, range.end);
  if (window === 'week' || window === 'last_week') return `${base}, ${wwLabel(isoWeekKey(range.start))}`;
  return base;
}
