// Booking aggregate helpers for the Big Board surface.
// Pure functions: no I/O, no side effects.
// Feed the three sections: Booking Report, Sales vs Forecast, Blitzes.

import type {
  BookingEntry,
  BookingLane,
  RegionForecast,
  BlitzEntry,
} from './types';
import {
  MOCK_BOOKINGS,
  MOCK_REGION_FORECASTS,
  BOOKING_QUARTERS,
  BOOKING_REGIONS,
  FORECAST_REGIONS,
  isoWeekKey,
  mondayOfIsoWeek,
  getManualForecast,
} from './fake-bookings-data';

// ---------------------------------------------------------------------------
// Quarter helpers
// ---------------------------------------------------------------------------

export function quarterOf(date: string): string {
  const [year, month] = date.split('-').map(Number);
  return `${year}-Q${Math.ceil(month / 3)}`;
}

function isInQuarter(date: string, quarter: string): boolean {
  return quarterOf(date) === quarter;
}

// ---------------------------------------------------------------------------
// Week helpers (re-exported from fake-bookings-data for external callers)
// ---------------------------------------------------------------------------

// Returns ISO week key "YYYY-Www" for any Date.
export function getWeekKey(date: Date): string {
  return isoWeekKey(date);
}

// Returns weekly_forecast / 5: flat workday pace for a given week total.
// Assumption: workdays = Mon-Fri (5 days). Flag for Samuel: change divisor
// here if you want Mon-Sat (6) or any other count.
export function getWorkdayGoal(weeklyForecast: number): number {
  return weeklyForecast / 5;
}

// Sum all-region weekly forecasts for a given ISO week key.
function weeklyForecastTotal(weekKey: string): number {
  return MOCK_REGION_FORECASTS
    .filter(r => r.week === weekKey)
    .reduce((s, r) => s + r.forecast, 0);
}

// ---------------------------------------------------------------------------
// Window helpers (This Week / This Month / This Quarter)
// ---------------------------------------------------------------------------

// Monday-start ISO week: returns YYYY-MM-DD of the Monday for this date
export function mondayOf(date: Date): Date {
  const d = new Date(date);
  const dow = d.getDay(); // 0 = Sunday
  const diff = dow === 0 ? -6 : 1 - dow; // shift to Monday
  d.setDate(d.getDate() + diff);
  return d;
}

export function isoDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Returns [start, end] YYYY-MM-DD inclusive for a given window
export function windowRange(
  window: ComboWindow,
  today: Date = new Date('2026-11-26')
): { start: string; end: string } {
  const y = today.getFullYear();
  const m = today.getMonth(); // 0-based

  if (window === 'week') {
    const mon = mondayOf(today);
    const sun = new Date(mon);
    sun.setDate(sun.getDate() + 6);
    return { start: isoDateStr(mon), end: isoDateStr(sun) };
  }

  if (window === 'last_week') {
    const mon = mondayOf(today);
    mon.setDate(mon.getDate() - 7);
    const sun = new Date(mon);
    sun.setDate(sun.getDate() + 6);
    return { start: isoDateStr(mon), end: isoDateStr(sun) };
  }

  if (window === 'month') {
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 0);
    return { start: isoDateStr(start), end: isoDateStr(end) };
  }

  // quarter
  const q = Math.ceil((m + 1) / 3);
  const qStartMonth = (q - 1) * 3;
  const start = new Date(y, qStartMonth, 1);
  const end = new Date(y, qStartMonth + 3, 0);
  return { start: isoDateStr(start), end: isoDateStr(end) };
}

// ---------------------------------------------------------------------------
// Section A: Booking Report aggregates
// ---------------------------------------------------------------------------

export interface BookingReportSummary {
  quarter: string;
  totalBookings: number;
  totalContractValue: number;
  byLane: Array<{ lane: BookingLane; count: number; value: number; pct: number }>;
  byRegion: Array<{ region: string; count: number; value: number }>;
  byPartner: Array<{ partner: string; count: number; value: number }>;
  byProductMix: Array<{ mix: string; count: number; value: number }>;
  byFinancier: Array<{ financier: string; count: number; value: number; byState: Array<{ state: string; count: number }> }>;
  byEpc: Array<{ epc: string; count: number }>;    // 3rd Party only
  byState: Array<{ state: string; count: number }>;
  // weeklyTrend kept for internal use by combo chart; still built per quarter
  weeklyTrend: Array<{ week: string; direct: number; thirdParty: number; hvac: number; batteryOnly: number; total: number }>;
}

function isoWeek(date: string): string {
  const d = new Date(date + 'T00:00:00');
  // Get Monday of the week
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const mon = new Date(d);
  mon.setDate(diff);
  return mon.toISOString().slice(0, 10);
}

export function buildBookingReport(
  window: ComboWindow = 'week',
  today: Date = new Date('2026-11-26'),
): BookingReportSummary {
  const range = windowRange(window, today);
  const allEntries = MOCK_BOOKINGS.filter(b => b.date >= range.start && b.date <= range.end);
  const quarter = (() => {
    const [y, mo] = range.start.split('-').map(Number);
    return `${y}-Q${Math.ceil(mo / 3)}`;
  })();
  // Region-oriented aggregates exclude Unassigned (Solrite + stragglers).
  // Financier aggregate still includes them so Solrite / LightReach show full counts.
  const entries = allEntries.filter(b => b.region !== 'Unassigned');
  const totalBookings = entries.length;
  const totalContractValue = entries.reduce((s, b) => s + b.contractValueUsd, 0);

  // By lane (region-attributed only)
  const laneMap = new Map<BookingLane, { count: number; value: number }>();
  for (const e of entries) {
    const cur = laneMap.get(e.lane) ?? { count: 0, value: 0 };
    laneMap.set(e.lane, { count: cur.count + 1, value: cur.value + e.contractValueUsd });
  }
  const byLane = (['Direct', '3rd Party', 'HVAC'] as BookingLane[]).map(lane => {
    const d = laneMap.get(lane) ?? { count: 0, value: 0 };
    return { lane, count: d.count, value: d.value, pct: totalBookings ? Math.round(d.count / totalBookings * 100) : 0 };
  });

  // By region (Unassigned already filtered above)
  const regionMap = new Map<string, { count: number; value: number }>();
  for (const e of entries) {
    const cur = regionMap.get(e.region) ?? { count: 0, value: 0 };
    regionMap.set(e.region, { count: cur.count + 1, value: cur.value + e.contractValueUsd });
  }
  const byRegion = [...regionMap.entries()]
    .map(([region, d]) => ({ region, count: d.count, value: d.value }))
    .sort((a, b) => b.count - a.count);

  // By 3rd party partner
  // Raw data does not include a partner name field; thirdPartyPartner is null on all rows.
  // This block is kept for compat when partner data is added later.
  const partnerMap = new Map<string, { count: number; value: number }>();
  for (const e of entries) {
    if (e.lane === '3rd Party' && e.thirdPartyPartner) {
      const cur = partnerMap.get(e.thirdPartyPartner) ?? { count: 0, value: 0 };
      partnerMap.set(e.thirdPartyPartner, { count: cur.count + 1, value: cur.value + e.contractValueUsd });
    }
  }
  const byPartner = [...partnerMap.entries()]
    .map(([partner, d]) => ({ partner, count: d.count, value: d.value }))
    .sort((a, b) => b.count - a.count);

  // By product mix
  const mixMap = new Map<string, { count: number; value: number }>();
  for (const e of entries) {
    const cur = mixMap.get(e.productMix) ?? { count: 0, value: 0 };
    mixMap.set(e.productMix, { count: cur.count + 1, value: cur.value + e.contractValueUsd });
  }
  const byProductMix = [...mixMap.entries()]
    .map(([mix, d]) => ({ mix, count: d.count, value: d.value }))
    .sort((a, b) => b.count - a.count);

  // By financier: DIRECT bookings only (per Samuel). 3rd Party + HVAC excluded.
  // Includes Unassigned-region Direct rows so Solrite / LightReach show full counts.
  const finMap = new Map<string, { count: number; value: number; states: Map<string, number> }>();
  for (const e of allEntries) {
    if (e.lane !== 'Direct') continue;
    const cur = finMap.get(e.financier) ?? { count: 0, value: 0, states: new Map<string, number>() };
    cur.count += 1;
    cur.value += e.contractValueUsd;
    const st = e.state || 'Unknown';
    cur.states.set(st, (cur.states.get(st) ?? 0) + 1);
    finMap.set(e.financier, cur);
  }
  const byFinancier = [...finMap.entries()]
    .map(([financier, d]) => ({
      financier,
      count: d.count,
      value: d.value,
      byState: [...d.states.entries()]
        .map(([state, count]) => ({ state, count }))
        .sort((a, b) => b.count - a.count),
    }))
    .sort((a, b) => b.count - a.count);

  // By state
  const stateMap = new Map<string, number>();
  for (const e of entries) {
    if (e.state) stateMap.set(e.state, (stateMap.get(e.state) ?? 0) + 1);
  }
  const byState = [...stateMap.entries()]
    .map(([state, count]) => ({ state, count }))
    .sort((a, b) => b.count - a.count);

  // 3rd Party by EPC (dealer/installer partner). Includes nulls as 'Unknown'.
  const epcMap = new Map<string, number>();
  for (const e of entries) {
    if (e.lane !== '3rd Party') continue;
    const k = e.epc ?? 'Unknown';
    epcMap.set(k, (epcMap.get(k) ?? 0) + 1);
  }
  const byEpc = [...epcMap.entries()]
    .map(([epc, count]) => ({ epc, count }))
    .sort((a, b) => b.count - a.count);

  // Weekly trend (last 8 weeks of data for the quarter)
  // batteryOnly uses is_battery_only flag directly (cleaner than product_mix string compare)
  const weekMap = new Map<string, { direct: number; thirdParty: number; hvac: number; batteryOnly: number }>();
  for (const e of entries) {
    const w = isoWeek(e.date);
    const cur = weekMap.get(w) ?? { direct: 0, thirdParty: 0, hvac: 0, batteryOnly: 0 };
    if (e.is_battery_only) cur.batteryOnly++;
    else if (e.lane === 'Direct') cur.direct++;
    else if (e.lane === '3rd Party') cur.thirdParty++;
    else cur.hvac++;
    weekMap.set(w, cur);
  }
  const weeklyTrend = [...weekMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-8)
    .map(([week, d]) => ({
      week,
      direct: d.direct,
      thirdParty: d.thirdParty,
      hvac: d.hvac,
      batteryOnly: d.batteryOnly,
      total: d.direct + d.thirdParty + d.hvac + d.batteryOnly,
    }));

  return {
    quarter,
    totalBookings,
    totalContractValue,
    byLane,
    byRegion,
    byPartner,
    byProductMix,
    byFinancier,
    byEpc,
    byState,
    weeklyTrend,
  };
}

// ---------------------------------------------------------------------------
// Combo chart data: actual vs goal by time block
// ---------------------------------------------------------------------------

export type ComboWindow = 'week' | 'last_week' | 'month' | 'quarter';

export interface ComboChartBucket {
  label: string;       // "Mon", "Tue" / "W1" / "W1" (week number)
  startDate: string;   // YYYY-MM-DD
  endDate: string;     // YYYY-MM-DD
  actual: number;      // booking count
  goal: number;        // pro-rated booking count goal
  direct: number;
  thirdParty: number;
  hvac: number;
  batteryOnly: number;
}

// Get Monday-based week number within a month (1-indexed)
function weekOfMonth(d: Date): number {
  const firstDay = new Date(d.getFullYear(), d.getMonth(), 1);
  const firstMon = mondayOf(firstDay);
  // If firstMon > firstDay, the first week starts on day 1 anyway
  const startOfW1 = firstMon <= firstDay ? firstMon : firstDay;
  const diff = Math.floor((d.getTime() - startOfW1.getTime()) / (7 * 86400000));
  return diff + 1;
}

// Generate buckets for the week window: Mon-Sun, 7 buckets
function weekBuckets(weekStart: Date): ComboChartBucket[] {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return days.map((label, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    const ds = isoDateStr(d);
    return { label, startDate: ds, endDate: ds, actual: 0, goal: 0, direct: 0, thirdParty: 0, hvac: 0, batteryOnly: 0 };
  });
}

// Generate buckets for a month: one per ISO-week Monday that falls in the month
function monthBuckets(year: number, month: number): ComboChartBucket[] {
  // month is 0-based
  const buckets: ComboChartBucket[] = [];
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  let cur = mondayOf(firstDay);
  // If monday is before first day of month, still start there -- the week straddles
  if (cur < firstDay) {
    // back-up: start at first of month
    cur = new Date(firstDay);
  }

  while (cur <= lastDay) {
    const weekEnd = new Date(cur);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const bucketEnd = weekEnd > lastDay ? lastDay : weekEnd;
    const wNum = buckets.length + 1;
    buckets.push({
      label: `W${wNum}`,
      startDate: isoDateStr(cur),
      endDate: isoDateStr(bucketEnd),
      actual: 0,
      goal: 0,
      direct: 0,
      thirdParty: 0,
      hvac: 0,
      batteryOnly: 0,
    });
    cur = new Date(cur);
    cur.setDate(cur.getDate() + 7);
  }
  return buckets;
}

// Generate buckets for a quarter: one per week (Mon start) spanning the quarter
function quarterBuckets(year: number, q: number): ComboChartBucket[] {
  const qStartMonth = (q - 1) * 3;
  const firstDay = new Date(year, qStartMonth, 1);
  const lastDay = new Date(year, qStartMonth + 3, 0);

  const buckets: ComboChartBucket[] = [];
  let cur = mondayOf(firstDay);
  if (cur < firstDay) cur = new Date(firstDay);

  let wNum = 1;
  while (cur <= lastDay) {
    const weekEnd = new Date(cur);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const bucketEnd = weekEnd > lastDay ? lastDay : weekEnd;
    buckets.push({
      label: `W${wNum}`,
      startDate: isoDateStr(cur),
      endDate: isoDateStr(bucketEnd),
      actual: 0,
      goal: 0,
      direct: 0,
      thirdParty: 0,
      hvac: 0,
      batteryOnly: 0,
    });
    cur = new Date(cur);
    cur.setDate(cur.getDate() + 7);
    wNum++;
  }
  return buckets;
}

// Assign goal values to buckets using weekly forecast data.
//
// Day view (week window):
//   Each bucket is a single day. Workdays (Mon-Fri) get the run-rate goal:
//   total_weekly_forecast_all_regions / 5. Weekends get goal = 0 so the
//   goal line visually drops to baseline on Sat and Sun, making it clear
//   no daily goal applies on those days.
//
// Week view (month or quarter window):
//   Each bucket spans one week. Goal = sum of all-region forecasts for that
//   exact ISO week from MOCK_REGION_FORECASTS.
function assignGoals(buckets: ComboChartBucket[], view: ComboWindow): void {
  if (view === 'week') {
    // All buckets share the same ISO week
    const weekKey = isoWeekKey(new Date(buckets[0].startDate + 'T00:00:00'));
    const weekTotal = weeklyForecastTotal(weekKey);
    const dailyGoal = getWorkdayGoal(weekTotal); // weekTotal / 5
    for (const b of buckets) {
      const d = new Date(b.startDate + 'T00:00:00');
      const dow = d.getDay(); // 0=Sun, 6=Sat
      b.goal = (dow === 0 || dow === 6) ? 0 : dailyGoal;
    }
  } else {
    // Week buckets: each bucket's goal = sum of all-region forecasts for
    // the ISO week that contains its startDate.
    for (const b of buckets) {
      const d = new Date(b.startDate + 'T00:00:00');
      const weekKey = isoWeekKey(d);
      b.goal = weeklyForecastTotal(weekKey);
    }
  }
}

export function buildComboChart(
  view: ComboWindow,
  today: Date = new Date('2026-11-26'),
  blitzes: BlitzEntry[] = [],
): ComboChartBucket[] {
  const range = windowRange(view, today);
  const y = today.getFullYear();
  const m = today.getMonth();
  const q = Math.ceil((m + 1) / 3);

  // Build buckets
  let buckets: ComboChartBucket[];
  if (view === 'week') {
    buckets = weekBuckets(mondayOf(today));
  } else if (view === 'month') {
    buckets = monthBuckets(y, m);
  } else {
    buckets = quarterBuckets(y, q);
  }

  // Fill actuals from MOCK_BOOKINGS.
  // Exclude Unassigned region: Solrite + unmatched reps don't count on the
  // Big Board region-attributed chart; they live on the financier table only.
  for (const b of MOCK_BOOKINGS) {
    if (b.region === 'Unassigned') continue;
    if (b.date < range.start || b.date > range.end) continue;
    const bucket = buckets.find(bk => b.date >= bk.startDate && b.date <= bk.endDate);
    if (!bucket) continue;
    bucket.actual++;
    // Use is_battery_only flag directly rather than product_mix string compare
    if (b.is_battery_only) bucket.batteryOnly++;
    else if (b.lane === 'Direct') bucket.direct++;
    else if (b.lane === '3rd Party') bucket.thirdParty++;
    else bucket.hvac++;
  }

  // Assign weekly-based goal values to each bucket
  assignGoals(buckets, view);

  return buckets;
}

// ---------------------------------------------------------------------------
// Section B: Sales vs Forecast per Region (booking counts)
// ---------------------------------------------------------------------------

export interface RegionForecastRow {
  region: string;
  quarter: string;
  actualBookings: number;
  forecastBookings: number | null;  // null = no manual forecast entered yet
  varianceCount: number | null;     // null when forecast is null
  variancePct: number | null;       // null when forecast is null
}

export interface ForecastTableData {
  quarter: string;
  // forecastGrain describes what the weekly forecasts were summed over
  forecastGrain: string; // e.g. "weekly (summed over Q4 2026)"
  rows: RegionForecastRow[];
  totals: {
    actualBookings: number;
    forecastBookings: number | null;
    varianceCount: number | null;
    variancePct: number | null;
  };
}

// Collect the ISO week keys that fall inside a quarter.
// A week belongs to a quarter if its Monday is in that quarter's date range.
function weeksInQuarter(quarter: string): string[] {
  const [yearStr, qPart] = quarter.split('-Q');
  const year = Number(yearStr);
  const q = Number(qPart);
  const qStartMonth = (q - 1) * 3; // 0-based
  const qStart = new Date(Date.UTC(year, qStartMonth, 1));
  const qEnd = new Date(Date.UTC(year, qStartMonth + 3, 0));

  const keys: string[] = [];
  const seen = new Set<string>();
  let cur = new Date(qStart);
  while (cur <= qEnd) {
    const key = isoWeekKey(cur);
    if (!seen.has(key)) {
      // Only include if the Monday of this week is within the quarter
      const mon = mondayOfIsoWeek(key);
      if (mon >= qStart && mon <= qEnd) {
        seen.add(key);
        keys.push(key);
      } else {
        seen.add(key); // skip but mark seen so we don't retry
      }
    }
    cur.setUTCDate(cur.getUTCDate() + 7);
  }
  return keys;
}

export function buildForecastTable(quarter: string = '2026-Q4'): ForecastTableData {
  // Compute actual booking counts from MOCK_BOOKINGS for this quarter
  const actualByRegion = new Map<string, number>();
  for (const b of MOCK_BOOKINGS) {
    if (b.quarter === quarter) {
      actualByRegion.set(b.region, (actualByRegion.get(b.region) ?? 0) + 1);
    }
  }

  // Use FORECAST_REGIONS so all regions with a forecast line show up even if
  // actuals are zero (forecast region set is wider than bookings_fact region set).
  // Exclude 'Unassigned' from the region table per Samuel (it lives on the
  // financier table only).
  // Forecast column reads from MANUAL_FORECASTS; null means not entered yet.
  const rows: RegionForecastRow[] = FORECAST_REGIONS
    .filter(region => region !== 'Unassigned')
    .map(region => {
    const forecastBookings = getManualForecast(region, quarter); // null if not entered
    const actualBookings = actualByRegion.get(region) ?? 0;
    const varianceCount = forecastBookings !== null ? actualBookings - forecastBookings : null;
    const variancePct = (forecastBookings !== null && forecastBookings > 0)
      ? Math.round((actualBookings - forecastBookings) / forecastBookings * 1000) / 10
      : null;
    return { region, quarter, actualBookings, forecastBookings, varianceCount, variancePct };
  }).sort((a, b) => b.actualBookings - a.actualBookings);

  const totalActual = rows.reduce((s, r) => s + r.actualBookings, 0);
  // Total forecast: sum only regions that have a manual forecast entered
  const rowsWithForecast = rows.filter(r => r.forecastBookings !== null);
  const totalForecast = rowsWithForecast.length > 0
    ? rowsWithForecast.reduce((s, r) => s + (r.forecastBookings as number), 0)
    : null;
  const totalVarianceCount = totalForecast !== null ? totalActual - totalForecast : null;
  const totalVariancePct = (totalForecast !== null && totalForecast > 0)
    ? Math.round((totalActual - totalForecast) / totalForecast * 1000) / 10
    : null;

  // Human-readable label for the grain sub-header
  const displayQuarter = quarter.replace('-Q', ' Q');
  const forecastGrain = `manual entry per region, ${displayQuarter}`;

  return {
    quarter,
    forecastGrain,
    rows,
    totals: {
      actualBookings: totalActual,
      forecastBookings: totalForecast,
      varianceCount: totalVarianceCount,
      variancePct: totalVariancePct,
    },
  };
}

// All quarters forecast comparison (for multi-quarter chart)
export function buildAllQuartersForecast(): ForecastTableData[] {
  return BOOKING_QUARTERS.map(q => buildForecastTable(q));
}

// ---------------------------------------------------------------------------
// Section C: Blitz grouping helpers (kept for compat; BlitzPanel no longer uses grouping)
// ---------------------------------------------------------------------------

export type BlitzStatus = 'active' | 'upcoming' | 'past';

export interface BlitzGroup {
  region: string;
  current: BlitzEntry[];
  upcoming: BlitzEntry[];
}

export function groupBlitzesByRegion(blitzes: BlitzEntry[], today: string = '2026-11-26'): BlitzGroup[] {
  // Use all unique regions from the blitzes array rather than the static BOOKING_REGIONS list,
  // so blitz regions not present in bookings_fact still appear.
  const allRegions = [...new Set(blitzes.map(b => b.region))].sort();
  return allRegions.map(region => {
    const regionBlitzes = blitzes.filter(b => b.region === region);
    const current = regionBlitzes.filter(b => (b.startDate ?? '') <= today && (b.endDate ?? '') >= today);
    const upcoming = regionBlitzes.filter(b => (b.startDate ?? '') > today);
    return { region, current, upcoming };
  }).filter(g => g.current.length > 0 || g.upcoming.length > 0);
}

export function getBlitzStatus(b: BlitzEntry, today: string = '2026-11-26'): BlitzStatus {
  if (!b.endDate || b.endDate < today) return 'past';
  if (!b.startDate || b.startDate > today) return 'upcoming';
  return 'active';
}

// ---------------------------------------------------------------------------
// Quarter selector helpers
// ---------------------------------------------------------------------------

export function availableQuarters(): string[] {
  return [...BOOKING_QUARTERS].reverse(); // newest first
}
