// Bookings data loader for the Big Board / Bookings surface.
// Source: lib/sales-ops/big-board-mock-data.json (synthetic dataset, safe to commit).
// No real rep names, customer names, or financial data from production.
//
// NOTE: MOCK_BLITZES is kept synthetic (8 entries) because the JSON has 0 blitz rows.
// Visual continuity requires blitz cards to render. Swap when real blitz data is ready.

import type {
  BookingEntry,
  BookingLane,
  BookingProductMix,
  BookingVertical,
  RegionForecast,
  BlitzEntry,
} from './types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const rawData = require('./big-board-mock-data.json') as {
  bookings_fact: RawBooking[];
  forecast: RawForecast[];
  blitzes: unknown[];
};

// ---------------------------------------------------------------------------
// Raw shapes coming off the JSON (snake_case, matches bookings_fact contract)
// ---------------------------------------------------------------------------

interface RawBooking {
  booking_id: string;
  deal_id: string | null;
  booked_at: string;
  booked_date: string;
  booked_iso_week: string;
  booked_iso_year: number;
  fiscal_quarter: string;
  region: string;
  source_region?: string | null;  // v2 field (renamed from division)
  division?: string | null;        // v1 legacy, kept for backward compat
  team: string;
  rep_id: string;
  rep_name: string;
  dealer_channel: string;
  product_mix: string;
  is_battery_only: boolean;
  financier: string | null;
  epc: string | null;
  state: string | null;
  template_id: string | null;
  signed_at: string | null;
  installed_at: string | null;
  cancelled_at: string | null;
  status_current: string;
  current_contract_value_usd: number;
  date_basis?: string | null;  // v3: 'signed' | 'created' | etc. — which date is booked_date derived from
  primary_vertical?: string | null;    // v15
  vertical_tags?: string[] | null;     // v15
  customer_name?: string | null;       // v15 (HVAC drilldown only)
}

interface RawForecast {
  region: string;
  iso_week: string;
  forecast_bookings: number;
  source: string;
  basis: string;
  created_at: string;
  primary_vertical?: string | null;   // v15
  is_readonly?: boolean;              // v15
}

// ---------------------------------------------------------------------------
// Dimension tables derived from actual data
// ---------------------------------------------------------------------------

export const BOOKING_REGIONS: string[] = [
  ...new Set(rawData.bookings_fact.map(b => b.region).filter(Boolean)),
].sort();

// Forecast regions are a superset of bookings_fact regions
export const FORECAST_REGIONS: string[] = [
  ...new Set(rawData.forecast.map(f => f.region).filter(Boolean)),
].sort();

// Teams keyed by region, derived from actual rows
export const BOOKING_TEAMS: Record<string, string[]> = {};
for (const b of rawData.bookings_fact) {
  if (!b.region || !b.team || b.team === 'Unassigned') continue;
  if (!BOOKING_TEAMS[b.region]) BOOKING_TEAMS[b.region] = [];
  if (!BOOKING_TEAMS[b.region].includes(b.team)) BOOKING_TEAMS[b.region].push(b.team);
}

// Reps keyed by region
export const BOOKING_REPS: Record<string, string[]> = {};
for (const b of rawData.bookings_fact) {
  if (!b.region || !b.rep_name) continue;
  if (!BOOKING_REPS[b.region]) BOOKING_REPS[b.region] = [];
  if (!BOOKING_REPS[b.region].includes(b.rep_name)) BOOKING_REPS[b.region].push(b.rep_name);
}

// All quarters present in the dataset (for the quarter selector).
// Since data covers only Q4 2026, we keep the original six quarters so the
// selector still shows historical context. Quarters with no actual rows will
// show 0 actuals, which is the correct "sparse start" state per spec.
export const BOOKING_QUARTERS = [
  '2025-Q3',
  '2025-Q4',
  '2026-Q1',
  '2026-Q2',
  '2026-Q3',
  '2026-Q4',
];

// ---------------------------------------------------------------------------
// Quarter helper
// Reads fiscal_quarter from the row and falls back to calendar-derived
// quarter only if the field is missing or empty.
// ---------------------------------------------------------------------------

export function fiscalQuarterOf(row: { fiscal_quarter?: string; booked_date?: string; date?: string }): string {
  if (row.fiscal_quarter) return row.fiscal_quarter;
  const d = row.booked_date ?? row.date ?? '';
  if (!d) return '';
  const [year, month] = d.split('-').map(Number);
  return `${year}-Q${Math.ceil(month / 3)}`;
}

// ---------------------------------------------------------------------------
// Map raw booking to BookingEntry (snake_case + camelCase aliases)
// ---------------------------------------------------------------------------

// v15 fallback: derive vertical if the raw row didn't carry it
function deriveVertical(raw: RawBooking): { primary: BookingVertical; tags: BookingVertical[] } {
  const tags: BookingVertical[] = [];
  const channel = raw.dealer_channel ?? '';
  const isBatt = !!raw.is_battery_only;
  const fin = (raw.financier ?? '').toLowerCase();
  const mix = raw.product_mix ?? '';
  if (channel === 'HVAC') tags.push('HVAC');
  if (channel === '3rd Party') tags.push('3rd Party');
  if (channel === 'Direct') {
    tags.push('Direct');
    if (fin === 'solrite') { tags.push('Solrite'); tags.push('Direct Solrite'); }
  } else if (fin === 'solrite') {
    tags.push('Solrite');
  }
  if ((isBatt || mix === 'Storage Only') && channel === 'Direct' && fin !== 'solrite') tags.push('Battery Only');
  let primary: BookingVertical = 'Direct';
  if (tags.includes('HVAC')) primary = 'HVAC';
  else if (tags.includes('Direct Solrite')) primary = 'Direct Solrite';
  else if (tags.includes('Solrite')) primary = 'Solrite';
  else if (tags.includes('Battery Only') && !tags.includes('3rd Party')) primary = 'Battery Only';
  else if (tags.includes('3rd Party')) primary = '3rd Party';
  else if (tags.includes('Direct')) primary = 'Direct';
  return { primary, tags };
}

function mapBooking(raw: RawBooking): BookingEntry {
  const lane = (raw.dealer_channel ?? 'Direct') as BookingLane;
  const mix = (raw.product_mix ?? 'Solar') as BookingProductMix;
  const quarter = raw.fiscal_quarter || (() => {
    const [year, month] = (raw.booked_date ?? '').split('-').map(Number);
    return `${year}-Q${Math.ceil(month / 3)}`;
  })();
  const vertical = raw.primary_vertical && raw.vertical_tags
    ? { primary: raw.primary_vertical as BookingVertical, tags: raw.vertical_tags as BookingVertical[] }
    : deriveVertical(raw);

  return {
    // snake_case (primary)
    booking_id: raw.booking_id,
    deal_id: raw.deal_id,
    booked_at: raw.booked_at,
    booked_date: raw.booked_date,
    booked_iso_week: raw.booked_iso_week,
    booked_iso_year: raw.booked_iso_year,
    fiscal_quarter: quarter,
    region: raw.region ?? 'Unassigned',
    source_region: raw.source_region ?? raw.division ?? null,
    division: raw.source_region ?? raw.division ?? null,  // legacy alias
    team: raw.team ?? 'Unassigned',
    rep_id: raw.rep_id,
    rep_name: raw.rep_name,
    dealer_channel: lane,
    product_mix: mix,
    // Battery Only is a Direct-only lane (Sam, 2026-12-14). A battery-only deal
    // that is 3rd Party or Solrite counts in that lane instead.
    is_battery_only: !!raw.is_battery_only && lane === 'Direct' && (raw.financier ?? '').toLowerCase() !== 'solrite',
    financier: raw.financier ?? 'Unknown',
    epc: raw.epc,
    state: raw.state ?? '',
    template_id: raw.template_id,
    signed_at: raw.signed_at,
    installed_at: raw.installed_at,
    cancelled_at: raw.cancelled_at,
    status_current: (raw.status_current ?? 'booked') as BookingEntry['status_current'],
    current_contract_value_usd: raw.current_contract_value_usd ?? 0,
    primary_vertical: vertical.primary,
    vertical_tags: vertical.tags,
    customer_name: raw.customer_name ?? null,

    // camelCase aliases (downstream compat)
    id: raw.booking_id,
    date: raw.booked_date,
    quarter,
    lane,
    thirdPartyPartner: null, // not in raw data; set null
    productMix: mix,
    contractValueUsd: raw.current_contract_value_usd ?? 0,
    rep: raw.rep_name,
  };
}

export const MOCK_BOOKINGS: BookingEntry[] = rawData.bookings_fact.map(mapBooking);

// ---------------------------------------------------------------------------
// ISO week helpers (retained for booking-aggregates.ts consumers)
// ---------------------------------------------------------------------------

// Returns ISO week key "YYYY-Www" for a given Date (Monday-anchored, ISO 8601).
export function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dow = d.getUTCDay();
  const thursdayOffset = 4 - (dow === 0 ? 7 : dow);
  d.setUTCDate(d.getUTCDate() + thursdayOffset);
  const year = d.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const startOfW01 = new Date(jan4);
  startOfW01.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7));
  const weekNum = Math.round((d.getTime() - startOfW01.getTime()) / (7 * 86400000)) + 1;
  return `${year}-W${String(weekNum).padStart(2, '0')}`;
}

// Returns the Monday Date for a given ISO week key "YYYY-Www"
export function mondayOfIsoWeek(weekKey: string): Date {
  const [yearStr, wPart] = weekKey.split('-W');
  const year = Number(yearStr);
  const week = Number(wPart);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const startOfW01 = new Date(jan4);
  startOfW01.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7));
  const mon = new Date(startOfW01);
  mon.setUTCDate(mon.getUTCDate() + (week - 1) * 7);
  return mon;
}

// ---------------------------------------------------------------------------
// Forecast loader
// Reads forecast rows from the JSON. The forecast region set is wider than
// bookings_fact (adds Apex, Bouknight, Revo, Virtual Region). ForecastTable
// will show all forecast regions even if actuals are zero.
// ---------------------------------------------------------------------------

function mapForecast(raw: RawForecast): RegionForecast {
  return {
    region: raw.region,
    week: raw.iso_week,     // "YYYY-Www" format matches RegionForecast.week
    actualSales: 0,          // filled in by aggregates at render time
    forecast: raw.forecast_bookings,
    primary_vertical: (raw.primary_vertical ?? null) as RegionForecast['primary_vertical'],
    is_readonly: !!raw.is_readonly,
  };
}

export const MOCK_REGION_FORECASTS: RegionForecast[] = rawData.forecast.map(mapForecast);

// ---------------------------------------------------------------------------
// Blitz entries: cleared. All 8 synthetic rows removed per rework 2026-12-01.
// Add entries via the UI (Add Blitz) or the API POST /api/sales-ops/blitzes.
// ---------------------------------------------------------------------------

export const MOCK_BLITZES: BlitzEntry[] = [];

// ---------------------------------------------------------------------------
// DEPRECATED: In-memory write buffer for blitzes.
// Source of truth moved to Supabase blitzes table (2026-12-01).
// Use lib/sales-ops/blitz-store.ts for all reads and writes.
// These shims are kept only so any stray imports don't break the build.
// Nothing writes to them anymore.
// ---------------------------------------------------------------------------

let blitzWriteBuffer: BlitzEntry[] = [];
const deletedBlitzIds = new Set<string>();

/** @deprecated Use fetchAllBlitzes from blitz-store.ts */
export function getBlitzWriteBuffer(): BlitzEntry[] {
  return [...blitzWriteBuffer];
}

/** @deprecated Use createBlitz from blitz-store.ts */
export function pushToBlitzBuffer(entry: BlitzEntry): void {
  blitzWriteBuffer.push(entry);
}

/** @deprecated Use updateBlitz from blitz-store.ts */
export function updateInBlitzBuffer(id: string, patch: Partial<BlitzEntry>): BlitzEntry | null {
  const bufIdx = blitzWriteBuffer.findIndex(e => e.id === id);
  if (bufIdx !== -1) {
    blitzWriteBuffer[bufIdx] = { ...blitzWriteBuffer[bufIdx], ...patch, id };
    return blitzWriteBuffer[bufIdx];
  }
  const seed = MOCK_BLITZES.find(e => e.id === id);
  if (seed) {
    const updated = { ...seed, ...patch, id };
    blitzWriteBuffer.push(updated);
    deletedBlitzIds.add(id);
    return updated;
  }
  return null;
}

/** @deprecated Use deleteBlitz from blitz-store.ts */
export function deleteFromBlitzBuffer(id: string): boolean {
  const inBuf = blitzWriteBuffer.findIndex(e => e.id === id);
  if (inBuf !== -1) {
    blitzWriteBuffer.splice(inBuf, 1);
    return true;
  }
  const inSeed = MOCK_BLITZES.some(e => e.id === id);
  if (inSeed) {
    deletedBlitzIds.add(id);
    return true;
  }
  return false;
}

/** @deprecated Use fetchAllBlitzes from blitz-store.ts */
export function allBlitzes(): BlitzEntry[] {
  const seed = MOCK_BLITZES.filter(e => !deletedBlitzIds.has(e.id));
  return [...seed, ...blitzWriteBuffer];
}

// ---------------------------------------------------------------------------
// Manual forecasts -- COMPAT SHIM (deprecated).
// Source of truth moved to Supabase region_forecasts table.
// Use lib/sales-ops/region-forecast-store.ts for all reads and writes.
// These helpers are kept only so any stray imports don't break the build.
// MANUAL_FORECASTS is always empty; nothing writes to it anymore.
// ---------------------------------------------------------------------------

export const MANUAL_FORECASTS: Map<string, number> = new Map();

// v15: optional vertical scope. When vertical is passed, the key becomes
// `${region}|${windowKey}:${vertical}` so vertical-scoped forecasts are distinct
// from the region-level all-verticals forecast. No DB schema change needed —
// Supabase stores the composite key in the window_key column.
export function manualForecastKey(region: string, windowKey: string, vertical?: string | null): string {
  const base = `${region}|${windowKey}`;
  return vertical ? `${base}:${vertical}` : base;
}

// v15: round-trip helper. Pulls region, windowKey, vertical back out of a composite key.
export function parseManualForecastKey(key: string): { region: string; windowKey: string; vertical: string | null } {
  const [region, rest] = key.split('|');
  if (!rest) return { region, windowKey: '', vertical: null };
  const colonIdx = rest.indexOf(':');
  if (colonIdx === -1) return { region, windowKey: rest, vertical: null };
  return { region, windowKey: rest.slice(0, colonIdx), vertical: rest.slice(colonIdx + 1) };
}

/** @deprecated Use fetchForecast from region-forecast-store.ts */
export function getManualForecast(region: string, windowKey: string): number | null {
  const key = manualForecastKey(region, windowKey);
  const val = MANUAL_FORECASTS.get(key);
  return val !== undefined ? val : null;
}

/** @deprecated Use saveForecast from region-forecast-store.ts */
export function setManualForecast(region: string, windowKey: string, forecast: number | null): void {
  const key = manualForecastKey(region, windowKey);
  if (forecast === null) {
    MANUAL_FORECASTS.delete(key);
  } else {
    MANUAL_FORECASTS.set(key, forecast);
  }
}
