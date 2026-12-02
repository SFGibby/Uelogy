// Synthetic bookings data for the Big Board / Bookings surface.
// No real rep names, customer names, dealer names, or territory names.
// All generic labels (Region A-D, Team A-1, Rep 001, etc.).
// Safe to commit. Used only in Uelogy dev surface.

import type {
  BookingEntry,
  BookingLane,
  BookingProductMix,
  BookingFinancier,
  RegionForecast,
  BlitzEntry,
  BlitzFocus,
} from './types';

// ---------------------------------------------------------------------------
// Dimension tables
// ---------------------------------------------------------------------------

export const BOOKING_REGIONS = ['Region A', 'Region B', 'Region C', 'Region D'] as const;

export const BOOKING_TEAMS: Record<string, string[]> = {
  'Region A': ['Team A-1', 'Team A-2', 'Team A-3'],
  'Region B': ['Team B-1', 'Team B-2'],
  'Region C': ['Team C-1', 'Team C-2', 'Team C-3'],
  'Region D': ['Team D-1', 'Team D-2'],
};

// 20 synthetic reps per region (60 total, keyed by region)
function makeReps(region: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => `Rep ${region.replace('Region ', '')}-${String(i + 1).padStart(2, '0')}`);
}

export const BOOKING_REPS: Record<string, string[]> = {
  'Region A': makeReps('Region A', 18),
  'Region B': makeReps('Region B', 14),
  'Region C': makeReps('Region C', 16),
  'Region D': makeReps('Region D', 12),
};

const THIRD_PARTY_PARTNERS = ['Partner Alpha', 'Partner Beta', 'Partner Gamma', 'Partner Delta'];

const STATES_BY_REGION: Record<string, string[]> = {
  'Region A': ['OR', 'WA', 'CA', 'NV'],
  'Region B': ['CO', 'UT', 'ID', 'MT'],
  'Region C': ['TX', 'NM', 'AZ', 'OK'],
  'Region D': ['PA', 'OH', 'VA', 'NC', 'MD'],
};

const LANES: BookingLane[] = ['Direct', '3rd Party', 'HVAC'];
const PRODUCT_MIXES: BookingProductMix[] = ['Solar Only', 'Solar + Battery', 'Battery Only', 'HVAC Only'];
const FINANCIERS: BookingFinancier[] = ['Cash', 'Loan A', 'Loan B', 'Lease A', 'Lease B', 'PPA'];

// ---------------------------------------------------------------------------
// Deterministic pseudorandom generator (no Math.random so data is stable
// between renders and builds)
// ---------------------------------------------------------------------------

function seededRand(seed: number) {
  let s = seed;
  return function next(): number {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0x100000000;
  };
}

function pick<T>(arr: readonly T[] | T[], r: () => number): T {
  return arr[Math.floor(r() * arr.length)];
}

function pickWeighted<T>(items: T[], weights: number[], r: () => number): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let v = r() * total;
  for (let i = 0; i < items.length; i++) {
    v -= weights[i];
    if (v <= 0) return items[i];
  }
  return items[items.length - 1];
}

// ---------------------------------------------------------------------------
// Quarter helpers
// ---------------------------------------------------------------------------

// Q1 = Jan-Mar, Q2 = Apr-Jun, Q3 = Jul-Sep, Q4 = Oct-Dec
function quarterOf(date: string): string {
  const [year, month] = date.split('-').map(Number);
  const q = Math.ceil(month / 3);
  return `${year}-Q${q}`;
}

function quarterStart(quarter: string): Date {
  const [year, q] = quarter.split('-Q').map(Number);
  const month = (q - 1) * 3; // 0-based month
  return new Date(year, month, 1);
}

function quarterEnd(quarter: string): Date {
  const [year, q] = quarter.split('-Q').map(Number);
  const month = q * 3; // 0-based month of first day after quarter end
  return new Date(year, month, 0); // last day of previous month
}

// Last 6 quarters ending with Q4 2026
export const BOOKING_QUARTERS = [
  '2025-Q3',
  '2025-Q4',
  '2026-Q1',
  '2026-Q2',
  '2026-Q3',
  '2026-Q4',
];

// Date range for all 6 quarters: 2025-07-01 to 2026-12-27
// Q4 2026 is in progress (today is 2026-11-26)
const DATA_START = new Date(2025, 6, 1);  // 2025-07-01
const DATA_END = new Date(2026, 10, 26);  // 2026-11-26 (today)

// ---------------------------------------------------------------------------
// Generate ~400 synthetic bookings
// ---------------------------------------------------------------------------

function generateBookings(): BookingEntry[] {
  const rand = seededRand(0xdeadbeef);
  const entries: BookingEntry[] = [];

  // Spread entries across the date range
  const totalDays = Math.round((DATA_END.getTime() - DATA_START.getTime()) / 86400000);

  // Per-region volume weights (Region C is busiest)
  const regionWeights = [0.22, 0.20, 0.33, 0.25];

  // Lane weights: Direct 55%, 3rd Party 38%, HVAC 7%
  const laneWeights = [0.55, 0.38, 0.07];

  // Product mix weights by lane
  const productWeightsByLane: Record<BookingLane, number[]> = {
    'Direct':    [0.5, 0.35, 0.05, 0.10],
    '3rd Party': [0.6, 0.30, 0.05, 0.05],
    'HVAC':      [0.0, 0.0,  0.0,  1.0],
  };

  // Financier weights
  const financierWeights = [0.12, 0.28, 0.22, 0.18, 0.12, 0.08];

  // Contract value ranges by lane (USD)
  function contractValue(lane: BookingLane, r: () => number): number {
    if (lane === 'HVAC') return Math.round((r() * 8000 + 4000) / 100) * 100;
    if (lane === '3rd Party') return Math.round((r() * 20000 + 15000) / 500) * 500;
    return Math.round((r() * 25000 + 18000) / 500) * 500;
  }

  for (let i = 0; i < 420; i++) {
    const dayOffset = Math.floor(rand() * totalDays);
    const d = new Date(DATA_START.getTime() + dayOffset * 86400000);
    // Skip weekends to make data more realistic
    const dow = d.getDay();
    if (dow === 0) d.setDate(d.getDate() + 1);
    if (dow === 6) d.setDate(d.getDate() + 2);

    const dateStr = d.toISOString().slice(0, 10);
    const quarter = quarterOf(dateStr);

    const region = pickWeighted([...BOOKING_REGIONS], regionWeights, rand);
    const teams = BOOKING_TEAMS[region];
    const team = pick(teams, rand);
    const reps = BOOKING_REPS[region];
    const rep = pick(reps, rand);
    const lane = pickWeighted(LANES, laneWeights, rand);
    const productMix = pickWeighted(PRODUCT_MIXES, productWeightsByLane[lane], rand);
    const financier = lane === 'HVAC'
      ? pickWeighted(['Cash', 'Loan A', 'Loan B'] as BookingFinancier[], [0.3, 0.4, 0.3], rand)
      : pickWeighted(FINANCIERS, financierWeights, rand);

    const thirdPartyPartner = lane === '3rd Party' ? pick(THIRD_PARTY_PARTNERS, rand) : null;
    const states = STATES_BY_REGION[region];
    const state = pick(states, rand);

    entries.push({
      id: `bk-${String(i + 1).padStart(4, '0')}`,
      date: dateStr,
      quarter,
      region,
      team,
      rep,
      lane,
      thirdPartyPartner,
      productMix,
      financier,
      contractValueUsd: contractValue(lane, rand),
      state,
    });
  }

  // Sort by date ascending
  return entries.sort((a, b) => a.date.localeCompare(b.date));
}

export const MOCK_BOOKINGS: BookingEntry[] = generateBookings();

// ---------------------------------------------------------------------------
// ISO week helpers for forecast generation
// ---------------------------------------------------------------------------

// Returns ISO week key "YYYY-Www" for a given Date (Monday-anchored weeks,
// following ISO 8601 where W01 is the week containing the first Thursday).
function isoWeekKey(date: Date): string {
  // Clone and move to nearest Thursday (ISO week year defined by its Thursday)
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dow = d.getUTCDay(); // 0 = Sunday
  const thursdayOffset = 4 - (dow === 0 ? 7 : dow); // days to Thursday of this week
  d.setUTCDate(d.getUTCDate() + thursdayOffset);
  const year = d.getUTCFullYear();
  // Week number: days from Jan 4 of that year (Jan 4 is always in W01)
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const startOfW01 = new Date(jan4);
  startOfW01.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7)); // back to Monday
  const weekNum = Math.round((d.getTime() - startOfW01.getTime()) / (7 * 86400000)) + 1;
  return `${year}-W${String(weekNum).padStart(2, '0')}`;
}

// Returns the Monday Date for a given ISO week key "YYYY-Www"
function mondayOfIsoWeek(weekKey: string): Date {
  const [yearStr, wPart] = weekKey.split('-W');
  const year = Number(yearStr);
  const week = Number(wPart);
  // Jan 4 is always in W01; find its Monday
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const startOfW01 = new Date(jan4);
  startOfW01.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7));
  const mon = new Date(startOfW01);
  mon.setUTCDate(mon.getUTCDate() + (week - 1) * 7);
  return mon;
}

// ---------------------------------------------------------------------------
// Per-region, per-week forecasts
// Last ~26 weeks + next ~8 weeks from today (2026-11-26)
// Base values: Region A 20, Region B 15, Region C 25, Region D 22. Noise +/-4.
// ---------------------------------------------------------------------------

function generateForecasts(): RegionForecast[] {
  const rand = seededRand(0xcafe1234);
  const rows: RegionForecast[] = [];

  const baseByRegion: Record<string, number> = {
    'Region A': 20,
    'Region B': 15,
    'Region C': 25,
    'Region D': 22,
  };

  // Build the list of ISO week keys: 26 weeks back through 8 weeks forward
  // from today (2026-11-26).
  const today = new Date(Date.UTC(2026, 10, 26)); // 2026-11-26 UTC
  const startDate = new Date(today);
  startDate.setUTCDate(startDate.getUTCDate() - 26 * 7);
  const endDate = new Date(today);
  endDate.setUTCDate(endDate.getUTCDate() + 8 * 7);

  // Collect all unique week keys in range
  const weekKeys: string[] = [];
  const seen = new Set<string>();
  let cur = new Date(startDate);
  while (cur <= endDate) {
    const key = isoWeekKey(cur);
    if (!seen.has(key)) {
      seen.add(key);
      weekKeys.push(key);
    }
    cur.setUTCDate(cur.getUTCDate() + 7);
  }

  for (const week of weekKeys) {
    for (const region of BOOKING_REGIONS) {
      const base = baseByRegion[region];
      // Noise: rand() in [0,1) -> [-4, +4]
      const noise = Math.round((rand() * 8) - 4);
      const forecast = Math.max(1, base + noise);
      rows.push({
        region,
        week,
        actualSales: 0, // filled in by aggregates
        forecast,
      });
    }
  }

  return rows;
}

export const MOCK_REGION_FORECASTS: RegionForecast[] = generateForecasts();

// Exported helper so aggregates can call the same logic without duplicating it
export { isoWeekKey, mondayOfIsoWeek };

// ---------------------------------------------------------------------------
// Blitz entries: 10-15 mixed Current + Upcoming
// Today = 2026-11-26
// ---------------------------------------------------------------------------

export const MOCK_BLITZES: BlitzEntry[] = [
  // Current (started, not yet ended as of 2026-11-26)
  {
    id: 'blitz-001',
    region: 'Region A',
    startDate: '2026-11-18',
    endDate: '2026-11-30',
    location: 'Metro A-West',
    forecastedAmount: 420_000,
    focus: 'Direct',
  },
  {
    id: 'blitz-002',
    region: 'Region C',
    startDate: '2026-11-20',
    endDate: '2026-11-28',
    location: 'City C-South',
    forecastedAmount: 310_000,
    focus: 'Battery Only',
  },
  {
    id: 'blitz-003',
    region: 'Region D',
    startDate: '2026-11-11',
    endDate: '2026-11-29',
    location: 'District D-Central',
    forecastedAmount: 580_000,
    focus: '3rd Party',
  },
  {
    id: 'blitz-004',
    region: 'Region B',
    startDate: '2026-11-24',
    endDate: '2026-12-05',
    location: 'Zone B-North',
    forecastedAmount: 275_000,
    focus: 'HVAC',
  },
  {
    id: 'blitz-005',
    region: 'Region A',
    startDate: '2026-11-25',
    endDate: '2026-12-12',
    location: 'Metro A-East',
    forecastedAmount: 650_000,
    focus: 'Direct',
  },

  // Upcoming (start date after 2026-11-26)
  {
    id: 'blitz-006',
    region: 'Region C',
    startDate: '2026-12-01',
    endDate: '2026-12-14',
    location: 'City C-North',
    forecastedAmount: 490_000,
    focus: 'Direct',
  },
  {
    id: 'blitz-007',
    region: 'Region D',
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    location: 'District D-East',
    forecastedAmount: 360_000,
    focus: 'Battery Only',
  },
  {
    id: 'blitz-008',
    region: 'Region A',
    startDate: '2026-12-08',
    endDate: '2026-12-20',
    location: 'Metro A-South',
    forecastedAmount: 520_000,
    focus: '3rd Party',
  },
  {
    id: 'blitz-009',
    region: 'Region B',
    startDate: '2026-12-10',
    endDate: '2026-12-21',
    location: 'Zone B-South',
    forecastedAmount: 410_000,
    focus: 'HVAC',
  },
  {
    id: 'blitz-010',
    region: 'Region C',
    startDate: '2026-12-15',
    endDate: '2026-12-31',
    location: 'City C-West',
    forecastedAmount: 710_000,
    focus: 'Direct',
  },
  {
    id: 'blitz-011',
    region: 'Region D',
    startDate: '2027-01-05',
    endDate: '2027-01-16',
    location: 'District D-North',
    forecastedAmount: 480_000,
    focus: 'Direct',
  },
  {
    id: 'blitz-012',
    region: 'Region A',
    startDate: '2027-01-12',
    endDate: '2027-01-24',
    location: 'Metro A-North',
    forecastedAmount: 390_000,
    focus: 'Battery Only',
  },
  {
    id: 'blitz-013',
    region: 'Region B',
    startDate: '2027-01-19',
    endDate: '2027-02-02',
    location: 'Zone B-East',
    forecastedAmount: 335_000,
    focus: '3rd Party',
  },
];

// ---------------------------------------------------------------------------
// In-memory write buffer for blitzes (same pattern as spend ledger)
// ---------------------------------------------------------------------------

let blitzWriteBuffer: BlitzEntry[] = [];
const deletedBlitzIds = new Set<string>();

export function getBlitzWriteBuffer(): BlitzEntry[] {
  return [...blitzWriteBuffer];
}

export function pushToBlitzBuffer(entry: BlitzEntry): void {
  blitzWriteBuffer.push(entry);
}

export function updateInBlitzBuffer(id: string, patch: Partial<BlitzEntry>): BlitzEntry | null {
  // Check write buffer first
  const bufIdx = blitzWriteBuffer.findIndex(e => e.id === id);
  if (bufIdx !== -1) {
    blitzWriteBuffer[bufIdx] = { ...blitzWriteBuffer[bufIdx], ...patch, id };
    return blitzWriteBuffer[bufIdx];
  }
  // Check seed data - copy to buffer as patched entry
  const seed = MOCK_BLITZES.find(e => e.id === id);
  if (seed) {
    const updated = { ...seed, ...patch, id };
    blitzWriteBuffer.push(updated);
    deletedBlitzIds.add(id); // suppress the original from seed list
    return updated;
  }
  return null;
}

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

export function allBlitzes(): BlitzEntry[] {
  const seed = MOCK_BLITZES.filter(e => !deletedBlitzIds.has(e.id));
  return [...seed, ...blitzWriteBuffer];
}
