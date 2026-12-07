// Mock EPC Installs data for the Big Board EPC Installs tab.
//
// Shape mirrors what Ashley's "Weekly Install by EPC" sheet tracks:
// per-EPC per-week scheduled count (from Merdeka when wired), actual
// installed count (from Merdeka), Ashley's projected count (editable;
// defaults to scheduled when she doesn't type one), and a push-add row
// below that captures what was scheduled or dropped AFTER the week
// started (can go negative).
//
// Product types drive the ASP used to turn install count into revenue.
// ASPs are editable per week; presets are available from a small menu
// (e.g. "trailing 4-wk avg", "YTD avg", "last paid install").
//
// HVAC: Tetra HVAC rolls up into a single 'HVAC' row (Samuel asked to
// not separate them for now). Empower and EMPWR are distinct companies
// and stay separate.
//
// When the Merdeka pull lands, swap MOCK_EPC_INSTALL_WEEKS for the live
// query results. Everything downstream reads this shape.

export type EpcProductType = 'EPC' | 'HVAC';

export interface EpcWeekRow {
  epc: string;                    // display name e.g. 'EMPWR', 'HVAC', 'PlugPV'
  product_type: EpcProductType;
  scheduled: number;              // # scheduled (pre-week, from Merdeka)
  actual_installed: number;       // # actually installed to date (from Merdeka)
  projected_override: number | null; // Ashley's manual projection; null = use scheduled
  push_add: number;               // net adds after week started (can be negative)
}

export interface EpcWeek {
  iso_week: string;               // 'YYYY-Www'
  week_label: string;             // 'WW49' etc.
  date_range: string;             // '11/30 - 12/6'
  rows: EpcWeekRow[];
  asp: Record<EpcProductType, number>;      // editable per week
  asp_presets: Record<EpcProductType, Array<{ label: string; value: number }>>;
}

const DEFAULT_ASP: Record<EpcProductType, number> = {
  EPC:  12238,
  HVAC: 7000,
};

const DEFAULT_PRESETS: Record<EpcProductType, Array<{ label: string; value: number }>> = {
  EPC: [
    { label: 'Current ($12,238)',   value: 12238 },
    { label: 'Trailing 4-wk avg',   value: 12414 },
    { label: 'YTD avg',             value: 11987 },
    { label: 'Last paid install',   value: 12550 },
  ],
  HVAC: [
    { label: 'Current ($7,000)',    value: 7000 },
    { label: 'Trailing 4-wk avg',   value: 6875 },
    { label: 'YTD avg',             value: 7120 },
  ],
};

// WW49: Nov 30 - Dec 6, 2026 (Ashley's reference week from the CSV)
const WW49: EpcWeek = {
  iso_week: '2026-W49',
  week_label: 'WW49',
  date_range: '11/30 - 12/6',
  rows: [
    { epc: 'EMPWR',       product_type: 'EPC',  scheduled: 14, actual_installed: 14, projected_override: null, push_add: 0 },
    { epc: 'Icon',        product_type: 'EPC',  scheduled: 1,  actual_installed: 1,  projected_override: null, push_add: 0 },
    { epc: 'PlugPV',      product_type: 'EPC',  scheduled: 8,  actual_installed: 8,  projected_override: null, push_add: 0 },
    { epc: 'GoodPWR',     product_type: 'EPC',  scheduled: 2,  actual_installed: 2,  projected_override: null, push_add: 0 },
    { epc: 'Savkat',      product_type: 'EPC',  scheduled: 0,  actual_installed: 0,  projected_override: null, push_add: 0 },
    { epc: 'Skyline NJ',  product_type: 'EPC',  scheduled: 0,  actual_installed: 0,  projected_override: null, push_add: 0 },
    { epc: 'SunSolar',    product_type: 'EPC',  scheduled: 3,  actual_installed: 3,  projected_override: null, push_add: 0 },
    { epc: 'Sunvena',     product_type: 'EPC',  scheduled: 0,  actual_installed: 0,  projected_override: null, push_add: 0 },
    { epc: 'HVAC',        product_type: 'HVAC', scheduled: 4,  actual_installed: 4,  projected_override: null, push_add: 0 },
  ],
  asp: { ...DEFAULT_ASP },
  asp_presets: DEFAULT_PRESETS,
};

// WW50: Dec 7 - Dec 13, 2026 (projection / currently running)
const WW50: EpcWeek = {
  iso_week: '2026-W50',
  week_label: 'WW50',
  date_range: '12/7 - 12/13',
  rows: [
    { epc: 'EMPWR',         product_type: 'EPC',  scheduled: 13, actual_installed: 2, projected_override: null, push_add: 2 },
    { epc: 'Icon',          product_type: 'EPC',  scheduled: 0,  actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'PlugPV',        product_type: 'EPC',  scheduled: 4,  actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'GoodPWR',       product_type: 'EPC',  scheduled: 3,  actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'Empower (CA)',  product_type: 'EPC',  scheduled: 0,  actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'Skyline Solar NJ', product_type: 'EPC', scheduled: 0, actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'Savkat',        product_type: 'EPC',  scheduled: 2,  actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'SunSolar',      product_type: 'EPC',  scheduled: 4,  actual_installed: 1, projected_override: null, push_add: 1 },
    { epc: 'HVAC',          product_type: 'HVAC', scheduled: 1,  actual_installed: 0, projected_override: null, push_add: 3 },
  ],
  asp: { ...DEFAULT_ASP },
  asp_presets: DEFAULT_PRESETS,
};

// WW51: Dec 14 - Dec 20, 2026 (next-week projection)
const WW51: EpcWeek = {
  iso_week: '2026-W51',
  week_label: 'WW51',
  date_range: '12/14 - 12/20',
  rows: [
    { epc: 'EMPWR',       product_type: 'EPC',  scheduled: 0, actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'Icon',        product_type: 'EPC',  scheduled: 0, actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'PlugPV',      product_type: 'EPC',  scheduled: 0, actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'GoodPWR',     product_type: 'EPC',  scheduled: 0, actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'Skyline',     product_type: 'EPC',  scheduled: 0, actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'Savkat',      product_type: 'EPC',  scheduled: 0, actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'Skyline NJ',  product_type: 'EPC',  scheduled: 0, actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'SunSolar',    product_type: 'EPC',  scheduled: 0, actual_installed: 0, projected_override: null, push_add: 0 },
    { epc: 'HVAC',        product_type: 'HVAC', scheduled: 0, actual_installed: 0, projected_override: null, push_add: 0 },
  ],
  asp: { ...DEFAULT_ASP },
  asp_presets: DEFAULT_PRESETS,
};

export const MOCK_EPC_INSTALL_WEEKS: EpcWeek[] = [WW49, WW50, WW51];

// Resolve a week by ISO key. Falls back to current-week (WW49 for now).
export function getEpcWeek(isoWeek: string): EpcWeek | null {
  return MOCK_EPC_INSTALL_WEEKS.find(w => w.iso_week === isoWeek) ?? null;
}

// All known weeks (for the week picker).
export const EPC_WEEK_OPTIONS = MOCK_EPC_INSTALL_WEEKS.map(w => ({
  value: w.iso_week,
  label: `${w.week_label} (${w.date_range})`,
}));

// Derived numbers for a week: projected per row = projected_override ?? scheduled.
// Each row's revenue uses the week's ASP for its product_type.
// Push add revenue uses the same ASP (user asked for a combined-view toggle).
export interface EpcRowDerived extends EpcWeekRow {
  projected: number;              // override ?? scheduled
  scheduled_revenue: number;
  actual_revenue: number;
  projected_revenue: number;
  push_add_revenue: number;
  potential: number;              // projected + push_add (count)
  potential_revenue: number;      // projected_revenue + push_add_revenue
}

export function deriveRows(week: EpcWeek): EpcRowDerived[] {
  return week.rows.map(r => {
    const asp = week.asp[r.product_type];
    const projected = r.projected_override ?? r.scheduled;
    return {
      ...r,
      projected,
      scheduled_revenue: r.scheduled * asp,
      actual_revenue: r.actual_installed * asp,
      projected_revenue: projected * asp,
      push_add_revenue: r.push_add * asp,
      potential: projected + r.push_add,
      potential_revenue: (projected + r.push_add) * asp,
    };
  });
}

export interface EpcWeekTotals {
  scheduled: number;
  actual: number;
  projected: number;
  push_add: number;
  potential: number;
  scheduled_revenue: number;
  actual_revenue: number;
  projected_revenue: number;
  push_add_revenue: number;
  potential_revenue: number;
  // Split per product type for the mini run-rate tiles on the right.
  by_product: Record<EpcProductType, {
    scheduled: number; actual: number; projected: number; push_add: number;
    scheduled_revenue: number; actual_revenue: number; projected_revenue: number; push_add_revenue: number;
  }>;
}

export function totalsFor(week: EpcWeek): EpcWeekTotals {
  const rows = deriveRows(week);
  const base: EpcWeekTotals = {
    scheduled: 0, actual: 0, projected: 0, push_add: 0, potential: 0,
    scheduled_revenue: 0, actual_revenue: 0, projected_revenue: 0,
    push_add_revenue: 0, potential_revenue: 0,
    by_product: {
      EPC:  { scheduled: 0, actual: 0, projected: 0, push_add: 0, scheduled_revenue: 0, actual_revenue: 0, projected_revenue: 0, push_add_revenue: 0 },
      HVAC: { scheduled: 0, actual: 0, projected: 0, push_add: 0, scheduled_revenue: 0, actual_revenue: 0, projected_revenue: 0, push_add_revenue: 0 },
    },
  };
  for (const r of rows) {
    base.scheduled += r.scheduled;
    base.actual += r.actual_installed;
    base.projected += r.projected;
    base.push_add += r.push_add;
    base.potential += r.potential;
    base.scheduled_revenue += r.scheduled_revenue;
    base.actual_revenue += r.actual_revenue;
    base.projected_revenue += r.projected_revenue;
    base.push_add_revenue += r.push_add_revenue;
    base.potential_revenue += r.potential_revenue;
    const pt = base.by_product[r.product_type];
    pt.scheduled += r.scheduled;
    pt.actual += r.actual_installed;
    pt.projected += r.projected;
    pt.push_add += r.push_add;
    pt.scheduled_revenue += r.scheduled_revenue;
    pt.actual_revenue += r.actual_revenue;
    pt.projected_revenue += r.projected_revenue;
    pt.push_add_revenue += r.push_add_revenue;
  }
  return base;
}
