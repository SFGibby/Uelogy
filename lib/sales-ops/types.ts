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
