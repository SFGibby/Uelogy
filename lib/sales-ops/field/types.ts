// Field Desk types.
// Shared across browsers through /api/sales-ops/field/sync (Supabase), with a
// localStorage fallback until the table exists.

export type FieldRole =
  | 'owner'
  | 'area_manager'
  | 'team_lead'
  | 'dispatcher'
  | 'call_desk_lead'
  | 'closer'
  | 'door_setter'
  | 'phone_setter';

export type Zone = 'north' | 'south' | 'east' | 'west';

export interface FieldUser {
  id: string;
  name: string;
  email: string;
  role: FieldRole;
  team: string;
  zone: Zone;
  status: 'active' | 'invited' | 'paused';
  lastSeen: string; // ISO, unused: last activity is computed from entries
  phone?: string;
  dialerUserId?: string; // the rep's user id in the phone system (e.g. Dialpad)
}

// ---------------------------------------------------------------------------
// Canvass

export type DoorAction = 'none' | 'capture' | 'book' | 'block';

export interface DoorStatus {
  id: string;
  label: string;
  color: string;
  action: DoorAction;
  countsAsContact: boolean;
  visible: boolean;
}

export interface Home {
  id: string;
  lat: number;
  lng: number;
  number: string; // house number as written on the street
  street: string;
  city: string;
  zip: string;
  campaignId: string; // territory it fell inside when added, '' if none
  ownerName: string; // '' when unknown
  phone?: string; // best number for the household, when known
  hasSolar: boolean;
  addedBy?: string;
  addedAt?: string;
}

export interface Knock {
  id: string;
  homeId: string;
  statusId: string;
  repId: string;
  at: string; // ISO
  contactName?: string;
  contactPhone?: string;
  apptId?: string;
}

// ---------------------------------------------------------------------------
// Appointments

export type ApptState =
  | 'open'          // no closer yet
  | 'booked'        // closer on it
  | 'confirmed'     // homeowner confirmed
  | 'on_the_way'
  | 'sitting'       // closer is in the home
  | 'report_due'    // visit done, report not filed
  | 'signed'
  | 'no_sale'
  | 'not_home'
  | 'moved'         // rescheduled
  | 'canceled';

export type SetSource = 'door' | 'phone';

export interface VisitReport {
  arrivedAt: string; // HH:MM
  outcome: 'signed' | 'no_sale' | 'not_home' | 'return_visit' | 'moved';
  rating: number; // 1 to 5
  notes: string;
  contractValue?: number;
  kw?: number;
  financier?: string;
  filedAt: string;
}

export interface Appointment {
  id: string;
  homeowner: string;
  phone: string;
  address: string;
  city: string;
  zone: Zone;
  campaignId: string;
  setterId: string;
  source: SetSource;
  closerId: string | null;
  start: string; // ISO
  createdAt: string; // ISO
  state: ApptState;
  utility: string;
  monthlyBill: number;
  hasBattery: boolean;
  notes: string;
  arrivedAt?: string; // ISO, set when the closer taps "I'm here"
  report?: VisitReport;
}

// ---------------------------------------------------------------------------
// Deals

export type DealStatus =
  | 'visit_booked'
  | 'signed'
  | 'site_survey'
  | 'permitting'
  | 'installed'
  | 'return_visit'
  | 'reschedule'
  | 'lost_credit'
  | 'lost_roof'
  | 'lost_bill'
  | 'lost_interest'
  | 'canceled';

export type SyncState = 'ok' | 'failed' | 'sending';

export interface Deal {
  id: string;
  homeowner: string;
  address: string;
  city: string;
  status: DealStatus;
  contractValue: number;
  kw: number;
  financier: string;
  setterId: string;
  closerId: string;
  source: SetSource;
  lastVisit: string; // ISO
  nextVisit: string | null;
  enerfloId: string;
  sync: SyncState;
  campaignId: string;
}

// ---------------------------------------------------------------------------
// Dialer

export type CallOutcome =
  | 'dialed' // tapped Call on their own phone, result not picked yet
  | 'connected'
  | 'no_answer'
  | 'voicemail'
  | 'bad_number'
  | 'not_interested'
  | 'callback'
  | 'booked'
  | 'do_not_contact';

export interface Lead {
  id: string;
  name: string;
  phone: string;
  address: string;
  city: string;
  zone: Zone;
  campaignId: string;
  attempts: number;
  monthlyBill: number;
  utility: string;
  dnc?: { by: string; at: string; reason?: string }; // do not contact
}

export interface CallLog {
  id: string;
  leadId: string; // '' when the call came from a map pin with no call-list lead
  homeId?: string; // set when the call was placed from a map pin
  phone?: string; // number dialed (E.164), so calls match a home by number too
  dialerId: string;
  outcome: CallOutcome;
  at: string;
  callbackAt?: string;
  notes?: string;
  provider?: string; // dialer provider id
  providerCallId?: string;
  durationSec?: number;
  recordingUrl?: string;
}

// ---------------------------------------------------------------------------
// Campaigns

export interface LeadInventory {
  untouched: number;
  backInPool: number;
  working: number;
  paused: number;
  visitBooked: number;
  exhausted: number;
  blocked: number;
  won: number;
}

export interface Campaign {
  id: string;
  name: string;
  territory: string;
  zips: string[];
  homes: number;
  addedByHand: number;
  overlap: number;
  inventory: LeadInventory;
  teamIds: string[];
  spend: number;
  appts: number;
  closes: number;
  leads: number;
  hourlyCap: number;
  refreshedDaysAgo: number;
  notes: string;
  shape: Array<[number, number]>; // 0..100 polygon for the thumbnail
  area?: Array<[number, number]>; // territory on the map, [lng, lat] ring
}

// ---------------------------------------------------------------------------
// Leaderboard stats

export interface DailyStat {
  day: string; // YYYY-MM-DD
  repId: string;
  doors: number;
  dials: number;
  convos: number;
  sets: number;
  sits: number;
  signed: number;
  kw: number;
  revenue: number;
}

// ---------------------------------------------------------------------------
// Roles

export type PermScope = 'self' | 'team' | 'company';

export interface Permission {
  key: string;
  label: string;
  description: string;
  highRisk?: boolean;
}

export interface PermissionGroup {
  id: string;
  label: string;
  perms: Permission[];
}

export interface RoleDef {
  id: FieldRole;
  label: string;
  summary: string;
  grants: Record<string, PermScope>; // perm key -> scope
}

// ---------------------------------------------------------------------------
// Dispatch

export interface DispatchDraft {
  day: string; // YYYY-MM-DD
  closerIds: string[];
  maxEach: number;
  mode: 'round_robin' | 'nearest';
  assignments: Record<string, string>; // apptId -> closerId
  sentAt: string | null;
}

export interface FieldState {
  seedDay: string;
  users: FieldUser[];
  campaigns: Campaign[];
  homes: Home[];
  doorStatuses: DoorStatus[];
  knocks: Knock[];
  appointments: Appointment[];
  deals: Deal[];
  leads: Lead[];
  calls: CallLog[];
  dispatch: DispatchDraft;
  companyTemplate: string;
  personalTemplates: Record<string, string>;
  dialerProvider: string; // id from lib/sales-ops/field/dialer
}
