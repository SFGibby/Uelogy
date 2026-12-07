// Mock data for the EPC Installs ops tabs beyond the weekly scoreboard.
// Pulled from Ashley's "Weekly Install by EPC" workbook on 2026-12-06:
//   - WIP Assessment (project aging by stage, per EPC)
//   - EPC + HVAC Remaining Quarter (stage pipeline for the quarter)
//   - Q4 Install Plan (weekly booking/install/revenue plan)
//   - Hold Tracker summary + raw holds list
//   - Last 3 Weeks Bookings + Bookings Confirmed (per-EPC bookings over time)
//
// When the Merdeka pulls land, swap these fixed objects for live queries
// that materialize the same shape.

// ---------------------------------------------------------------------------
// WIP Assessment
// Project aging by stage: Active vs OnHold vs Total, per EPC.
// ---------------------------------------------------------------------------

export type WipStage =
  | 'SS Scheduled'
  | 'Design'
  | 'Pending ICX approval'
  | 'Pending Permit Submission'
  | 'Permit Submitted Pending Received'
  | 'Pending Upgrade'
  | 'RTS';

export interface WipRow {
  stage: WipStage;
  active: number;
  on_hold: number;      // Pending Resolution
}

// All-EPCs combined, as of 12/3
export const WIP_ALL_EPCS: WipRow[] = [
  { stage: 'SS Scheduled',                        active: 12, on_hold: 25 },
  { stage: 'Design',                              active: 19, on_hold: 28 },
  { stage: 'Pending ICX approval',                active: 21, on_hold: 41 },
  { stage: 'Pending Permit Submission',           active:  3, on_hold: 26 },
  { stage: 'Permit Submitted Pending Received',   active: 33, on_hold: 12 },
  { stage: 'Pending Upgrade',                     active:  3, on_hold: 22 },
  { stage: 'RTS',                                 active: 17, on_hold: 21 },
];

// Per-EPC WIP aging
export interface WipPerEpc {
  epc: string;
  rows: WipRow[];
  total_active: number;
  total_hold: number;
}

export const WIP_PER_EPC: WipPerEpc[] = [
  {
    epc: 'EMPWR',
    rows: [
      { stage: 'SS Scheduled',                      active: 0,  on_hold: 3 },
      { stage: 'Design',                            active: 9,  on_hold: 7 },
      { stage: 'Pending ICX approval',              active: 12, on_hold: 29 },
      { stage: 'Pending Permit Submission',         active: 0,  on_hold: 3 },
      { stage: 'Permit Submitted Pending Received', active: 18, on_hold: 7 },
      { stage: 'Pending Upgrade',                   active: 1,  on_hold: 12 },
      { stage: 'RTS',                               active: 8,  on_hold: 10 },
    ],
    total_active: 48, total_hold: 71,
  },
  {
    epc: 'GoodPWR',
    rows: [
      { stage: 'SS Scheduled',                      active: 0, on_hold: 0 },
      { stage: 'Design',                            active: 0, on_hold: 1 },
      { stage: 'Pending ICX approval',              active: 0, on_hold: 0 },
      { stage: 'Pending Permit Submission',         active: 1, on_hold: 5 },
      { stage: 'Permit Submitted Pending Received', active: 1, on_hold: 3 },
      { stage: 'Pending Upgrade',                   active: 0, on_hold: 1 },
      { stage: 'RTS',                               active: 0, on_hold: 4 },
    ],
    total_active: 2, total_hold: 14,
  },
  {
    epc: 'PlugPV',
    rows: [
      { stage: 'SS Scheduled',                      active: 6, on_hold: 7 },
      { stage: 'Design',                            active: 6, on_hold: 6 },
      { stage: 'Pending ICX approval',              active: 7, on_hold: 7 },
      { stage: 'Pending Permit Submission',         active: 1, on_hold: 14 },
      { stage: 'Permit Submitted Pending Received', active: 2, on_hold: 5 },
      { stage: 'Pending Upgrade',                   active: 1, on_hold: 1 },
      { stage: 'RTS',                               active: 2, on_hold: 7 },
    ],
    total_active: 25, total_hold: 47,
  },
  {
    epc: 'Savkat',
    rows: [
      { stage: 'SS Scheduled',                      active: 0, on_hold: 0 },
      { stage: 'Design',                            active: 0, on_hold: 4 },
      { stage: 'Pending ICX approval',              active: 1, on_hold: 2 },
      { stage: 'Pending Permit Submission',         active: 0, on_hold: 0 },
      { stage: 'Permit Submitted Pending Received', active: 1, on_hold: 4 },
      { stage: 'Pending Upgrade',                   active: 0, on_hold: 2 },
      { stage: 'RTS',                               active: 0, on_hold: 5 },
    ],
    total_active: 2, total_hold: 17,
  },
  {
    epc: 'SunSolar',
    rows: [
      { stage: 'SS Scheduled',                      active: 0, on_hold: 1 },
      { stage: 'Design',                            active: 1, on_hold: 2 },
      { stage: 'Pending ICX approval',              active: 1, on_hold: 1 },
      { stage: 'Pending Permit Submission',         active: 0, on_hold: 2 },
      { stage: 'Permit Submitted Pending Received', active: 2, on_hold: 0 },
      { stage: 'Pending Upgrade',                   active: 0, on_hold: 1 },
      { stage: 'RTS',                               active: 2, on_hold: 1 },
    ],
    total_active: 6, total_hold: 8,
  },
];

// WIP vs Hold Tracker reconciliation (where does the delta come from?)
export const WIP_VS_HOLD: Array<{ epc: string; wip_on_hold: number; tracker_workable: number; diff: number; note?: string }> = [
  { epc: 'EMPWR',       wip_on_hold: 71, tracker_workable: 50, diff: -21 },
  { epc: 'PlugPV',      wip_on_hold: 47, tracker_workable: 37, diff: -10 },
  { epc: 'GoodPWR',     wip_on_hold: 14, tracker_workable: 11, diff:  -3 },
  { epc: 'Savkat',      wip_on_hold: 19, tracker_workable: 18, diff:  -1 },
  { epc: 'SunVena',     wip_on_hold: 0,  tracker_workable: 4,  diff:  +4 },
  { epc: 'Icon',        wip_on_hold: 5,  tracker_workable: 1,  diff:  -4 },
  { epc: 'SunSolar',    wip_on_hold: 13, tracker_workable: 2,  diff: -11 },
  { epc: 'Peak Energy', wip_on_hold: 0,  tracker_workable: 3,  diff:  +3 },
  { epc: 'Better Earth',wip_on_hold: 5,  tracker_workable: 4,  diff:  -1, note: 'Never completed onboarding' },
];

// HVAC Active Install Pipeline (right side of WIP tab)
export const HVAC_PIPELINE = {
  as_of: '2026-12-03',
  rows: [
    { stage: 'Site Surveys',    count: 9 },
    { stage: 'GEFA Rebate Jobs', count: 0 },
    { stage: 'Hold',            count: 2 },
    { stage: 'RTS',             count: 2 },
  ] as Array<{ stage: string; count: number }>,
  total: 13,
};

// ---------------------------------------------------------------------------
// EPC Remaining Quarter pipeline (stages)
// ---------------------------------------------------------------------------

export interface PipelineRow {
  epc: string;
  updated_at?: string | null;
  ss_scheduled: number;
  design: number;
  ic_approved: number;
  permit_submitted: number;
  permit_received: number;
  pending_upgrade: number;
  rts: number;
  scheduled: number;
  note?: string;
}

export const EPC_REMAINING_Q: PipelineRow[] = [
  { epc: 'EMPWR',    updated_at: '2026-09-10', ss_scheduled:  5, design: 11, ic_approved:  0, permit_submitted: 22, permit_received: 17, pending_upgrade: 0, rts:  7, scheduled: 49 },
  { epc: 'Savkat',   updated_at: '2026-09-09', ss_scheduled:  1, design: 37, ic_approved: 13, permit_submitted:  6, permit_received:  9, pending_upgrade: 5, rts:  1, scheduled:  8 },
  { epc: 'PlugPV',   updated_at: '2026-09-15', ss_scheduled:  2, design:  5, ic_approved:  0, permit_submitted:  8, permit_received:  6, pending_upgrade: 0, rts: 16, scheduled: 17 },
  { epc: 'GoodPWR',  updated_at: '2026-09-10', ss_scheduled:  0, design: 13, ic_approved:  0, permit_submitted: 17, permit_received:  7, pending_upgrade: 2, rts:  9, scheduled:  6 },
  { epc: 'SunSolar', updated_at: null,          ss_scheduled:  0, design: 17, ic_approved:  5, permit_submitted:  6, permit_received:  0, pending_upgrade: 0, rts:  9, scheduled: 11, note: 'Not refreshed this week' },
  { epc: 'Peak',     updated_at: '2026-09-10', ss_scheduled:  0, design:  0, ic_approved:  0, permit_submitted:  1, permit_received:  0, pending_upgrade: 0, rts:  1, scheduled:  1 },
  { epc: 'SunVena',  updated_at: null,          ss_scheduled:  0, design:  2, ic_approved:  0, permit_submitted:  2, permit_received:  0, pending_upgrade: 0, rts:  0, scheduled:  1, note: 'Not refreshed this week' },
  { epc: 'Icon',     updated_at: null,          ss_scheduled:  0, design:  1, ic_approved:  0, permit_submitted:  2, permit_received:  0, pending_upgrade: 0, rts:  0, scheduled:  2, note: 'Not refreshed this week' },
];

// Rev-per-install used in the quarter pipeline
export const PIPELINE_REV_PER_INSTALL = { EPC: 13784, HVAC: 7000 };

// ---------------------------------------------------------------------------
// Q4 Install Plan (weekly booking / install / revenue plan)
// ---------------------------------------------------------------------------

export interface Q4PlanRow {
  work_week: string;
  eric_booking_forecast: number | null;
  actual_bookings: number | null;      // populated once we know
  bookings_delta: string | null;       // free-form note like "-31 bookings"
  epc_installs: number;
  epc_revenue: number;
  hvac_installs: number;
  hvac_revenue: number;
  total_revenue: number;
  note?: string;
}

export const Q4_PLAN: Q4PlanRow[] = [
  { work_week: 'WW40', eric_booking_forecast: 169, actual_bookings: 138, bookings_delta: '-31 bookings (52 EPC, 19 HVAC)', epc_installs: 41, epc_revenue: 565144, hvac_installs: 11, hvac_revenue:  77000, total_revenue: 642144 },
  { work_week: 'WW41', eric_booking_forecast: 168, actual_bookings: null, bookings_delta: null, epc_installs: 41, epc_revenue: 565144, hvac_installs: 12, hvac_revenue:  84000, total_revenue: 649144 },
  { work_week: 'WW42', eric_booking_forecast: 169, actual_bookings: null, bookings_delta: null, epc_installs: 42, epc_revenue: 578928, hvac_installs: 14, hvac_revenue:  98000, total_revenue: 676928 },
  { work_week: 'WW43', eric_booking_forecast: 169, actual_bookings: null, bookings_delta: null, epc_installs: 42, epc_revenue: 578928, hvac_installs: 16, hvac_revenue: 112000, total_revenue: 690928 },
  { work_week: 'WW44', eric_booking_forecast: 159, actual_bookings: null, bookings_delta: null, epc_installs: 46, epc_revenue: 634064, hvac_installs: 16, hvac_revenue: 112000, total_revenue: 746064 },
  { work_week: 'WW45', eric_booking_forecast: 159, actual_bookings: null, bookings_delta: null, epc_installs: 46, epc_revenue: 634064, hvac_installs: 17, hvac_revenue: 119000, total_revenue: 753064 },
  { work_week: 'WW46', eric_booking_forecast: 159, actual_bookings: null, bookings_delta: null, epc_installs: 46, epc_revenue: 634064, hvac_installs: 17, hvac_revenue: 119000, total_revenue: 753064 },
  { work_week: 'WW47', eric_booking_forecast: 159, actual_bookings: null, bookings_delta: null, epc_installs: 45, epc_revenue: 620280, hvac_installs: 18, hvac_revenue: 126000, total_revenue: 746280 },
  { work_week: 'WW48', eric_booking_forecast:  85, actual_bookings: null, bookings_delta: null, epc_installs: 24, epc_revenue: 330816, hvac_installs: 10, hvac_revenue:  70000, total_revenue: 400816, note: 'Thanksgiving' },
  { work_week: 'WW49', eric_booking_forecast: 130, actual_bookings: null, bookings_delta: null, epc_installs: 42, epc_revenue: 578928, hvac_installs: 18, hvac_revenue: 126000, total_revenue: 704928 },
  { work_week: 'WW50', eric_booking_forecast:  68, actual_bookings: null, bookings_delta: null, epc_installs: 42, epc_revenue: 578928, hvac_installs: 15, hvac_revenue: 105000, total_revenue: 683928 },
  { work_week: 'WW51', eric_booking_forecast:  30, actual_bookings: null, bookings_delta: null, epc_installs: 25, epc_revenue: 344600, hvac_installs: 10, hvac_revenue:  70000, total_revenue: 414600 },
];

// WIP Progression Forecast: how many will progress per stage, after a cancel rate.
export const WIP_PROGRESSION = [
  { stage: 'SS Scheduled',                        projects_to_progress: 11, cancel_rate: 0.60 },
  { stage: 'Design',                              projects_to_progress: 16, cancel_rate: 0.60 },
  { stage: 'Pending ICX approval',                projects_to_progress: 31, cancel_rate: 0.50 },
  { stage: 'Pending Permit Submission',           projects_to_progress: 14, cancel_rate: 0.30 },
  { stage: 'Permit Submitted Pending Received',   projects_to_progress: 60, cancel_rate: 0.25 },
  { stage: 'Pending Upgrade',                     projects_to_progress:  4, cancel_rate: 0.25 },
  { stage: 'RTS',                                 projects_to_progress: 16, cancel_rate: 0.20 },
];

// ---------------------------------------------------------------------------
// Hold Tracker summary
// ---------------------------------------------------------------------------

export interface HoldSummaryRow {
  root_blocker: string;
  workable: number;
  cancelled_pending: number;
  abandoned: number;
  total: number;
}

export const HOLD_TRACKER_SUMMARY: HoldSummaryRow[] = [
  { root_blocker: 'Rep Action Needed',       workable: 38, cancelled_pending: 36, abandoned: 31, total: 105 },
  { root_blocker: 'Financing',               workable: 15, cancelled_pending: 11, abandoned:  6, total:  32 },
  { root_blocker: 'Reroof Needed',           workable: 13, cancelled_pending:  1, abandoned:  3, total:  17 },
  { root_blocker: 'Utility Bill Needed',     workable:  9, cancelled_pending:  4, abandoned:  2, total:  15 },
  { root_blocker: 'Permitting',              workable:  8, cancelled_pending:  1, abandoned:  3, total:  12 },
  { root_blocker: 'HO Deferred / Not Ready', workable:  3, cancelled_pending:  8, abandoned:  0, total:  11 },
  { root_blocker: 'Early Stage / Survey',    workable:  8, cancelled_pending:  1, abandoned:  0, total:   9 },
  { root_blocker: 'HO Backing Out',          workable:  4, cancelled_pending:  1, abandoned:  2, total:   7 },
  { root_blocker: 'HOA',                     workable:  2, cancelled_pending:  0, abandoned:  3, total:   5 },
  { root_blocker: 'HO Unresponsive',         workable:  3, cancelled_pending:  1, abandoned:  1, total:   5 },
  { root_blocker: 'Property Condition',      workable:  3, cancelled_pending:  0, abandoned:  1, total:   4 },
  { root_blocker: 'Design Change Pending',   workable:  2, cancelled_pending:  0, abandoned:  2, total:   4 },
  { root_blocker: 'RTS / Scheduling',        workable:  4, cancelled_pending:  0, abandoned:  0, total:   4 },
  { root_blocker: 'Compliance Hold',         workable:  2, cancelled_pending:  0, abandoned:  0, total:   2 },
  { root_blocker: 'Electrical / MPU',        workable:  1, cancelled_pending:  0, abandoned:  1, total:   2 },
  { root_blocker: 'Docs / Signature Needed', workable:  0, cancelled_pending:  1, abandoned:  0, total:   1 },
  { root_blocker: 'Review Notes',            workable: 15, cancelled_pending:  7, abandoned:  1, total:  23 },
];

// Sample individual holds (first ~20 rows; real pull will have 300+)
export interface HoldRow {
  state_bucket: 'Workable' | 'Cancelled/Pending' | 'Abandoned';
  root_blocker: string;
  epc: string;
  homeowner: string;
  city: string;
  state: string;
  days_on_hold: number;
  pending_detail: string;
  latest_note_at: string | null;
  sales_rep: string | null;
  rep_leader: string | null;
}

export const HOLDS_SAMPLE: HoldRow[] = [
  { state_bucket: 'Workable', root_blocker: 'Rep Action Needed', epc: 'Better Earth', homeowner: 'Jessica Salinas', city: 'Porterville', state: 'CA', days_on_hold: 62, pending_detail: 'Sales Rep Response', latest_note_at: '2026-09-21', sales_rep: 'Austin Hakim',    rep_leader: 'Wyler Wittwer' },
  { state_bucket: 'Workable', root_blocker: 'Rep Action Needed', epc: 'Better Earth', homeowner: 'Deborah Schwab',  city: 'Boulevard',   state: 'CA', days_on_hold: 53, pending_detail: 'Sales Rep Response', latest_note_at: '2026-09-09', sales_rep: 'Austin Hakim',    rep_leader: 'Wyler Wittwer' },
  { state_bucket: 'Workable', root_blocker: 'Rep Action Needed', epc: 'EMPWR',        homeowner: 'Allen Lehman',    city: 'Windber',     state: 'PA', days_on_hold: 81, pending_detail: 'Project Review, Funding Status', latest_note_at: '2026-09-17', sales_rep: 'Chandler Howell', rep_leader: null },
  { state_bucket: 'Workable', root_blocker: 'Rep Action Needed', epc: 'EMPWR',        homeowner: 'Judith Martin',   city: 'Altoona',     state: 'PA', days_on_hold: 72, pending_detail: 'Interconnection Approval', latest_note_at: '2026-09-17', sales_rep: 'Chandler Howell', rep_leader: null },
  { state_bucket: 'Workable', root_blocker: 'Rep Action Needed', epc: 'EMPWR',        homeowner: 'John Smith',      city: 'Glasgow',     state: 'VA', days_on_hold: 63, pending_detail: 'Cancellation Confirmation', latest_note_at: '2026-09-17', sales_rep: 'Chase Sunday',    rep_leader: null },
  { state_bucket: 'Workable', root_blocker: 'Rep Action Needed', epc: 'EMPWR',        homeowner: 'Jennifer Kolonich', city: 'Johnstown', state: 'PA', days_on_hold: 59, pending_detail: 'Interconnection Docs', latest_note_at: '2026-09-18', sales_rep: 'Chandler Howell', rep_leader: null },
  { state_bucket: 'Workable', root_blocker: 'Rep Action Needed', epc: 'EMPWR',        homeowner: 'Lesroy Bright',   city: 'La Porte',    state: 'TX', days_on_hold: 39, pending_detail: 'Finance Review, Sales', latest_note_at: '2026-09-18', sales_rep: 'Antonin Tukilonga', rep_leader: null },
  { state_bucket: 'Workable', root_blocker: 'Financing',         epc: 'PlugPV',       homeowner: 'Barbara Sharrer', city: 'Roanoke',     state: 'VA', days_on_hold: 31, pending_detail: 'Loan agreement outstanding', latest_note_at: '2026-09-21', sales_rep: 'Joshua Ham',       rep_leader: null },
  { state_bucket: 'Workable', root_blocker: 'Reroof Needed',     epc: 'EMPWR',        homeowner: 'Henry Drakeford', city: 'North Augusta', state: 'SC', days_on_hold: 20, pending_detail: 'Reroof bid in progress', latest_note_at: '2026-09-18', sales_rep: 'Westin Pierce',    rep_leader: null },
  { state_bucket: 'Cancelled/Pending', root_blocker: 'HO Backing Out', epc: 'GoodPWR', homeowner: 'Caroline Yost',  city: 'Dawsonville', state: 'GA', days_on_hold: 44, pending_detail: 'HO requested cancellation 10/4', latest_note_at: '2026-10-04', sales_rep: 'Jack King',       rep_leader: null },
];

// ---------------------------------------------------------------------------
// Bookings history (per-EPC bookings by week)
// ---------------------------------------------------------------------------

export const ASP_TABLE: Record<string, number> = {
  '3rd Party':   13784,
  'HVAC':         7000,
  'Direct Only': 33769,
  'Solrite':     38912,
};

export const PULL_THROUGH_RATE = 0.385;

export interface WeeklyBookingRow {
  epc: string;
  bookings_by_week: Record<string, number>;   // 'Wk of 10/12' etc
  total: number;
  revenue: number;
  pull_through_revenue: number;
}

export const LAST_4_WEEKS_HEADERS = ['Wk of 10/12', 'Wk of 10/19', 'Wk of 10/26', 'Wk of 11/2'];

export const LAST_4_WEEKS: WeeklyBookingRow[] = [
  { epc: 'EMPWR',    bookings_by_week: { 'Wk of 10/12': 22, 'Wk of 10/19': 28, 'Wk of 10/26': 25, 'Wk of 11/2': 20 }, total: 95, revenue: 1309480, pull_through_revenue: 504150 },
  { epc: 'PlugPV',   bookings_by_week: { 'Wk of 10/12': 17, 'Wk of 10/19': 15, 'Wk of 10/26':  8, 'Wk of 11/2': 11 }, total: 51, revenue:  702984, pull_through_revenue: 270649 },
  { epc: 'SunSolar', bookings_by_week: { 'Wk of 10/12':  7, 'Wk of 10/19':  7, 'Wk of 10/26':  5, 'Wk of 11/2':  7 }, total: 26, revenue:  358384, pull_through_revenue: 137978 },
  { epc: 'GoodPWR',  bookings_by_week: { 'Wk of 10/12':  2, 'Wk of 10/19':  1, 'Wk of 10/26':  0, 'Wk of 11/2':  1 }, total:  4, revenue:   55136, pull_through_revenue:  21227 },
  { epc: 'Icon',     bookings_by_week: { 'Wk of 10/12':  0, 'Wk of 10/19':  0, 'Wk of 10/26':  0, 'Wk of 11/2':  1 }, total:  1, revenue:   13784, pull_through_revenue:   5307 },
];

// Historical bookings-confirmed by work week (snapshot style)
export interface BookingsConfirmedWeek {
  work_week: string;
  epc_rows: Array<{ epc: string; bookings: number }>;
  epc_total_bookings: number;
  epc_total_revenue: number;
  direct_bookings: number;
  direct_revenue: number;
  hvac_bookings: number;
  hvac_revenue: number;
  all_total_bookings: number;
  all_total_revenue: number;
}

export const BOOKINGS_CONFIRMED: BookingsConfirmedWeek[] = [
  {
    work_week: 'WW39',
    epc_rows: [
      { epc: 'EMPWR',    bookings: 25 },
      { epc: 'PlugPV',   bookings: 15 },
      { epc: 'SunSolar', bookings:  8 },
      { epc: 'GoodPWR',  bookings:  2 },
      { epc: 'SunVena',  bookings:  1 },
      { epc: 'Icon',     bookings:  1 },
    ],
    epc_total_bookings: 52, epc_total_revenue: 716768,
    direct_bookings: 67, direct_revenue: 2262523,
    hvac_bookings: 19, hvac_revenue: 133000,
    all_total_bookings: 138, all_total_revenue: 3112291,
  },
  {
    work_week: 'WW40',
    epc_rows: [
      { epc: 'EMPWR',    bookings: 34 },
      { epc: 'PlugPV',   bookings: 20 },
      { epc: 'SunSolar', bookings:  9 },
      { epc: 'GoodPWR',  bookings:  1 },
    ],
    epc_total_bookings: 64, epc_total_revenue: 882176,
    direct_bookings: 72, direct_revenue: 2431368,
    hvac_bookings: 23, hvac_revenue: 161000,
    all_total_bookings: 159, all_total_revenue: 3474544,
  },
];
