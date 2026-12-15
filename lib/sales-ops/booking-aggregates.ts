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
} from './fake-bookings-data';
import { companyForecastForRange, companyWeeklyTotal } from './company-forecast-data';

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

// Returns weekly_forecast / 6: flat workday pace for a given week total.
// Workdays = Mon-Sat (6 days). Sunday has no daily goal.
export function getWorkdayGoal(weeklyForecast: number): number {
  return weeklyForecast / 6;
}

// Sum all-region manually-entered forecasts for a given ISO week key.
// Reads from the pre-fetched forecastMap (keyed as `region|windowKey`).
// Returns 0 if the map is empty or nothing has been entered for this week.
function weeklyForecastTotal(weekKey: string, forecastMap: Map<string, number>): number {
  let total = 0;
  for (const region of FORECAST_REGIONS) {
    if (region === 'Unassigned') continue;
    const v = forecastMap.get(`${region}|${weekKey}`);
    if (v != null) total += v;
  }
  return total;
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

// Returns [start, end] YYYY-MM-DD inclusive for a given window.
// For 'custom', pass the range explicitly; omit for other windows.
export function windowRange(
  window: ComboWindow,
  today: Date = new Date('2026-11-26'),
  custom?: CustomRange,
): { start: string; end: string } {
  if (window === 'custom' && custom?.start && custom?.end) {
    return { start: custom.start, end: custom.end };
  }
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

  if (window === 'quarter') {
    const q = Math.ceil((m + 1) / 3);
    const qStartMonth = (q - 1) * 3;
    const start = new Date(y, qStartMonth, 1);
    const end = new Date(y, qStartMonth + 3, 0);
    return { start: isoDateStr(start), end: isoDateStr(end) };
  }

  // year
  const start = new Date(y, 0, 1);
  const end = new Date(y, 11, 31);
  return { start: isoDateStr(start), end: isoDateStr(end) };
}

// Returns the period key for a given window + today, used as the second part of
// the MANUAL_FORECASTS key. Examples:
//   week      -> "2026-W49"
//   last_week -> "2026-W48"
//   month     -> "2026-11"
//   quarter   -> "2026-Q4"
export function windowKey(
  window: ComboWindow,
  today: Date = new Date('2026-11-26'),
  custom?: CustomRange,
): string {
  if (window === 'custom' && custom?.start && custom?.end) {
    return `${custom.start}_${custom.end}`;
  }
  const y = today.getFullYear();
  const m = today.getMonth(); // 0-based

  if (window === 'week') {
    return isoWeekKey(today);
  }
  if (window === 'last_week') {
    const lastWeekDate = new Date(today);
    lastWeekDate.setDate(lastWeekDate.getDate() - 7);
    return isoWeekKey(lastWeekDate);
  }
  if (window === 'month') {
    return `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  if (window === 'quarter') {
    const q = Math.ceil((m + 1) / 3);
    return `${y}-Q${q}`;
  }
  // year
  return `${y}`;
}

// ---------------------------------------------------------------------------
// Section A: Booking Report aggregates
// ---------------------------------------------------------------------------

export interface BookingReportSummary {
  quarter: string;
  totalBookings: number;         // region-attributed, excludes Solrite (includes HVAC in raw total)
  hvacCount: number;             // region-attributed HVAC lane count (opt-in on KPI tiles + chart)
  solriteCount: number;          // standalone Solrite (region=Unassigned + financier=Solrite) in the window
  solriteByState: Array<{ state: string; count: number }>; // standalone Solrite state breakdown (opt-in on byState table)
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
  custom?: CustomRange,
): BookingReportSummary {
  const range = windowRange(window, today, custom);
  const allEntries = MOCK_BOOKINGS.filter(b => b.date >= range.start && b.date <= range.end);
  const quarter = (() => {
    const [y, mo] = range.start.split('-').map(Number);
    return `${y}-Q${Math.ceil(mo / 3)}`;
  })();
  // Region-oriented aggregates exclude Unassigned (Solrite + stragglers).
  // Standalone Solrite (region=Unassigned + financier=Solrite) is opt-in
  // via the Include Solrite toggle on the KPI tile row + Financier/State tables.
  // Direct-rep Solrite (region != Unassigned + financier=Solrite) stays in all
  // aggregates regardless of toggle (same as any other Direct booking).
  const entries = allEntries.filter(b => b.region !== 'Unassigned');
  const totalBookings = entries.length;
  const totalContractValue = entries.reduce((s, b) => s + b.contractValueUsd, 0);
  // Standalone Solrite rows (region=Unassigned + financier=Solrite).
  const standaloneSolrite = allEntries.filter(b => b.region === 'Unassigned' && b.financier === 'Solrite');
  const solriteCount = standaloneSolrite.length;
  const solriteStateMap = new Map<string, number>();
  for (const b of standaloneSolrite) {
    const st = b.state || 'Unknown';
    solriteStateMap.set(st, (solriteStateMap.get(st) ?? 0) + 1);
  }
  const solriteByState = [...solriteStateMap.entries()]
    .map(([state, count]) => ({ state, count }))
    .sort((a, b) => b.count - a.count);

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
  const hvacCount = byLane.find(l => l.lane === 'HVAC')?.count ?? 0;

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
  // Uses region-attributed entries only (excludes standalone Solrite / stragglers).
  // Direct-rep Solrite (region != Unassigned + financier=Solrite) stays here.
  // Standalone Solrite is injected by the client only when Include Solrite is on.
  const finMap = new Map<string, { count: number; value: number; states: Map<string, number> }>();
  for (const e of entries) {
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

  // By state: DIRECT bookings only (per Samuel 2026-12-04), mirrors the
  // Financier breakdown logic. 3rd Party + HVAC are excluded so the state
  // column tells the Direct geography story. Standalone Solrite is still
  // merged in client-side when the Include Solrite toggle is on.
  const stateMap = new Map<string, number>();
  for (const e of entries) {
    if (e.lane !== 'Direct') continue;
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
    hvacCount,
    solriteCount,
    solriteByState,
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

export type ComboWindow = 'week' | 'last_week' | 'month' | 'quarter' | 'year' | 'custom';

// For 'custom' window: optional explicit range + mapped grain. Pages pass this
// through to windowRange / buildComboChart / buildBookingReport / buildForecastTable.
// If not passed, custom falls back to the current week.
export interface CustomRange {
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
}

export interface ComboChartBucket {
  label: string;           // "Mon", "Tue" / "W1" / "W1" (week number) / "Jan" ... "Dec"
  startDate: string;       // YYYY-MM-DD
  endDate: string;         // YYYY-MM-DD
  actual: number;          // booking count (region-attributed only, Unassigned excluded)
  goal: number;            // pro-rated booking count goal (region manual forecasts)
  companyForecast: number; // company sales forecast (memo Exhibit A) apportioned to this bucket
  direct: number;
  thirdParty: number;
  hvac: number;
  batteryOnly: number;
  solrite: number;         // Solrite-only count (financier === 'Solrite', Unassigned region)
  byRegion: Record<string, number>; // actual count per named region (Unassigned excluded)
  // Per-region lane split. Used by the chart when a region filter is active
  // so the bars still show Direct / 3rd Party / HVAC / Battery breakdown for
  // the selected region subset instead of a flat per-region total.
  byRegionLane: Record<string, { direct: number; thirdParty: number; hvac: number; batteryOnly: number }>;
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
    return { label, startDate: ds, endDate: ds, actual: 0, goal: 0, companyForecast: 0, direct: 0, thirdParty: 0, hvac: 0, batteryOnly: 0, solrite: 0, byRegion: {}, byRegionLane: {} };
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
      companyForecast: 0,
      direct: 0,
      thirdParty: 0,
      hvac: 0,
      batteryOnly: 0,
      solrite: 0,
      byRegion: {},
      byRegionLane: {},
    });
    cur = new Date(cur);
    cur.setDate(cur.getDate() + 7);
  }
  return buckets;
}

// Pick bucket grain for a custom date range by span:
//   <= 14 days -> daily (like a two-week daily strip)
//   <= 90 days -> weekly (Mon-start buckets)
//   >  90 days -> monthly (calendar months)
export function customBucketGrain(start: string, end: string): 'day' | 'week' | 'month' {
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  const spanDays = Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
  if (spanDays <= 14) return 'day';
  if (spanDays <= 90) return 'week';
  return 'month';
}

// Generate buckets for a custom date range. Grain auto-picked by span.
function customBuckets(start: string, end: string): ComboChartBucket[] {
  const grain = customBucketGrain(start, end);
  const sDate = new Date(start + 'T00:00:00');
  const eDate = new Date(end + 'T00:00:00');
  const buckets: ComboChartBucket[] = [];

  if (grain === 'day') {
    const cur = new Date(sDate);
    while (cur <= eDate) {
      const ds = isoDateStr(cur);
      buckets.push({
        label: cur.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        startDate: ds, endDate: ds,
        actual: 0, goal: 0, companyForecast: 0,
        direct: 0, thirdParty: 0, hvac: 0, batteryOnly: 0, solrite: 0,
        byRegion: {},
      byRegionLane: {},
      });
      cur.setDate(cur.getDate() + 1);
    }
    return buckets;
  }

  if (grain === 'week') {
    let cur = mondayOf(sDate);
    if (cur < sDate) cur = new Date(sDate); // clip the first bucket's start to the range
    let w = 1;
    while (cur <= eDate) {
      const weekEnd = new Date(cur);
      weekEnd.setDate(weekEnd.getDate() + 6);
      const bucketEnd = weekEnd > eDate ? eDate : weekEnd;
      buckets.push({
        label: `W${w}`,
        startDate: isoDateStr(cur), endDate: isoDateStr(bucketEnd),
        actual: 0, goal: 0, companyForecast: 0,
        direct: 0, thirdParty: 0, hvac: 0, batteryOnly: 0, solrite: 0,
        byRegion: {},
      byRegionLane: {},
      });
      const next = new Date(cur); next.setDate(next.getDate() + 7);
      cur = next;
      w++;
    }
    return buckets;
  }

  // month
  let cur = new Date(sDate.getFullYear(), sDate.getMonth(), 1);
  while (cur <= eDate) {
    const monthEnd = new Date(cur.getFullYear(), cur.getMonth() + 1, 0);
    const bStart = cur < sDate ? new Date(sDate) : new Date(cur);
    const bEnd = monthEnd > eDate ? new Date(eDate) : new Date(monthEnd);
    buckets.push({
      label: cur.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
      startDate: isoDateStr(bStart), endDate: isoDateStr(bEnd),
      actual: 0, goal: 0, companyForecast: 0,
      direct: 0, thirdParty: 0, hvac: 0, batteryOnly: 0, solrite: 0,
      byRegion: {},
      byRegionLane: {},
    });
    cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
  }
  return buckets;
}

// Generate buckets for a year: 12 monthly buckets Jan-Dec.
function yearBuckets(year: number): ComboChartBucket[] {
  const labels = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return labels.map((label, i) => {
    const first = new Date(year, i, 1);
    const last  = new Date(year, i + 1, 0);
    return {
      label,
      startDate: isoDateStr(first),
      endDate:   isoDateStr(last),
      actual: 0,
      goal: 0,
      companyForecast: 0,
      direct: 0,
      thirdParty: 0,
      hvac: 0,
      batteryOnly: 0,
      solrite: 0,
      byRegion: {},
      byRegionLane: {},
    };
  });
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
      companyForecast: 0,
      direct: 0,
      thirdParty: 0,
      hvac: 0,
      batteryOnly: 0,
      solrite: 0,
      byRegion: {},
      byRegionLane: {},
    });
    cur = new Date(cur);
    cur.setDate(cur.getDate() + 7);
    wNum++;
  }
  return buckets;
}

// Assign goal values to buckets using weekly forecast data.
//
// Day view (week window): flat run-rate pace.
//   Each workday (Mon-Sat) gets weekTotal / 6. Sunday gets 0.
//   Cumulative goal (what you should be at by end of day N) is computed
//   client-side in the chart's hover tooltip, not here.
//
// Week view (month or quarter window):
//   Each bucket spans one week. Goal = sum of all-region forecasts for that
//   exact ISO week from forecastMap.
//
// forecastMap is keyed as `region|windowKey`. Empty map = all goals 0 =
// goal line hidden by the chart.
function assignGoals(
  buckets: ComboChartBucket[],
  view: ComboWindow,
  forecastMap: Map<string, number>,
): void {
  // Custom window: match the pattern of whichever grain customBuckets picked.
  // Daily buckets => workday pace; weekly or monthly buckets => sum weekly
  // forecasts for all Mondays inside the bucket.
  if (view === 'custom' && buckets.length > 0) {
    // Detect daily by same start/end date on each bucket.
    const isDaily = buckets.every(b => b.startDate === b.endDate);
    if (isDaily) {
      // No single weekKey anchor -- derive per-day from that day's own week.
      for (const b of buckets) {
        const d = new Date(b.startDate + 'T00:00:00');
        const dow = d.getDay();
        if (dow === 0) { b.goal = 0; continue; }
        const weekTotal = weeklyForecastTotal(isoWeekKey(d), forecastMap);
        b.goal = getWorkdayGoal(weekTotal);
      }
      return;
    }
    for (const b of buckets) {
      const first = new Date(b.startDate + 'T00:00:00');
      const last  = new Date(b.endDate   + 'T00:00:00');
      let sum = 0;
      const cur = mondayOf(first);
      if (cur < first) cur.setDate(cur.getDate() + 7);
      while (cur <= last) {
        sum += weeklyForecastTotal(isoWeekKey(cur), forecastMap);
        cur.setDate(cur.getDate() + 7);
      }
      b.goal = sum;
    }
    return;
  }
  if (view === 'week' || view === 'last_week') {
    const weekKey = isoWeekKey(new Date(buckets[0].startDate + 'T00:00:00'));
    const weekTotal = weeklyForecastTotal(weekKey, forecastMap);
    const dailyGoal = getWorkdayGoal(weekTotal); // weekTotal / 6
    for (const b of buckets) {
      const d = new Date(b.startDate + 'T00:00:00');
      const dow = d.getDay(); // 0=Sun, 6=Sat
      b.goal = dow === 0 ? 0 : dailyGoal; // Sun off; Mon-Sat on
    }
  } else if (view === 'year') {
    // Annual view: monthly buckets. Sum weekly manual forecasts for every
    // Monday that falls inside the bucket's month.
    for (const b of buckets) {
      const first = new Date(b.startDate + 'T00:00:00');
      const last  = new Date(b.endDate   + 'T00:00:00');
      let sum = 0;
      const cur = mondayOf(first);
      if (cur < first) cur.setDate(cur.getDate() + 7);
      while (cur <= last) {
        sum += weeklyForecastTotal(isoWeekKey(cur), forecastMap);
        cur.setDate(cur.getDate() + 7);
      }
      b.goal = sum;
    }
  } else {
    // Month / quarter: one bucket per week. Goal = that week's manual forecast total.
    for (const b of buckets) {
      const d = new Date(b.startDate + 'T00:00:00');
      const weekKey = isoWeekKey(d);
      b.goal = weeklyForecastTotal(weekKey, forecastMap);
    }
  }
}

// forecastMap: pre-fetched from Supabase region_forecasts. If not supplied (or empty),
// goal values will all be 0 and the goal line will be hidden by the chart.
export function buildComboChart(
  view: ComboWindow,
  today: Date = new Date('2026-11-26'),
  blitzes: BlitzEntry[] = [],
  forecastMap: Map<string, number> = new Map(),
  custom?: CustomRange,
): ComboChartBucket[] {
  const range = windowRange(view, today, custom);
  const y = today.getFullYear();
  const m = today.getMonth();
  const q = Math.ceil((m + 1) / 3);

  // Build buckets
  let buckets: ComboChartBucket[];
  if (view === 'custom' && custom?.start && custom?.end) {
    buckets = customBuckets(custom.start, custom.end);
  } else if (view === 'week' || view === 'last_week') {
    // last_week range is already set; walk back one week for the Monday start
    const anchor = view === 'last_week'
      ? (() => { const d = new Date(today); d.setDate(d.getDate() - 7); return d; })()
      : today;
    buckets = weekBuckets(mondayOf(anchor));
  } else if (view === 'month') {
    buckets = monthBuckets(y, m);
  } else if (view === 'year') {
    buckets = yearBuckets(y);
  } else {
    buckets = quarterBuckets(y, q);
  }

  // Fill actuals from MOCK_BOOKINGS.
  // Exclude Unassigned region: Solrite + unmatched reps don't count on the
  // Big Board region-attributed chart; they live on the financier table only.
  // Separately tally Solrite rows so the opt-in toggle can surface them.
  for (const b of MOCK_BOOKINGS) {
    if (b.date < range.start || b.date > range.end) continue;
    const bucket = buckets.find(bk => b.date >= bk.startDate && b.date <= bk.endDate);
    if (!bucket) continue;

    if (b.region === 'Unassigned' && b.financier === 'Solrite') {
      // Solrite-only count: not part of `actual` unless toggle is on (handled in chart)
      bucket.solrite++;
      continue;
    }

    if (b.region === 'Unassigned') continue; // non-Solrite unassigned: skip entirely

    bucket.actual++;
    // Use is_battery_only flag directly rather than product_mix string compare
    if (b.is_battery_only) bucket.batteryOnly++;
    else if (b.lane === 'Direct') bucket.direct++;
    else if (b.lane === '3rd Party') bucket.thirdParty++;
    else bucket.hvac++;
    // Per-region tally (Unassigned already excluded above)
    bucket.byRegion[b.region] = (bucket.byRegion[b.region] ?? 0) + 1;
    // Per-region lane split
    const slot = bucket.byRegionLane[b.region] ?? { direct: 0, thirdParty: 0, hvac: 0, batteryOnly: 0 };
    if (b.is_battery_only) slot.batteryOnly++;
    else if (b.lane === 'Direct') slot.direct++;
    else if (b.lane === '3rd Party') slot.thirdParty++;
    else slot.hvac++;
    bucket.byRegionLane[b.region] = slot;
  }

  // Assign weekly-based goal values to each bucket
  assignGoals(buckets, view, forecastMap);

  // Company sales forecast (Exhibit A, state x month). Apportions each month's
  // total across its workdays and sums the daily rate for each bucket's range.
  for (const b of buckets) {
    b.companyForecast = companyForecastForRange(b.startDate, b.endDate);
  }

  // Week / Last Week override: use the week's home-month total / 4 as the
  // weekly target, then divide by 6 so Mon-Sat sit flat at the daily pace and
  // Sunday is zero -- matches how the Goal line runs.
  if (view === 'week' || view === 'last_week') {
    const weeklyTotal = companyWeeklyTotal(new Date(buckets[0].startDate + 'T00:00:00'));
    const dailyRate = weeklyTotal / 6;
    for (const b of buckets) {
      const dow = new Date(b.startDate + 'T00:00:00').getDay(); // 0 = Sun
      b.companyForecast = dow === 0 ? 0 : dailyRate;
    }
  }

  return buckets;
}

// ---------------------------------------------------------------------------
// Region goal helpers for the combo chart region filter
// ---------------------------------------------------------------------------

// Returns a Record<region, goal> for each non-Unassigned FORECAST_REGIONS entry.
// Day view (week): goal = weekly_forecast / 6 (Mon-Sat workday pace).
// Week view (month / quarter): goal = weekly total (bucket = one week).
// forecastMap keyed as `region|windowKey` (same as rest of system).
export function fetchRegionGoals(
  view: ComboWindow,
  today: Date,
  forecastMap: Map<string, number>,
): Record<string, number> {
  const wKey = windowKey(view, today);
  const result: Record<string, number> = {};
  for (const region of FORECAST_REGIONS) {
    if (region === 'Unassigned') continue;
    const weekly = forecastMap.get(`${region}|${wKey}`) ?? 0;
    result[region] = view === 'week' ? getWorkdayGoal(weekly) : weekly;
  }
  return result;
}

// Returns the sorted list of regions that have at least one actual booking OR a
// non-zero forecast in the given window. Used to determine which chips to show.
export function availableRegionsForWindow(
  buckets: ComboChartBucket[],
  regionGoals: Record<string, number>,
): string[] {
  const regionSet = new Set<string>();
  // Regions with actuals
  for (const bucket of buckets) {
    for (const region of Object.keys(bucket.byRegion)) {
      if (bucket.byRegion[region] > 0) regionSet.add(region);
    }
  }
  // Regions with a non-zero goal
  for (const [region, goal] of Object.entries(regionGoals)) {
    if (goal > 0) regionSet.add(region);
  }
  return [...regionSet].sort();
}

// ---------------------------------------------------------------------------
// Section B: Sales vs Forecast per Region (booking counts)
// ---------------------------------------------------------------------------

export interface RegionForecastRow {
  region: string;
  // windowKey is the period key for this row's forecast, e.g. "2026-W49",
  // "2026-11", "2026-Q4". Replaces the old `quarter` field.
  windowKey: string;
  actualBookings: number;
  forecastBookings: number | null;  // null = no manual forecast entered yet
  varianceCount: number | null;     // null when forecast is null
  variancePct: number | null;       // null when forecast is null
  // Per-lane split of actualBookings inside this window. Used by the
  // expand-row UI in ForecastTable so Samuel can see which type drove the
  // region's result. Mirrors the Big Board lane math (battery_only first,
  // then dealer_channel).
  laneCounts: {
    direct:      number;
    thirdParty:  number;
    hvac:        number;
    batteryOnly: number;
  };
  // v15: per-vertical actuals and stored forecasts. Each vertical cell
  // in the expanded row is independently editable; the region-level
  // `forecastBookings` becomes the sum of these when any are set.
  verticalRows?: Array<{
    vertical: string;        // 'Direct' | '3rd Party' | 'HVAC' | 'Battery Only' | 'Solrite' | 'Direct Solrite'
    actualBookings: number;
    forecastBookings: number | null;
  }>;
  // Company baseline forecast rows (e.g. the 81.75/wk Company target) are not
  // editable in the UI, even for salesops role.
  isReadonly?: boolean;
}

export interface ForecastTableData {
  // windowKey is what was active in the picker, e.g. "2026-W49"
  windowKey: string;
  // Human-readable label for the active window, e.g. "This Week"
  windowLabel: string;
  // forecastGrain describes what period the forecasts cover
  forecastGrain: string;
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

const WINDOW_LABEL_MAP: Record<ComboWindow, string> = {
  week:      'This Week',
  last_week: 'Last Week',
  month:     'This Month',
  quarter:   'This Quarter',
  year:      'This Year',
  custom:    'Custom Range',
};

// Returns a human-readable date range label like "Mon Nov 23 -- Sun Nov 29"
// using two hyphens as separator per hard rule (no em dashes).
// v15: weekly windows get the "WW49" tag appended, e.g. "Mon Nov 30 -- Sun Dec 6 -- WW49".
export function windowRangeLabel(window: ComboWindow, today: Date, custom?: CustomRange): string {
  const range = windowRange(window, today, custom);
  const fmt = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric',
    });
  const base = `${fmt(range.start)} -- ${fmt(range.end)}`;
  if (window === 'week' || window === 'last_week') {
    const wk = isoWeekKey(new Date(range.start + 'T00:00:00'));
    return `${base} -- ${wwLabel(wk)}`;
  }
  return base;
}

// "2026-W49" -> "WW49"
export function wwLabel(isoWeek: string): string {
  const m = isoWeek.match(/W(\d+)$/);
  return m ? `WW${m[1]}` : isoWeek;
}

// Prorated forecast across any date range (inclusive YYYY-MM-DD).
// For each ISO week touched, add weekly_forecast * (overlap_days / 7).
// Returns { total, isPartial } where isPartial = true when any week has < 7 overlap days.
// weeklyLookup: (regionOrNull, isoWeek) => number | null  — null means "no forecast entered"
export function prorateForecast(
  start: string,
  end: string,
  weeklyLookup: (isoWeek: string) => number | null,
): { total: number; isPartial: boolean; weeksTouched: number } {
  const startD = new Date(start + 'T00:00:00Z');
  const endD = new Date(end + 'T00:00:00Z');
  let total = 0;
  let isPartial = false;
  const seen = new Set<string>();
  // iterate days, group by ISO week
  const weekOverlap = new Map<string, number>();
  const cur = new Date(startD);
  while (cur <= endD) {
    const wk = isoWeekKey(cur);
    weekOverlap.set(wk, (weekOverlap.get(wk) ?? 0) + 1);
    seen.add(wk);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  for (const [wk, days] of weekOverlap) {
    if (days < 7) isPartial = true;
    const weekly = weeklyLookup(wk);
    if (weekly == null) continue;
    total += weekly * (days / 7);
  }
  return { total, isPartial, weeksTouched: seen.size };
}

// forecastMap: pre-fetched from Supabase region_forecasts (keyed as `region|windowKey`).
// If not supplied, all forecast cells show "--" (not yet entered).
export function buildForecastTable(
  view: ComboWindow = 'week',
  today: Date = new Date('2026-11-26'),
  forecastMap: Map<string, number> = new Map(),
  custom?: CustomRange,
): ForecastTableData {
  const wKey = windowKey(view, today, custom);
  const range = windowRange(view, today, custom);

  // Compute actual booking counts from MOCK_BOOKINGS within the window date range.
  // Exclude Unassigned region (lives on financier table only).
  const actualByRegion = new Map<string, number>();
  type LaneSplit = { direct: number; thirdParty: number; hvac: number; batteryOnly: number };
  const laneByRegion = new Map<string, LaneSplit>();
  const emptySplit = (): LaneSplit => ({ direct: 0, thirdParty: 0, hvac: 0, batteryOnly: 0 });
  // v15: per-vertical actuals (tag-based so Direct Solrite counts under Direct AND Solrite).
  // 'Hollows' is included so a forecast can be entered per region, but no booking is ever
  // tagged 'Hollows' — the UI hides Hollows rows outside edit mode.
  const VERTICALS = ['Direct', '3rd Party', 'HVAC', 'Battery Only', 'Solrite', 'Direct Solrite', 'Hollows'] as const;
  const verticalActualsByRegion = new Map<string, Map<string, number>>();
  for (const b of MOCK_BOOKINGS) {
    if (b.region === 'Unassigned') continue;
    if (b.date >= range.start && b.date <= range.end) {
      actualByRegion.set(b.region, (actualByRegion.get(b.region) ?? 0) + 1);
      const split = laneByRegion.get(b.region) ?? emptySplit();
      if (b.is_battery_only) split.batteryOnly++;
      else if (b.lane === 'Direct')     split.direct++;
      else if (b.lane === '3rd Party')  split.thirdParty++;
      else if (b.lane === 'HVAC')       split.hvac++;
      laneByRegion.set(b.region, split);
      // v15: per-vertical tally inside the region breakdown table uses
      // primary_vertical (mutually exclusive) so a Direct Solrite deal shows
      // up in exactly one row, not three. The inclusive tag-based matching
      // is reserved for the top-of-page filter chips.
      const vMap = verticalActualsByRegion.get(b.region) ?? new Map<string, number>();
      const primary = b.primary_vertical as string | undefined;
      if (primary) vMap.set(primary, (vMap.get(primary) ?? 0) + 1);
      verticalActualsByRegion.set(b.region, vMap);
    }
  }

  // For week / last_week views: forecast = single weekly entry keyed by windowKey.
  // For quarter / year views: aggregate = sum of weekly forecasts whose Monday
  // falls inside the window range. Keeps a rollup number so the table stays
  // useful even though edits still live at the weekly grain.
  const isRollupView = view === 'quarter' || view === 'year' || view === 'custom';
  const weekKeysInRange: string[] = [];
  // Share of each week that counts. Quarter / year take whole weeks; a custom
  // range prorates by the days of each week that fall inside it (one day of a
  // 70/wk forecast is 10), matching how the goal line is prorated.
  const weekWeight = new Map<string, number>();
  if (isRollupView) {
    const cur = mondayOf(new Date(range.start + 'T00:00:00'));
    const last = new Date(range.end + 'T00:00:00');
    while (cur <= last) {
      weekKeysInRange.push(isoWeekKey(cur));
      cur.setDate(cur.getDate() + 7);
    }
    if (view === 'custom') {
      const day = new Date(range.start + 'T00:00:00');
      while (day <= last) {
        const wk = isoWeekKey(day);
        weekWeight.set(wk, (weekWeight.get(wk) ?? 0) + 1 / 7);
        day.setDate(day.getDate() + 1);
      }
    }
  }
  const weightOf = (wk: string) => (view === 'custom' ? weekWeight.get(wk) ?? 0 : 1);
  const round1 = (n: number) => Math.round(n * 10) / 10;
  function forecastForRegion(region: string): number | null {
    if (!isRollupView) {
      const raw = forecastMap.get(`${region}|${wKey}`);
      return raw !== undefined ? raw : null;
    }
    let sum = 0;
    let found = false;
    for (const wk of weekKeysInRange) {
      const v = forecastMap.get(`${region}|${wk}`);
      if (v !== undefined) { sum += v * weightOf(wk); found = true; }
    }
    return found ? round1(sum) : null;
  }

  // v15: per-region per-vertical forecast lookup (composite window key `${wKey}:${vertical}`)
  function verticalForecastForRegion(region: string, vertical: string): number | null {
    if (!isRollupView) {
      const raw = forecastMap.get(`${region}|${wKey}:${vertical}`);
      return raw !== undefined ? raw : null;
    }
    let sum = 0;
    let found = false;
    for (const wk of weekKeysInRange) {
      const v = forecastMap.get(`${region}|${wk}:${vertical}`);
      if (v !== undefined) { sum += v * weightOf(wk); found = true; }
    }
    return found ? round1(sum) : null;
  }

  // Use FORECAST_REGIONS so all regions with a forecast line show up even if
  // actuals are zero. Exclude 'Unassigned' and 'Company' (Company is a
  // top-level roll-up, not a region — its weekly goal is split evenly across
  // the remaining regions as a baseline when no explicit forecast is set).
  const regionList = FORECAST_REGIONS.filter(r => r !== 'Unassigned' && r !== 'Company');

  // v15: Company share baseline. 81.75/wk Company goal splits evenly across
  // the non-Unassigned regions. For rollup views it scales by weeks in range.
  function companyShareFor(): number | null {
    if (regionList.length === 0) return null;
    if (!isRollupView) {
      const c = forecastMap.get(`Company|${wKey}`);
      return c !== undefined ? c / regionList.length : null;
    }
    let sum = 0;
    let found = false;
    for (const wk of weekKeysInRange) {
      const c = forecastMap.get(`Company|${wk}`);
      if (c !== undefined) { sum += c * weightOf(wk); found = true; }
    }
    return found ? round1(sum / regionList.length) : null;
  }
  const companyShare = companyShareFor();

  const rows: RegionForecastRow[] = regionList
    .map(region => {
      // v15: build per-vertical rows first; region-level forecast is sum of
      // vertical forecasts when any are set, otherwise the stored region-level
      // forecast, otherwise the Company even-share baseline.
      const vActuals = verticalActualsByRegion.get(region) ?? new Map<string, number>();
      const verticalRows = VERTICALS.map(v => ({
        vertical: v,
        actualBookings: vActuals.get(v) ?? 0,
        forecastBookings: verticalForecastForRegion(region, v),
      }));
      const anyVerticalForecastSet = verticalRows.some(r => r.forecastBookings !== null);
      const regionLevelForecast = forecastForRegion(region);
      const forecastBookings = anyVerticalForecastSet
        ? verticalRows.reduce((s, r) => s + (r.forecastBookings ?? 0), 0)
        : (regionLevelForecast !== null ? regionLevelForecast : companyShare);
      const actualBookings = actualByRegion.get(region) ?? 0;
      const varianceCount = forecastBookings !== null ? round1(actualBookings - forecastBookings) : null;
      const variancePct = (forecastBookings !== null && forecastBookings > 0)
        ? Math.round((actualBookings - forecastBookings) / forecastBookings * 1000) / 10
        : null;
      const laneCounts = laneByRegion.get(region) ?? emptySplit();
      return {
        region, windowKey: wKey, actualBookings, forecastBookings, varianceCount, variancePct,
        laneCounts, verticalRows,
      };
    }).sort((a, b) => b.actualBookings - a.actualBookings);

  const totalActual = rows.reduce((s, r) => s + r.actualBookings, 0);
  // Total forecast: sum only regions that have a manual forecast entered
  const rowsWithForecast = rows.filter(r => r.forecastBookings !== null);
  const totalForecast = rowsWithForecast.length > 0
    ? round1(rowsWithForecast.reduce((s, r) => s + (r.forecastBookings as number), 0))
    : null;
  const totalVarianceCount = totalForecast !== null ? round1(totalActual - totalForecast) : null;
  const totalVariancePct = (totalForecast !== null && totalForecast > 0)
    ? Math.round((totalActual - totalForecast) / totalForecast * 1000) / 10
    : null;

  const windowLabel = WINDOW_LABEL_MAP[view];
  const forecastGrain = isRollupView
    ? `manual entry per division, aggregated across ${weekKeysInRange.length} week${weekKeysInRange.length === 1 ? '' : 's'} (${wKey})`
    : `manual entry per division, ${windowLabel.toLowerCase()} (${wKey})`;

  return {
    windowKey: wKey,
    windowLabel,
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

// All quarters forecast comparison (for multi-quarter chart).
// Passes 'quarter' view with synthetic dates anchored to Q1-Q4 of the current year.
// Judgment call: this function is not currently wired to any UI surface, but
// kept for future use. Passes today as the last day of each quarter so the key
// resolves to the right quarter string.
export function buildAllQuartersForecast(year: number = 2026): ForecastTableData[] {
  return BOOKING_QUARTERS
    .filter(q => q.startsWith(String(year)))
    .map(q => {
      const qNum = Number(q.split('-Q')[1]);
      // Last day of that quarter
      const lastMonthOfQ = qNum * 3 - 1; // 0-based
      const lastDay = new Date(year, lastMonthOfQ + 1, 0);
      return buildForecastTable('quarter', lastDay);
    });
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
