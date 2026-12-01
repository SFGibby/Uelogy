// Synthetic spend and lead data for Sales Ops Phase 1 (Uelogy dev surface).
// No real rep names, no real customer names, no real dollar amounts, no real vendor names.
// All generic. Safe to commit.

import type {
  LeadSource,
  LeadRecord,
  LeadSpendEntry,
  AspConfig,
  PullthroughConfig,
} from './types';

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

export const MOCK_SOURCES: LeadSource[] = [
  { id: 'src-a', name: 'Source A' },
  { id: 'src-b', name: 'Source B' },
  { id: 'src-c', name: 'Source C' },
];

// ---------------------------------------------------------------------------
// Dimension lookup tables (generic per Ruling 11)
// ---------------------------------------------------------------------------

export const MOCK_REGIONS = ['Region 1', 'Region 2', 'Region 3'];

export const MOCK_TEAMS: Record<string, string[]> = {
  'Region 1': ['Team 1-A', 'Team 1-B'],
  'Region 2': ['Team 2-A', 'Team 2-B'],
  'Region 3': ['Team 3-A'],
};

export const MOCK_REPS = [
  'Rep 01', 'Rep 02', 'Rep 03', 'Rep 04', 'Rep 05',
  'Rep 06', 'Rep 07', 'Rep 08', 'Rep 09', 'Rep 10',
];

// ---------------------------------------------------------------------------
// Spend ledger
// 40-60 entries across three sources over ~18 months ending 2026-11-26.
// Quantities on roughly half. Plain integer amounts (hundreds to thousands).
// Ruling 10: each entry has a specific purchase date.
// Ruling 11: region/team/rep dimensions present on most entries.
// ---------------------------------------------------------------------------

export const MOCK_SPEND_LEDGER: LeadSpendEntry[] = [
  // Source A entries
  { id: 'sl-001', source: 'src-a', date: '2025-06-03', amountUsd: 4000, quantity: 40, note: 'Batch purchase Jun wk1', region: 'Region 1', team: 'Team 1-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-002', source: 'src-a', date: '2025-06-24', amountUsd: 3500, quantity: 35, note: 'Batch purchase Jun wk4', region: 'Region 1', team: 'Team 1-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-003', source: 'src-a', date: '2025-07-08', amountUsd: 5000, quantity: 50, note: 'Jul large order', region: 'Region 2', team: 'Team 2-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-004', source: 'src-a', date: '2025-07-22', amountUsd: 2800, quantity: null, note: 'Jul supplemental, qty TBD', region: 'Region 2', team: 'Team 2-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-005', source: 'src-a', date: '2025-08-05', amountUsd: 4500, quantity: 45, note: 'Aug standard order', region: 'Region 1', team: 'Team 1-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-006', source: 'src-a', date: '2025-08-19', amountUsd: 3000, quantity: 30, note: 'Aug top-up', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-007', source: 'src-a', date: '2025-09-02', amountUsd: 6000, quantity: 60, note: 'Sep kickoff order', region: 'Region 1', team: 'Team 1-A', rep: 'Rep 01', enteredBy: 'Sales Ops' },
  { id: 'sl-008', source: 'src-a', date: '2025-09-16', amountUsd: 2500, quantity: null, note: 'Sep supplement', region: 'Region 2', team: 'Team 2-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-009', source: 'src-a', date: '2025-10-07', amountUsd: 5500, quantity: 55, note: 'Oct main order', region: 'Region 1', team: 'Team 1-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-010', source: 'src-a', date: '2025-10-21', amountUsd: 2000, quantity: 20, note: 'Oct late add', region: 'Region 3', team: 'Team 3-A', rep: 'Rep 03', enteredBy: 'Sales Ops' },
  { id: 'sl-011', source: 'src-a', date: '2025-11-04', amountUsd: 4800, quantity: 48, note: 'Nov standard order', region: 'Region 2', team: 'Team 2-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-012', source: 'src-a', date: '2025-11-18', amountUsd: 3200, quantity: null, note: 'Nov flex', region: 'Region 1', team: 'Team 1-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-013', source: 'src-a', date: '2025-12-02', amountUsd: 5000, quantity: 50, note: 'Dec pre-holiday order', region: 'Region 2', team: 'Team 2-B', rep: 'Rep 05', enteredBy: 'Sales Ops' },
  { id: 'sl-014', source: 'src-a', date: '2026-01-06', amountUsd: 4000, quantity: 40, note: 'Jan new year refresh', region: 'Region 1', team: 'Team 1-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-015', source: 'src-a', date: '2026-01-20', amountUsd: 3600, quantity: 36, note: 'Jan wk3 order', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-016', source: 'src-a', date: '2026-02-03', amountUsd: 5200, quantity: 52, note: 'Feb push', region: 'Region 2', team: 'Team 2-A', rep: 'Rep 02', enteredBy: 'Sales Ops' },
  { id: 'sl-017', source: 'src-a', date: '2026-03-10', amountUsd: 4400, quantity: 44, note: 'Mar spring ramp', region: 'Region 1', team: 'Team 1-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-018', source: 'src-a', date: '2026-04-14', amountUsd: 6000, quantity: null, note: 'Apr campaign', region: 'Region 2', team: 'Team 2-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-019', source: 'src-a', date: '2026-05-05', amountUsd: 5000, quantity: 50, note: 'May order', region: 'Region 3', team: 'Team 3-A', rep: 'Rep 07', enteredBy: 'Sales Ops' },
  { id: 'sl-020', source: 'src-a', date: '2026-06-02', amountUsd: 4800, quantity: 48, note: 'Jun order', region: 'Region 1', team: 'Team 1-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-021', source: 'src-a', date: '2026-07-07', amountUsd: 5500, quantity: 55, note: 'Jul order', region: 'Region 2', team: 'Team 2-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-022', source: 'src-a', date: '2026-08-04', amountUsd: 4000, quantity: 40, note: 'Aug order', region: 'Region 1', team: 'Team 1-A', rep: 'Rep 04', enteredBy: 'Sales Ops' },
  { id: 'sl-023', source: 'src-a', date: '2026-09-02', amountUsd: 5000, quantity: 50, note: 'Sep order', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-024', source: 'src-a', date: '2026-10-06', amountUsd: 4500, quantity: null, note: 'Oct order', region: 'Region 2', team: 'Team 2-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-025', source: 'src-a', date: '2026-11-03', amountUsd: 3800, quantity: 38, note: 'Nov order', region: 'Region 1', team: 'Team 1-A', rep: null, enteredBy: 'Sales Ops' },

  // Source B entries
  { id: 'sl-026', source: 'src-b', date: '2025-06-10', amountUsd: 7000, quantity: null, note: 'Jun campaign launch', region: 'Region 2', team: 'Team 2-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-027', source: 'src-b', date: '2025-07-15', amountUsd: 6500, quantity: null, note: 'Jul retargeting run', region: 'Region 2', team: 'Team 2-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-028', source: 'src-b', date: '2025-08-12', amountUsd: 8000, quantity: null, note: 'Aug campaign', region: 'Region 1', team: 'Team 1-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-029', source: 'src-b', date: '2025-09-09', amountUsd: 7500, quantity: null, note: 'Sep push', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-030', source: 'src-b', date: '2025-10-14', amountUsd: 9000, quantity: null, note: 'Oct expanded campaign', region: 'Region 2', team: 'Team 2-A', rep: 'Rep 06', enteredBy: 'Sales Ops' },
  { id: 'sl-031', source: 'src-b', date: '2025-11-11', amountUsd: 7000, quantity: null, note: 'Nov base spend', region: 'Region 1', team: 'Team 1-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-032', source: 'src-b', date: '2025-12-09', amountUsd: 6000, quantity: null, note: 'Dec winter test', region: 'Region 2', team: 'Team 2-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-033', source: 'src-b', date: '2026-01-13', amountUsd: 8500, quantity: null, note: 'Jan new push', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-034', source: 'src-b', date: '2026-02-10', amountUsd: 7000, quantity: null, note: 'Feb spend', region: 'Region 1', team: 'Team 1-A', rep: 'Rep 08', enteredBy: 'Sales Ops' },
  { id: 'sl-035', source: 'src-b', date: '2026-03-17', amountUsd: 9000, quantity: null, note: 'Mar spring push', region: 'Region 2', team: 'Team 2-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-036', source: 'src-b', date: '2026-04-21', amountUsd: 10000, quantity: null, note: 'Apr ramp', region: 'Region 1', team: 'Team 1-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-037', source: 'src-b', date: '2026-05-19', amountUsd: 8000, quantity: null, note: 'May spend', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-038', source: 'src-b', date: '2026-06-16', amountUsd: 7500, quantity: null, note: 'Jun mid-year', region: 'Region 2', team: 'Team 2-B', rep: 'Rep 09', enteredBy: 'Sales Ops' },
  { id: 'sl-039', source: 'src-b', date: '2026-07-14', amountUsd: 8500, quantity: null, note: 'Jul order', region: 'Region 1', team: 'Team 1-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-040', source: 'src-b', date: '2026-08-11', amountUsd: 7000, quantity: null, note: 'Aug spend', region: 'Region 2', team: 'Team 2-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-041', source: 'src-b', date: '2026-09-15', amountUsd: 9500, quantity: null, note: 'Sep push', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-042', source: 'src-b', date: '2026-10-13', amountUsd: 8000, quantity: null, note: 'Oct spend', region: 'Region 1', team: 'Team 1-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-043', source: 'src-b', date: '2026-11-10', amountUsd: 7000, quantity: null, note: 'Nov latest', region: 'Region 2', team: 'Team 2-B', rep: null, enteredBy: 'Sales Ops' },

  // Source C entries
  { id: 'sl-044', source: 'src-c', date: '2025-07-01', amountUsd: 2000, quantity: 20, note: 'Jul trial batch', region: 'Region 3', team: 'Team 3-A', rep: 'Rep 10', enteredBy: 'Sales Ops' },
  { id: 'sl-045', source: 'src-c', date: '2025-08-01', amountUsd: 2500, quantity: 25, note: 'Aug order', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-046', source: 'src-c', date: '2025-09-01', amountUsd: 3000, quantity: 30, note: 'Sep order', region: 'Region 1', team: 'Team 1-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-047', source: 'src-c', date: '2025-10-01', amountUsd: 3500, quantity: 35, note: 'Oct order', region: 'Region 2', team: 'Team 2-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-048', source: 'src-c', date: '2025-11-01', amountUsd: 3000, quantity: null, note: 'Nov flex order', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-049', source: 'src-c', date: '2025-12-01', amountUsd: 2500, quantity: 25, note: 'Dec order', region: 'Region 1', team: 'Team 1-B', rep: 'Rep 02', enteredBy: 'Sales Ops' },
  { id: 'sl-050', source: 'src-c', date: '2026-01-15', amountUsd: 3200, quantity: 32, note: 'Jan order', region: 'Region 2', team: 'Team 2-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-051', source: 'src-c', date: '2026-02-15', amountUsd: 2800, quantity: 28, note: 'Feb order', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-052', source: 'src-c', date: '2026-03-15', amountUsd: 3500, quantity: null, note: 'Mar flex', region: 'Region 1', team: 'Team 1-A', rep: 'Rep 06', enteredBy: 'Sales Ops' },
  { id: 'sl-053', source: 'src-c', date: '2026-04-15', amountUsd: 4000, quantity: 40, note: 'Apr growth order', region: 'Region 2', team: 'Team 2-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-054', source: 'src-c', date: '2026-05-15', amountUsd: 3800, quantity: 38, note: 'May order', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-055', source: 'src-c', date: '2026-06-15', amountUsd: 4200, quantity: null, note: 'Jun flex run', region: 'Region 1', team: 'Team 1-B', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-056', source: 'src-c', date: '2026-07-15', amountUsd: 3600, quantity: 36, note: 'Jul order', region: 'Region 2', team: 'Team 2-B', rep: 'Rep 04', enteredBy: 'Sales Ops' },
  { id: 'sl-057', source: 'src-c', date: '2026-08-15', amountUsd: 3900, quantity: 39, note: 'Aug order', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-058', source: 'src-c', date: '2026-09-15', amountUsd: 4100, quantity: null, note: 'Sep push', region: 'Region 1', team: 'Team 1-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-059', source: 'src-c', date: '2026-10-15', amountUsd: 3700, quantity: 37, note: 'Oct order', region: 'Region 2', team: 'Team 2-A', rep: null, enteredBy: 'Sales Ops' },
  { id: 'sl-060', source: 'src-c', date: '2026-11-01', amountUsd: 3500, quantity: 35, note: 'Nov order', region: 'Region 3', team: 'Team 3-A', rep: null, enteredBy: 'Sales Ops' },
];

// ---------------------------------------------------------------------------
// Lead records
// 200 synthetic LeadRecord rows spread across three sources and ~18 months.
// Status distribution: Unclosed ~20%, In Progress ~20%, Completed ~45%, Cancelled ~15%.
// revenue populated only on Completed leads (synthetic plain-integer ASP range 30000-45000).
// ---------------------------------------------------------------------------

type LeadStatus = 'Unclosed' | 'In Progress' | 'Completed' | 'Cancelled';

function isoDateOffset(anchor: string, daysBack: number): string {
  const d = new Date(anchor);
  d.setDate(d.getDate() - daysBack);
  return d.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// Deterministic seeded pseudo-random (not cryptographic, just for stable mock data)
function seededRand(seed: number): () => number {
  let s = seed;
  return function () {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 4294967296;
  };
}

function pickRev(rand: () => number): number {
  // Plain integer revenue in a synthetic ASP band. Not real contract values.
  return Math.round(30000 + rand() * 15000);
}

function buildLeads(): LeadRecord[] {
  const rand = seededRand(42);
  const leads: LeadRecord[] = [];
  const sources = ['src-a', 'src-b', 'src-c'];
  const reps = MOCK_REPS;
  const anchor = '2026-11-26'; // today

  // Distribute 200 leads across 18 months. Assign status proportions:
  // 0-0.20 -> Unclosed, 0.20-0.40 -> In Progress, 0.40-0.85 -> Completed, 0.85-1.0 -> Cancelled
  for (let i = 0; i < 200; i++) {
    const daysBack = Math.floor(rand() * 540); // up to ~18 months back
    const created = isoDateOffset(anchor, daysBack);
    const srcIndex = Math.floor(rand() * 3);
    const source = sources[srcIndex];
    const rep = reps[Math.floor(rand() * reps.length)];

    const roll = rand();
    let status: LeadStatus;
    let appointmentAt: string | null = null;
    let bookedAt: string | null = null;
    let installedAt: string | null = null;
    let revenue: number | null = null;

    if (roll < 0.20) {
      status = 'Unclosed';
    } else if (roll < 0.40) {
      status = 'In Progress';
      // Has an appointment, may or may not have a booking yet
      appointmentAt = addDays(created, Math.floor(rand() * 14) + 1);
    } else if (roll < 0.85) {
      status = 'Completed';
      appointmentAt = addDays(created, Math.floor(rand() * 10) + 1);
      bookedAt = addDays(appointmentAt, Math.floor(rand() * 14) + 1);
      installedAt = addDays(bookedAt, Math.floor(rand() * 90) + 20);
      // Guard: installedAt must not be in the future
      if (installedAt > anchor) {
        installedAt = anchor;
      }
      revenue = pickRev(rand);
    } else {
      status = 'Cancelled';
      appointmentAt = addDays(created, Math.floor(rand() * 7) + 1);
    }

    leads.push({
      id: `lead-${String(i + 1).padStart(4, '0')}`,
      source,
      created,
      appointmentAt,
      bookedAt,
      installedAt,
      status,
      rep,
      revenue,
    });
  }

  return leads.sort((a, b) => (a.created < b.created ? 1 : -1));
}

export const MOCK_LEADS: LeadRecord[] = buildLeads();

// ---------------------------------------------------------------------------
// Shared write buffer for ledger entries created via POST /api/sales-ops/spend/ledger.
// Module-singleton so both the POST route and the PATCH/DELETE [id] route
// can access the same in-memory array across requests.
// Resets on server restart. Phase 1 / mock only.
// ---------------------------------------------------------------------------

const WRITE_BUFFER: LeadSpendEntry[] = [];

export function getWriteBuffer(): LeadSpendEntry[] {
  return WRITE_BUFFER;
}

export function pushToWriteBuffer(entry: LeadSpendEntry): void {
  WRITE_BUFFER.push(entry);
}

export function removeFromWriteBuffer(id: string): void {
  const idx = WRITE_BUFFER.findIndex(e => e.id === id);
  if (idx >= 0) WRITE_BUFFER.splice(idx, 1);
}

// ---------------------------------------------------------------------------
// Config exports
// ---------------------------------------------------------------------------

export const mockAspConfig: AspConfig = {
  mode: 'rolling_13wk_scv',
  rate: 36000, // synthetic placeholder; not a real contract price
};

export const mockPullthroughConfig: PullthroughConfig = {
  mode: 'rolling_13wk',
  rate: 0.88, // company-wide 13-week rolling, per Ruling 8 locked decisions
};

// ---------------------------------------------------------------------------
// Lead-level cost attribution helper
// Per the cost ledger model (Section 7a):
// Find the most recent spend entry where entry.source === lead.source
// AND entry.date <= lead.created.
// If that entry has quantity, cost per lead = amountUsd / quantity.
// Otherwise returns null (no per-lead attribution possible for that entry).
// ---------------------------------------------------------------------------

export function resolveLeadCost(
  lead: Pick<LeadRecord, 'source' | 'created'>,
  ledger: LeadSpendEntry[],
): number | null {
  const eligible = ledger
    .filter(e => e.source === lead.source && e.date <= lead.created)
    .sort((a, b) => (a.date < b.date ? 1 : -1)); // descending by date

  const entry = eligible[0];
  if (!entry) return null;
  if (entry.quantity == null || entry.quantity === 0) return null;
  return entry.amountUsd / entry.quantity;
}

// ---------------------------------------------------------------------------
// Quarter cohort helper
// Returns the three-column waterfall for a given cohort quarter.
// quarter format: "YYYY-Q#" e.g. "2026-Q3"
// ---------------------------------------------------------------------------

export interface CohortResult {
  quarter: string;
  leadsCreated: number;
  convertsSameQ: number;    // sum(revenue) where status=Completed AND bookedAt in same Q
  landsLaterQ: number;      // sum(revenue) where status=Completed AND bookedAt > end of Q
  totalRealized: number;    // sum(revenue) for all Completed leads in cohort
}

function quarterBounds(quarter: string): { start: string; end: string } {
  const [yearStr, qStr] = quarter.split('-Q');
  const year = parseInt(yearStr, 10);
  const q = parseInt(qStr, 10);
  const startMonth = (q - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  const endDay = endMonth === 3 || endMonth === 12
    ? 31
    : endMonth === 6
    ? 30
    : endMonth === 9
    ? 30
    : 31;
  const start = `${year}-${String(startMonth).padStart(2, '0')}-01`;
  const end = `${year}-${String(endMonth).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;
  return { start, end };
}

export function buildQuarterCohort(
  quarter: string,
  leads: LeadRecord[],
): CohortResult {
  const { start, end } = quarterBounds(quarter);

  const cohort = leads.filter(l => l.created >= start && l.created <= end);
  const completed = cohort.filter(l => l.status === 'Completed' && l.revenue != null);

  const convertsSameQ = completed
    .filter(l => l.bookedAt != null && l.bookedAt >= start && l.bookedAt <= end)
    .reduce((sum, l) => sum + (l.revenue ?? 0), 0);

  const landsLaterQ = completed
    .filter(l => l.bookedAt != null && l.bookedAt > end)
    .reduce((sum, l) => sum + (l.revenue ?? 0), 0);

  const totalRealized = completed.reduce((sum, l) => sum + (l.revenue ?? 0), 0);

  return {
    quarter,
    leadsCreated: cohort.length,
    convertsSameQ,
    landsLaterQ,
    totalRealized,
  };
}

// Return all quarters present in the lead data as cohort results
export function buildAllQuarterCohorts(leads: LeadRecord[]): CohortResult[] {
  const quarterSet = new Set<string>();
  for (const l of leads) {
    const d = new Date(l.created);
    const q = Math.ceil((d.getMonth() + 1) / 3);
    quarterSet.add(`${d.getFullYear()}-Q${q}`);
  }
  return Array.from(quarterSet)
    .sort()
    .map(q => buildQuarterCohort(q, leads));
}
