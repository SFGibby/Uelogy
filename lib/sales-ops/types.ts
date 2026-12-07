// Sales Ops spend and revenue type contract.
// Phase 1: mock shapes only. Phase 2 port to WIN wires real data sources.

export type SalesOpsRole = 'salesops' | 'leader' | 'rep' | null;

export interface LeadRecord {
  id: string;
  source: string;         // FK to LeadSource.id
  created: string;        // ISO date YYYY-MM-DD
  appointmentAt: string | null;
  bookedAt: string | null;
  installedAt: string | null;
  status: 'Unclosed' | 'In Progress' | 'Completed' | 'Cancelled';
  rep: string;            // FK to Rep.id
  revenue: number | null; // editable in MOCK_MODE; server-computed in prod via count x ASP x pullthrough
}

export interface LeadSource {
  id: string;
  name: string;
}

// One entry per purchase event in the spend ledger.
// Lead-level cost attribution: given lead.source + lead.created, find the
// latest entry where entry.source === lead.source AND entry.date <= lead.created.
// If that entry has quantity, cost per lead = amountUsd / quantity.
// If not, no attribution for that lead (null).
export interface LeadSpendEntry {
  id: string;
  source: string;         // FK to LeadSource.id
  date: string;           // ISO date YYYY-MM-DD, specific day of purchase event
  amountUsd: number;
  quantity: number | null;   // leads bought in this purchase; nullable when unknown
  note: string;
  region: string | null;
  team: string | null;
  rep: string | null;
  enteredBy: 'Sales Ops';
}

export interface AspConfig {
  mode: 'rolling_13wk_scv' | 'actual_contract_price';
  rate: number;           // computed or override ASP value
}

export interface PullthroughConfig {
  mode: 'rolling_13wk' | 'override';
  rate: number;           // 0.0 to 1.0
}

// Quarter cohort waterfall per Ruling 8.
// Three columns per cohort Q:
//   convertsSameQ: revenue where leads created AND booked in Q
//   landsLaterQ:   revenue where leads created in Q but install in Q+1 or later
//   totalRealized: cumulative revenue from that cohort regardless of booking timing
export interface QuarterCohort {
  quarter: string;        // e.g. "2026-Q3"
  leadsCreated: number;
  convertsSameQ: number;
  landsLaterQ: number;
  totalRealized: number;
}

export interface LeadSpendOverview {
  window: 'l30' | 'l90' | 'ytd' | 'all' | 'qtd' | 'last_q';
  totals: {
    spend: number;
    revenue: number;
    revenuePerSpend: number | null;    // null when spend = 0
    revenueLessSpend: number;
    costPerLead: number | null;        // null when no leads
    costPerBooking: number | null;     // null when no bookings
    costPerInstall: number | null;     // null when no installs
  };
  bySource: Array<{
    sourceId: string;
    sourceName: string;
    spend: number;
    revenue: number;
    leadCount: number;
    bookingCount: number;
    installCount: number;
  }>;
  quarterCohorts: QuarterCohort[];
}

export interface LeadSourceSpend {
  sourceId: string;
  window: LeadSpendOverview['window'];
  totals: LeadSpendOverview['totals'];
  monthlySeries: Array<{
    month: string; // 'YYYY-MM'
    spend: number;
    revenue: number;
    leadCount: number;
  }>;
  quarterCohorts: QuarterCohort[];
  ledgerEntries: LeadSpendEntry[];
}

// ---------------------------------------------------------------------------
// Bookings / Big Board types
// ---------------------------------------------------------------------------

// Sales lane type (mirrors the source HTML: D = Direct, T = 3rd Party, H = HVAC)
export type BookingLane = 'Direct' | '3rd Party' | 'HVAC';

// Product vertical. Mutually exclusive per deal for forecast math, but filter chips
// OR across them (Direct Solrite appears under both Direct and Solrite filters via tags).
// Priority when deriving primary: HVAC > Direct Solrite > Solrite > Battery Only > 3rd Party > Direct.
export type BookingVertical =
  | 'Direct'
  | '3rd Party'
  | 'HVAC'
  | 'Battery Only'
  | 'Solrite'
  | 'Direct Solrite'
  | 'Hollows';  // v15: recruitment forecast. Edit-only; hidden from display, filters, and chart.

// Product mix focus for a booking.
// Incoming data uses 'Solar', 'Solar + Storage', 'Storage Only', 'HVAC Only'.
// Legacy synthetic data used 'Solar Only', 'Solar + Battery', 'Battery Only', 'HVAC Only'.
// Both sets are valid here for backward compat.
export type BookingProductMix =
  | 'Solar Only'
  | 'Solar + Battery'
  | 'Battery Only'
  | 'HVAC Only'
  | 'Solar'
  | 'Solar + Storage'
  | 'Storage Only';

// Financier type. Realistic data uses full lender names; legacy used short labels.
// Open string to accommodate any incoming financier name without an exhaustive enum.
export type BookingFinancier = string;

// One deal / booking record.
// snake_case field names match the live data contract (bookings_fact).
// Legacy camelCase fields kept for backward compat; both sets present on all rows.
export interface BookingEntry {
  // ---- core identity (snake_case, matches bookings_fact) ----
  booking_id: string;
  deal_id: string | null;
  booked_at: string;              // ISO datetime string
  booked_date: string;            // ISO YYYY-MM-DD
  booked_iso_week: string;        // e.g. "2026-W47"
  booked_iso_year: number;
  fiscal_quarter: string;         // e.g. "2026-Q4" (use directly, do not re-derive)
  region: string;              // Big Board region (post-rollup)
  source_region?: string | null; // raw region before Big Board rollup (v2 field)
  division?: string | null;    // legacy alias for source_region
  team: string;
  rep_id: string;
  rep_name: string;
  dealer_channel: BookingLane;
  product_mix: BookingProductMix;
  is_battery_only: boolean;
  financier: BookingFinancier;
  epc: string | null;
  state: string;
  template_id: string | null;
  signed_at: string | null;       // ISO date YYYY-MM-DD
  installed_at: string | null;    // ISO date YYYY-MM-DD
  cancelled_at: string | null;    // ISO date YYYY-MM-DD
  status_current: 'booked' | 'installed' | 'cancelled';
  current_contract_value_usd: number;
  date_basis?: string | null;    // v3: 'signed' | 'created' | etc.

  // v15: product vertical
  primary_vertical: BookingVertical;
  vertical_tags: BookingVertical[];

  // v15: customer name (HVAC drilldown only; Tetra-sourced rows have this set)
  customer_name?: string | null;

  // ---- legacy camelCase aliases (populated by mapping layer in fake-bookings-data.ts) ----
  id: string;                     // alias: booking_id
  date: string;                   // alias: booked_date
  quarter: string;                // alias: fiscal_quarter
  lane: BookingLane;              // alias: dealer_channel
  thirdPartyPartner: string | null; // non-null when lane === '3rd Party' (not in raw data; set null)
  productMix: BookingProductMix;  // alias: product_mix
  contractValueUsd: number;       // alias: current_contract_value_usd
  rep: string;                    // alias: rep_name
}

// Per-region, per-week actuals vs forecast row.
// Minimum grain = week. Format: YYYY-Www (ISO week), e.g. "2026-W49".
// forecast is BOOKING COUNT (not dollars) as of the reporting rework.
// v15: forecast rows may also be keyed by primary_vertical. When vertical is
// null the row represents the all-verticals total for that region+week.
export interface RegionForecast {
  region: string;
  week: string;            // e.g. "2026-W49" (ISO week)
  actualSales: number;     // booking count (field name kept for compat)
  forecast: number;        // booking count target for that region that week
  primary_vertical?: BookingVertical | null;
  is_readonly?: boolean;   // v15: Company baseline row is non-editable
}

// Blitz focus enum.
// NOTE FOR SAMUEL: The original spec listed "3rd Party, HVAC, Battery Only, Battery Only"
// (second Battery Only appears to be a typo). I filled in "Solar" as the fourth option.
// If you meant a different channel (e.g., "Direct", "Loan Push", etc.) rename this value
// and update the BlitzFocus type and BlitzEntry below.
export type BlitzFocus = '3rd Party' | 'HVAC' | 'Battery Only' | 'Direct';

// One blitz event entry.
// Only region is required. All other fields are optional.
export interface BlitzEntry {
  id: string;
  region: string;
  startDate?: string;             // ISO YYYY-MM-DD
  endDate?: string;               // ISO YYYY-MM-DD
  state?: string | null;          // 2-letter US state code, e.g. "CA"
  forecastedBookings?: number | null; // booking count target (not USD)
  focus?: BlitzFocus[];           // multi-select; empty array = no focus set
}
