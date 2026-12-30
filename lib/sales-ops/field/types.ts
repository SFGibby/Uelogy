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
  // Added in the 2026-12 build. All optional so older saves still load.
  colors?: string[];        // color per repeat knock (1st, 2nd, 3rd...); falls back to color
  parentId?: string | null; // nests under another status (a follow-up pick)
  offeredOnFresh?: boolean; // shown on a home nobody has knocked yet (default true)
  offeredOnLead?: boolean;  // shown on a home that is already a lead (default true)
  maxMarks?: number;        // stop offering it after this many knocks with it (0 = no limit)
  sort?: number;
}

// A set of streets handed to a rep or team to knock.
export interface CanvassArea {
  id: string;
  name: string;
  ring: Array<[number, number]>; // [lng, lat]
  campaignId: string;
  ownerId: string | null;  // rep it is given to
  teamId: string | null;   // org unit it is given to
  notes: string;
  createdBy: string;
  createdAt: string;
  archived: boolean;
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
  note?: string;
  undoneAt?: string; // the rep undid this knock; it no longer counts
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
  | 'canceled'
  | 'no_show';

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
  answers?: Record<string, string>; // survey question id -> answer
  photos?: Array<{ kind: string; name: string; at: string }>;
  reopenedBy?: string;
}

// Questions the closer answers in the in-home report. Admin-editable.
export interface SurveyQuestion {
  id: string;
  label: string;
  kind: 'text' | 'choice' | 'number' | 'yesno';
  options?: string[];
  required: boolean;
}

// Extra things the setter learned before the visit. Battery and bill already
// live on the appointment (hasBattery, monthlyBill).
export interface Qualification {
  existingSolar?: { company: string; year: number | null } | null; // panels already on the roof
  roofAge?: number | null;
  okToText?: boolean;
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
  qualification?: Qualification;
  bookingMethod?: 'door' | 'phone' | 'inbound' | 'manual';
  history?: Array<{ at: string; by: string; what: string }>;
}

// Time a closer (or everyone, userId null) can't take visits.
export interface CalendarBlock {
  id: string;
  userId: string | null;
  start: string; // ISO
  end: string;   // ISO
  reason: string;
  by: string;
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
  pool?: keyof LeadInventory; // which bucket of the campaign's lead inventory it is in
  poolNote?: string;          // why it left the pool (exhausted, blocked...)
  history?: string;           // what we already know about them (e.g. their past SunPower project); calls never change it
  assignedTo?: string | null; // caller holding it right now
  importId?: string;
  email?: string;
  zip?: string;
  origin?: 'hand' | 'map'; // added by hand or from a map pin (imports carry importId)
  addedBy?: string;
  addedAt?: string;
}

// A CSV of leads brought into a campaign.
export interface LeadImport {
  id: string;
  fileName: string;
  campaignId: string;
  state: 'review' | 'done' | 'canceled';
  columnMap: Record<string, string>; // our field -> CSV header
  rows: number;
  added: number;
  matched: number;  // already had this home
  merged: number;   // folded into an existing lead
  skipped: number;
  by: string;
  at: string;
}

// A web-form lead waiting for someone to call it.
export interface InboundLead {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  source: string;      // which form or site
  receivedAt: string;
  claimedBy: string | null;
  claimedAt: string | null;
  outcome: 'new' | 'reached' | 'no_answer' | 'booked' | 'not_interested' | 'bad_info' | 'discarded';
  apptId?: string;
  notes: string;
  attempts: number;
}

// A request to stop or allow contact with a household, and its review.
export interface DncRequest {
  id: string;
  leadId: string;
  phone: string;
  kind: 'add' | 'lift';
  reason: string;
  by: string;
  at: string;
  state: 'pending' | 'approved' | 'declined';
  reviewedBy?: string;
  reviewedAt?: string;
}

// Proof of consent and every contact, kept for compliance.
export interface ConsentEvent {
  id: string;
  leadId: string;
  phone: string;
  kind: 'agreed' | 'agreed_texts' | 'opted_out' | 'contact_allowed_again' | 'called' | 'texted' | 'result';
  text: string;   // the consent wording shown, or what happened
  source: string; // door, phone, web form...
  by: string;
  at: string;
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
  // Added in the 2026-12 build. hourlyCap stays the booking cap.
  status?: CampaignStatus;
  extraAreas?: Array<{ id: string; name: string; ring: Array<[number, number]> }>; // shapes beyond `area`
  service?: string;     // what we sell here (solar, battery, service...)
  market?: string;      // org unit name it runs under
  dialerIds?: string[]; // callers working its leads
  archivedAt?: string;
}

export type CampaignStatus = 'setup' | 'live' | 'paused' | 'done';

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

// ---------------------------------------------------------------------------
// Admin

export interface OrgUnit {
  id: string;
  name: string;
  kind: 'company' | 'state' | 'market' | 'office' | 'crew';
  parentId: string | null;
}

export interface Membership {
  id: string;
  userId: string;
  unitId: string;
  loanUntil?: string; // a loan to another unit that ends on this day
  homeUnitId?: string; // where they go back to after the loan
}

export interface AuditEntry {
  id: string;
  at: string;
  by: string;
  action: string;  // e.g. 'campaign.update'
  target: string;  // what it touched, readable
  detail: string;
  highRisk?: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: 'everyone' | FieldRole;
  by: string;
  at: string;
  endsAt: string | null;
  seenBy: string[];
}

export interface Notice {
  id: string;
  userId: string;
  text: string;
  link: string;
  at: string;
  read: boolean;
}

export interface Goals {
  company: Partial<Record<'doors' | 'dials' | 'sets' | 'sits' | 'signed' | 'kw', number>>; // per week
  perRep: Record<string, Partial<Record<'doors' | 'dials' | 'sets' | 'sits' | 'signed' | 'kw', number>>>;
}

// Company settings, each change kept with a reason.
export interface Settings {
  values: Record<string, string | number | boolean>;
  history: Array<{ key: string; from: string; to: string; by: string; at: string; why: string }>;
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
  // Added in the 2026-12 build.
  areas: CanvassArea[];
  blocks: CalendarBlock[];
  imports: LeadImport[];
  inbound: InboundLead[];
  dncRequests: DncRequest[];
  consent: ConsentEvent[];
  orgUnits: OrgUnit[];
  memberships: Membership[];
  audit: AuditEntry[];
  announcements: Announcement[];
  notices: Notice[];
  survey: SurveyQuestion[];
  goals: Goals;
  settings: Settings;
}
