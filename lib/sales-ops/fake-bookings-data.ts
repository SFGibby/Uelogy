// Bookings data loader for the Big Board / Bookings surface.
// Source: lib/sales-ops/big-board-mock-data.json (synthetic dataset, safe to commit).
// No real rep names, customer names, or financial data from production.
// Blitzes are not here: they live in Supabase (lib/sales-ops/blitz-store.ts).
// ISO week + window helpers live in lib/sales-ops/windows.ts.

import type {
  BookingEntry,
  BookingLane,
  BookingProductMix,
  BookingVertical,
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
  sales_partner?: string | null;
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

// Forecast regions: every region with a forecast row or a booking. v38 added
// Cobalt as a region with bookings but no forecast rows.
export const FORECAST_REGIONS: string[] = [
  ...new Set([
    ...rawData.forecast.map(f => f.region),
    ...rawData.bookings_fact.map(b => b.region),
  ].filter(Boolean)),
].sort();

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
  // Solrite = Solrite gave us the deal; Direct Solrite = our rep sold a Solrite
  // deal (sales partner SunPower). The export calls every Solrite deal Direct.
  if (channel === 'Direct' && fin === 'solrite') {
    if ((raw.sales_partner ?? '').toLowerCase() === 'sunpower') tags.push('Direct', 'Solrite', 'Direct Solrite');
    else tags.push('Solrite');
  } else if (channel === 'Direct') {
    tags.push('Direct');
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
