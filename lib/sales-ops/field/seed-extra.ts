// Demo rows for the sections added in the 2026-12 build: org chart, inbound
// web leads, calendar blocks, compliance, announcements, survey, goals, settings.
// Names and numbers are invented. Dates are relative to the seed day.

import type {
  Announcement, AuditEntry, CalendarBlock, ConsentEvent, DncRequest, FieldState, FieldUser,
  Goals, InboundLead, Lead, Membership, Notice, OrgUnit, Settings, SurveyQuestion,
} from './types';

type Extra = Pick<FieldState,
  'areas' | 'blocks' | 'imports' | 'inbound' | 'dncRequests' | 'consent' | 'orgUnits' | 'memberships'
  | 'audit' | 'announcements' | 'notices' | 'survey' | 'goals' | 'settings'>;

const iso = (d: Date, days: number, h: number, m = 0) => {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  x.setHours(h, m, 0, 0);
  return x.toISOString();
};

export const ORG_UNITS: OrgUnit[] = [
  { id: 'ou-co', name: 'Company', kind: 'company', parentId: null },
  { id: 'ou-az', name: 'Arizona', kind: 'state', parentId: 'ou-co' },
  { id: 'ou-east', name: 'East Valley', kind: 'market', parentId: 'ou-az' },
  { id: 'ou-west', name: 'West Valley', kind: 'market', parentId: 'ou-az' },
  { id: 'ou-closers', name: 'Closers', kind: 'office', parentId: 'ou-az' },
  { id: 'ou-desk', name: 'Call desk', kind: 'crew', parentId: 'ou-co' },
];

const UNIT_BY_TEAM: Record<string, string> = {
  Company: 'ou-co', 'East Valley': 'ou-east', 'West Valley': 'ou-west', Closers: 'ou-closers', 'Call desk': 'ou-desk',
};

export const DEFAULT_SURVEY: SurveyQuestion[] = [
  { id: 'q-decision', label: 'Were all decision makers home?', kind: 'yesno', required: true },
  { id: 'q-bill', label: 'Average monthly power bill', kind: 'number', required: true },
  { id: 'q-roof', label: 'Roof condition', kind: 'choice', options: ['Good', 'Needs work soon', 'Needs replacing'], required: true },
  { id: 'q-shade', label: 'Shade on the roof', kind: 'choice', options: ['None', 'Some', 'Heavy'], required: false },
  { id: 'q-objection', label: 'Main objection, if no sale', kind: 'text', required: false },
];

export const REQUIRED_PHOTOS = ['Front of home', 'Electrical panel', 'Utility bill'];

export const DEFAULT_GOALS: Goals = {
  company: { doors: 1500, dials: 2500, sets: 90, sits: 60, signed: 18, kw: 140 },
  perRep: {},
};

export const DEFAULT_SETTINGS: Settings = {
  values: {
    'booking.firstHour': 9,
    'booking.lastHour': 19,
    'dialer.maxAttempts': 6,
    'dialer.callHoursStart': 9,
    'dialer.callHoursEnd': 20,
    'canvass.reknockDays': 14,
    'dnc.registryMaxAgeDays': 31,
    'report.photosRequired': true,
  },
  history: [],
};

export const SETTING_LABELS: Record<string, string> = {
  'booking.firstHour': 'First visit hour',
  'booking.lastHour': 'Last visit hour',
  'dialer.maxAttempts': 'Call attempts before a lead is retired',
  'dialer.callHoursStart': 'Calls allowed from (hour)',
  'dialer.callHoursEnd': 'Calls allowed until (hour)',
  'canvass.reknockDays': 'Days before a home can be knocked again',
  'dnc.registryMaxAgeDays': 'Do-not-call list must be newer than (days)',
  'report.photosRequired': 'Closers must add the required photos',
};

const FIRST = ['Alicia', 'Brandon', 'Carmen', 'Derek', 'Elena', 'Frank', 'Gina', 'Hector', 'Irene', 'Jamal', 'Kara', 'Leo'];
const LAST = ['Ramos', 'Whitaker', 'Nguyen', 'Foster', 'Silva', 'Brennan', 'Coleman', 'Park', 'Duarte', 'Hughes', 'Reed', 'Lowe'];
const STREETS = ['E Ivanhoe St', 'S Lindsay Rd', 'E Ray Rd', 'S Higley Rd', 'E Germann Rd', 'W Bell Rd', 'N 75th Ave', 'E Ocotillo Rd'];
const CITIES = ['Gilbert', 'Queen Creek', 'Chandler', 'Glendale', 'Peoria', 'Mesa'];

export function seedExtra(today: Date, users: FieldUser[], leads: Lead[]): Extra {
  const memberships: Membership[] = users.map(u => ({ id: `m-${u.id}`, userId: u.id, unitId: UNIT_BY_TEAM[u.team] ?? 'ou-co' }));
  // One setter on loan to the other market for a week.
  const loan = memberships.find(m => m.userId === 's-eli');
  if (loan) Object.assign(loan, { unitId: 'ou-east', homeUnitId: 'ou-west', loanUntil: iso(today, 6, 0).slice(0, 10) });

  const inbound: InboundLead[] = Array.from({ length: 9 }, (_, i) => ({
    id: `in-${i}`,
    name: `${FIRST[(i * 5) % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`,
    phone: `(480) 555-${String(1200 + i * 37).padStart(4, '0')}`,
    email: '',
    address: `${2100 + i * 113} ${STREETS[i % STREETS.length]}`,
    city: CITIES[i % CITIES.length],
    source: i % 3 === 0 ? 'Website quote form' : i % 3 === 1 ? 'Battery landing page' : 'Referral form',
    receivedAt: iso(today, -Math.floor(i / 3), 8 + (i * 2) % 10, (i * 13) % 60),
    claimedBy: i < 4 ? null : ['d-grace', 'd-ben', 'd-chloe'][i % 3],
    claimedAt: i < 4 ? null : iso(today, -Math.floor(i / 3), 9 + (i * 2) % 10),
    outcome: i < 4 ? 'new' : (['reached', 'no_answer', 'booked', 'not_interested', 'no_answer'] as const)[i % 5],
    notes: '',
    attempts: i < 4 ? 0 : 1 + (i % 3),
  }));

  const blocks: CalendarBlock[] = [
    { id: 'bl-1', userId: 'c-priya', start: iso(today, 1, 12), end: iso(today, 1, 15), reason: 'Doctor appointment', by: 'c-priya' },
    { id: 'bl-2', userId: null, start: iso(today, 3, 8), end: iso(today, 3, 12), reason: 'Team training, no visits', by: 'u-tessa' },
  ];

  const dncLeads = leads.slice(0, 3);
  const dncRequests: DncRequest[] = dncLeads.map((l, i) => ({
    id: `dr-${i}`, leadId: l.id, phone: l.phone, kind: i === 2 ? 'lift' : 'add',
    reason: i === 2 ? 'Homeowner called back and asked us to follow up' : 'Asked to stop calling',
    by: ['d-grace', 'd-ben', 'd-chloe'][i], at: iso(today, -i, 10 + i), state: 'pending',
  }));

  const consent: ConsentEvent[] = leads.slice(0, 8).flatMap((l, i) => [
    { id: `ce-${i}-a`, leadId: l.id, phone: l.phone, kind: 'agreed' as const, text: 'Agreed to be contacted about solar by phone and text.', source: i % 2 ? 'Web form' : 'Door', by: 's-kyle', at: iso(today, -5 - i, 11) },
    { id: `ce-${i}-b`, leadId: l.id, phone: l.phone, kind: 'called' as const, text: 'Called', source: 'Dialer', by: 'd-grace', at: iso(today, -2 - (i % 3), 14) },
  ]);

  const audit: AuditEntry[] = [
    { id: 'au-1', at: iso(today, -1, 16, 5), by: 'u-riley', action: 'roles.update', target: 'Team lead', detail: 'Gave "Hand out areas" for their team.', highRisk: false },
    { id: 'au-2', at: iso(today, -1, 17, 40), by: 'u-owen', action: 'dnc.lift', target: 'Lead in West Valley phones', detail: 'Lifted do not contact after the homeowner called in.', highRisk: true },
    { id: 'au-3', at: iso(today, 0, 8, 12), by: 'u-tessa', action: 'dispatch.send', target: 'Tomorrow', detail: 'Sent 11 visits to 4 closers.' },
  ];

  const announcements: Announcement[] = [
    { id: 'an-1', title: 'New battery offer this month', body: 'Homes that already have solar can add a battery with no money down through the end of the month. Lead with it at the door.', audience: 'everyone', by: 'u-riley', at: iso(today, -2, 7), endsAt: iso(today, 20, 23), seenBy: [] },
  ];

  const notices: Notice[] = [
    { id: 'no-1', userId: 'c-marcus', text: 'You have a new visit tomorrow at 10:00.', link: '/sales-ops/plot/my-day', at: iso(today, 0, 7, 30), read: false },
    { id: 'no-2', userId: 'u-owen', text: '3 do-not-contact requests are waiting for review.', link: '/sales-ops/plot/dialer', at: iso(today, 0, 8), read: false },
  ];

  return {
    areas: [], blocks, imports: [], inbound, dncRequests, consent,
    orgUnits: ORG_UNITS, memberships, audit, announcements, notices,
    survey: DEFAULT_SURVEY, goals: DEFAULT_GOALS, settings: DEFAULT_SETTINGS,
  };
}
