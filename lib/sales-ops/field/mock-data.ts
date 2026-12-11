// Field Desk mock data.
// Names, streets and phone numbers are invented. Dates are generated relative to
// the day the browser first loads the page so the demo always looks current.

import type {
  Appointment, ApptState, Campaign, Deal, DealStatus, DailyStat, DoorStatus,
  FieldState, FieldUser, Home, Knock, Lead, Zone, CallLog,
} from './types';
import { DEMO_CITY, DEMO_HOMES } from './demo-homes';

// ---------------------------------------------------------------------------
// Seeded random so every reload of a fresh seed looks the same.

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function at(d: Date, h: number, m = 0): string {
  const x = new Date(d);
  x.setHours(h, m, 0, 0);
  return x.toISOString();
}

// ---------------------------------------------------------------------------
// People

const mk = (
  id: string, name: string, role: FieldUser['role'], team: string, zone: Zone,
  status: FieldUser['status'] = 'active',
): FieldUser => ({
  id, name, role, team, zone, status,
  email: `${name.toLowerCase().replace(/[^a-z ]/g, '').split(' ').join('.')}@fielddesk.test`,
  lastSeen: '',
});

export const SEED_USERS: FieldUser[] = [
  mk('u-riley',  'Riley Shaw',      'owner',          'Company',          'north'),
  mk('u-jordan', 'Jordan Pike',     'area_manager',   'East Valley',      'east'),
  mk('u-tessa',  'Tessa Grant',     'dispatcher',     'Company',          'north'),
  mk('u-owen',   'Owen Hart',       'call_desk_lead', 'Call desk',        'west'),
  mk('u-mira',   'Mira Castellanos','team_lead',      'West Valley',      'west'),

  mk('c-marcus', 'Marcus Bell',     'closer', 'Closers', 'north'),
  mk('c-dana',   'Dana Whitfield',  'closer', 'Closers', 'east'),
  mk('c-luis',   'Luis Ortega',     'closer', 'Closers', 'south'),
  mk('c-priya',  'Priya Nair',      'closer', 'Closers', 'west'),
  mk('c-tom',    'Tom Kessler',     'closer', 'Closers', 'east'),
  mk('c-jada',   'Jada Brooks',     'closer', 'Closers', 'south'),

  mk('s-kyle',   'Kyle Mercer',     'door_setter', 'East Valley', 'east'),
  mk('s-ava',    'Ava Lindqvist',   'door_setter', 'East Valley', 'east'),
  mk('s-noah',   'Noah Reyes',      'door_setter', 'East Valley', 'north'),
  mk('s-sienna', 'Sienna Park',     'door_setter', 'West Valley', 'west'),
  mk('s-eli',    'Eli Navarro',     'door_setter', 'West Valley', 'south'),
  mk('s-maya',   'Maya Holt',       'door_setter', 'West Valley', 'west', 'invited'),

  mk('d-grace',  'Grace Okafor',    'phone_setter', 'Call desk', 'west'),
  mk('d-ben',    'Ben Torres',      'phone_setter', 'Call desk', 'west'),
  mk('d-chloe',  'Chloe Vance',     'phone_setter', 'Call desk', 'west'),
  mk('d-ryan',   'Ryan Delgado',    'phone_setter', 'Call desk', 'west'),
  mk('d-hana',   'Hana Mori',       'phone_setter', 'Call desk', 'west', 'paused'),
];

const CLOSERS = SEED_USERS.filter(u => u.role === 'closer');
const DOOR_SETTERS = SEED_USERS.filter(u => u.role === 'door_setter');
const DIALERS = SEED_USERS.filter(u => u.role === 'phone_setter');

// ---------------------------------------------------------------------------
// Live registry. The team and campaigns are shared data that anyone can edit,
// so lookups read whatever the store last loaded. FieldStoreProvider calls
// setRegistry on every render before any view reads it.

let regUsers: FieldUser[] = SEED_USERS;
let regCampaigns: Campaign[] = [];

export function setRegistry(users: FieldUser[], campaigns: Campaign[]) {
  regUsers = users;
  regCampaigns = campaigns;
}
export const allUsers = () => regUsers;
export const closers = () => regUsers.filter(u => u.role === 'closer' && u.status !== 'paused');
export const doorSetters = () => regUsers.filter(u => u.role === 'door_setter');
export const dialers = () => regUsers.filter(u => u.role === 'phone_setter');
export const userById = (id: string | null | undefined) => regUsers.find(u => u.id === id);
export const nameOf = (id: string | null | undefined) => userById(id)?.name ?? 'Nobody yet';
export const firstName = (id: string | null | undefined) => (userById(id)?.name ?? 'Nobody').split(' ')[0];
export const allCampaigns = () => regCampaigns;
export const campaignById = (id: string) => regCampaigns.find(c => c.id === id);

// ---------------------------------------------------------------------------
// Places

const FIRST = ['Ashley', 'Brandon', 'Carmen', 'Derek', 'Elena', 'Felix', 'Gina', 'Hector', 'Irene', 'Jamal', 'Karen', 'Leo', 'Monica', 'Nate', 'Olivia', 'Pedro', 'Quinn', 'Rosa', 'Steve', 'Tanya', 'Uriel', 'Vera', 'Wes', 'Yolanda', 'Zach', 'Bianca', 'Curtis', 'Dolores', 'Ethan', 'Fatima'];
const LAST = ['Alvarez', 'Bennett', 'Chu', 'Dawson', 'Espinoza', 'Fowler', 'Gaines', 'Hollis', 'Ibarra', 'Jensen', 'Kowalski', 'Lam', 'Moreno', 'Nguyen', 'Osei', 'Pruitt', 'Quintero', 'Ramsey', 'Salazar', 'Tran', 'Underwood', 'Valdez', 'Whitaker', 'Yates', 'Zamora'];

const STREETS = ['Saguaro Bloom Dr', 'Copper Ridge Ln', 'Palo Verde Way', 'Desert Wren Ct', 'Mesquite Hollow Rd', 'Juniper Bend Ave', 'Ocotillo Trail', 'Sandstone Pass', 'Cholla Vista St', 'Quail Run Dr'];
const CITIES: Array<{ city: string; zip: string; zone: Zone }> = [
  { city: 'Mesa', zip: '85212', zone: 'east' },
  { city: 'Gilbert', zip: '85297', zone: 'east' },
  { city: 'Queen Creek', zip: '85142', zone: 'south' },
  { city: 'Chandler', zip: '85249', zone: 'south' },
  { city: 'Glendale', zip: '85308', zone: 'west' },
  { city: 'Peoria', zip: '85383', zone: 'west' },
  { city: 'Phoenix', zip: '85050', zone: 'north' },
  { city: 'Cave Creek', zip: '85331', zone: 'north' },
];
const UTILITIES = ['APS', 'SRP', 'TEP'];
export const FINANCIERS = ['GoodLeap', 'Mosaic', 'Sunlight', 'Cash', 'Lease', 'PPA'];

function person(r: () => number) {
  return `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`;
}
function phone(r: () => number) {
  return `(480) 555-${String(Math.floor(r() * 9000) + 1000)}`;
}
function addr(r: () => number) {
  const c = CITIES[Math.floor(r() * CITIES.length)];
  return {
    address: `${Math.floor(r() * 8800) + 1100} E ${STREETS[Math.floor(r() * STREETS.length)]}`,
    city: c.city,
    zone: c.zone,
  };
}

// ---------------------------------------------------------------------------
// Door statuses (admin-editable; these are the defaults)

// Pin colors are picked to read on the dark Field Desk map: every one is light
// enough to carry ink-colored count text and to stand off the navy lots.
export const DOOR_COLORS = ['#8B91B5', '#FFD54F', '#FF5E7A', '#5AB8FF', '#5EE493', '#B39DFF', '#FF8A4C', '#EEF0FA', '#2DD4BF', '#FF7AC6', '#7F9CFF', '#D9B98A'];

export const DEFAULT_DOOR_STATUSES: DoorStatus[] = [
  { id: 'ds-none',    label: 'No answer',       color: '#8B91B5', action: 'none',    countsAsContact: false, visible: true },
  { id: 'ds-later',   label: 'Try again later', color: '#FFD54F', action: 'none',    countsAsContact: true,  visible: true },
  { id: 'ds-pass',    label: 'Not for them',    color: '#FF5E7A', action: 'none',    countsAsContact: true,  visible: true },
  { id: 'ds-info',    label: 'Got their info',  color: '#5AB8FF', action: 'capture', countsAsContact: true,  visible: true },
  { id: 'ds-booked',  label: 'Visit booked',    color: '#5EE493', action: 'book',    countsAsContact: true,  visible: true },
  { id: 'ds-renter',  label: 'Renter',          color: '#B39DFF', action: 'none',    countsAsContact: true,  visible: true },
  { id: 'ds-solar',   label: 'Already solar',   color: '#FF8A4C', action: 'none',    countsAsContact: true,  visible: true },
  { id: 'ds-skip',    label: 'Skip this home',  color: '#EEF0FA', action: 'block',   countsAsContact: true,  visible: true },
];

// Old light-theme pin colors, mapped to their dark-map replacements. Applied
// when saved state is loaded so a stored demo from before the restyle still
// renders with readable pins.
const LEGACY_DOOR_COLOR: Record<string, string> = {
  '#8a94a6': '#8B91B5', '#e8a317': '#FFD54F', '#c62828': '#FF5E7A', '#2e9bd6': '#5AB8FF',
  '#2e7d32': '#5EE493', '#6d7f99': '#B39DFF', '#b45309': '#FF8A4C', '#0b1220': '#EEF0FA',
  '#00897b': '#2DD4BF', '#c2185b': '#FF7AC6', '#0056b8': '#7F9CFF', '#7b4f00': '#D9B98A',
};

export function migrateDoorColor(c: string): string {
  return LEGACY_DOOR_COLOR[c.toLowerCase()] ?? c;
}

// ---------------------------------------------------------------------------
// Canvass homes: real building positions in one south Gilbert neighborhood
// (see demo-homes.ts). Owner names are invented.

const SEED_HOMES: Home[] = (() => {
  const r = rng(42);
  return DEMO_HOMES.map(([lat, lng, number, street], i) => ({
    id: `h-${i}`,
    lat, lng, number, street,
    city: DEMO_CITY.city, zip: DEMO_CITY.zip,
    campaignId: 'cp-gilbert',
    ownerName: person(r),
    hasSolar: r() < 0.08,
  }));
})();

// Territory drawn around the demo neighborhood with a little margin.
const GILBERT_AREA: Array<[number, number]> = (() => {
  const lats = DEMO_HOMES.map(h => h[0]);
  const lngs = DEMO_HOMES.map(h => h[1]);
  const pad = 0.0006;
  const w = Math.min(...lngs) - pad, e = Math.max(...lngs) + pad, s = Math.min(...lats) - pad, n = Math.max(...lats) + pad;
  return [[w, s], [e, s], [e, n], [w, n]];
})();

// ---------------------------------------------------------------------------
// Campaigns

const CAMPAIGNS: Campaign[] = [
  {
    id: 'cp-gilbert', name: 'Gilbert south', territory: 'Gilbert, AZ', zips: ['85297', '85298'],
    homes: 4120, addedByHand: 36, overlap: 0,
    inventory: { untouched: 1480, backInPool: 610, working: 520, paused: 140, visitBooked: 88, exhausted: 930, blocked: 214, won: 41 },
    teamIds: ['s-kyle', 's-ava', 's-noah', 'd-grace', 'd-ben', 'c-dana', 'c-tom'],
    spend: 73600, appts: 212, closes: 41, leads: 3260, hourlyCap: 4, refreshedDaysAgo: 6,
    notes: 'Owner-occupied single family, built 1998 to 2012. Strong SRP bills.',
    shape: [[10, 20], [70, 10], [90, 45], [75, 85], [25, 90], [8, 55]],
    area: GILBERT_AREA,
  },
  {
    id: 'cp-queen', name: 'Queen Creek new builds', territory: 'Queen Creek, AZ', zips: ['85142', '85140'],
    homes: 2890, addedByHand: 12, overlap: 140,
    inventory: { untouched: 1210, backInPool: 220, working: 410, paused: 60, visitBooked: 57, exhausted: 380, blocked: 96, won: 22 },
    teamIds: ['s-eli', 'd-chloe', 'c-luis', 'c-jada'],
    spend: 44800, appts: 131, closes: 22, leads: 2140, hourlyCap: 3, refreshedDaysAgo: 2,
    notes: 'Homes under 5 years old. Lead with battery and bill lock.',
    shape: [[20, 15], [85, 25], [80, 80], [30, 88], [12, 50]],
  },
  {
    id: 'cp-westvalley', name: 'West Valley phones', territory: 'Glendale and Peoria, AZ', zips: ['85308', '85383', '85382'],
    homes: 6730, addedByHand: 0, overlap: 0,
    inventory: { untouched: 2950, backInPool: 1040, working: 870, paused: 210, visitBooked: 104, exhausted: 1220, blocked: 301, won: 35 },
    teamIds: ['d-grace', 'd-ben', 'd-chloe', 'd-ryan', 's-sienna', 'c-priya'],
    spend: 99200, appts: 246, closes: 35, leads: 5410, hourlyCap: 6, refreshedDaysAgo: 11,
    notes: 'Bought list plus web form leads. Phone first, doors as backup.',
    shape: [[5, 30], [40, 8], [95, 20], [92, 70], [55, 92], [10, 80]],
  },
  {
    id: 'cp-north', name: 'North Phoenix pilot', territory: 'Phoenix and Cave Creek, AZ', zips: ['85050', '85331'],
    homes: 1650, addedByHand: 54, overlap: 22,
    inventory: { untouched: 980, backInPool: 70, working: 190, paused: 30, visitBooked: 21, exhausted: 120, blocked: 48, won: 6 },
    teamIds: ['s-noah', 'd-ryan', 'c-marcus'],
    spend: 20800, appts: 34, closes: 6, leads: 1290, hourlyCap: 2, refreshedDaysAgo: 1,
    notes: 'New market test. Larger homes, higher bills, longer drive times.',
    shape: [[30, 10], [80, 30], [70, 90], [20, 75]],
  },
];

// ---------------------------------------------------------------------------
// Leaderboard daily stats for the last 45 days.

export function buildDailyStats(today: Date): DailyStat[] {
  const r = rng(7);
  const out: DailyStat[] = [];
  for (let back = 45; back >= 0; back--) {
    const d = addDays(today, -back);
    const dow = d.getDay();
    const dayFactor = dow === 0 ? 0 : dow === 6 ? 0.6 : 1;
    const partial = back === 0 ? 0.55 : 1;
    const f = dayFactor * partial;
    const key = dayKey(d);
    for (const u of SEED_USERS) {
      const skill = 0.6 + r() * 0.8;
      const base: DailyStat = { day: key, repId: u.id, doors: 0, dials: 0, convos: 0, sets: 0, sits: 0, signed: 0, kw: 0, revenue: 0 };
      if (u.status !== 'active') { out.push(base); continue; }
      if (u.role === 'door_setter') {
        base.doors = Math.round((70 + r() * 60) * f);
        base.convos = Math.round(base.doors * (0.18 + r() * 0.1));
        base.sets = Math.round(base.convos * 0.12 * skill);
        base.sits = Math.round(base.sets * (0.6 + r() * 0.3));
        base.signed = r() < 0.25 * skill * f ? 1 : 0;
      } else if (u.role === 'phone_setter') {
        base.dials = Math.round((140 + r() * 90) * f);
        base.convos = Math.round(base.dials * (0.1 + r() * 0.06));
        base.sets = Math.round(base.convos * 0.14 * skill);
        base.sits = Math.round(base.sets * (0.5 + r() * 0.3));
        base.signed = r() < 0.2 * skill * f ? 1 : 0;
      } else if (u.role === 'closer') {
        base.sits = Math.round((1.5 + r() * 2.5) * f);
        base.signed = Math.min(base.sits, Math.round(base.sits * (0.25 + r() * 0.25) * skill));
        base.kw = Math.round(base.signed * (7 + r() * 5) * 10) / 10;
        base.revenue = Math.round(base.kw * 1000 * (3.1 + r() * 0.6));
      }
      out.push(base);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Appointments from 14 days ago to 2 days ahead.

const SLOTS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

function pick<T>(r: () => number, arr: readonly T[]): T {
  return arr[Math.floor(r() * arr.length)];
}

function buildAppointments(today: Date, r: () => number): Appointment[] {
  const out: Appointment[] = [];
  const setters = [...DOOR_SETTERS, ...DIALERS].filter(u => u.status === 'active');
  let n = 1000;
  for (let off = -14; off <= 2; off++) {
    const d = addDays(today, off);
    if (d.getDay() === 0) continue;
    const count = off === 0 ? 14 : off === 1 ? 12 : off === 2 ? 6 : 8 + Math.floor(r() * 5);
    for (let i = 0; i < count; i++) {
      const setter = pick(r, setters);
      const a = addr(r);
      const hour = off === 0 ? SLOTS[i % SLOTS.length] : pick(r, SLOTS);
      const createdOff = off <= 0 && r() < 0.4 ? 0 : -(1 + Math.floor(r() * 3));
      const created = off === 0 && i < 6 ? at(today, 8, 10 + i * 7) : at(addDays(d, createdOff), 10 + Math.floor(r() * 8), Math.floor(r() * 60));
      const closer = pick(r, CLOSERS);
      let state: ApptState;
      let closerId: string | null = closer.id;
      if (off < 0) {
        const x = r();
        state = x < 0.28 ? 'signed' : x < 0.62 ? 'no_sale' : x < 0.78 ? 'not_home' : x < 0.9 ? 'moved' : 'canceled';
      } else if (off === 0) {
        // Clamp to working hours so the demo has visits in every state, even late at night.
        const nowH = Math.min(Math.max(new Date().getHours(), 11), 15);
        if (hour + 1 < nowH) state = r() < 0.35 ? 'signed' : r() < 0.6 ? 'no_sale' : 'not_home';
        else if (hour <= nowH) state = 'sitting';
        else state = r() < 0.5 ? 'confirmed' : 'booked';
        if (i === 3 || i === 9) { state = 'open'; closerId = null; }
      } else if (off === 1) {
        state = 'open'; closerId = null;
      } else {
        state = 'open'; closerId = null;
      }
      out.push({
        id: `ap-${n++}`,
        homeowner: person(r),
        phone: phone(r),
        address: a.address,
        city: a.city,
        zone: a.zone,
        campaignId: pick(r, CAMPAIGNS).id,
        setterId: setter.id,
        source: setter.role === 'door_setter' ? 'door' : 'phone',
        closerId,
        start: at(d, hour, r() < 0.5 ? 0 : 30),
        createdAt: created,
        state,
        utility: pick(r, UTILITIES),
        monthlyBill: 140 + Math.floor(r() * 260),
        hasBattery: r() < 0.1,
        notes: pick(r, ['', '', 'Both owners will be home.', 'Dog in the yard, use the side gate.', 'Asked about batteries.', 'Bill went up 30% this summer.', 'Spanish preferred.']),
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Deals

const DEAL_STATUS_WEIGHTS: Array<[DealStatus, number]> = [
  ['signed', 14], ['site_survey', 10], ['permitting', 8], ['installed', 6],
  ['return_visit', 6], ['reschedule', 5], ['visit_booked', 8],
  ['lost_credit', 4], ['lost_roof', 3], ['lost_bill', 3], ['lost_interest', 5], ['canceled', 3],
];

function buildDeals(today: Date, r: () => number): Deal[] {
  const out: Deal[] = [];
  const total = DEAL_STATUS_WEIGHTS.reduce((s, [, w]) => s + w, 0);
  for (let i = 0; i < 64; i++) {
    let x = r() * total;
    let status: DealStatus = 'signed';
    for (const [s, w] of DEAL_STATUS_WEIGHTS) { if ((x -= w) < 0) { status = s; break; } }
    const setter = pick(r, [...DOOR_SETTERS, ...DIALERS].filter(u => u.status === 'active'));
    const kw = Math.round((5.5 + r() * 9) * 10) / 10;
    const ppw = 2.9 + r() * 0.9;
    const a = addr(r);
    const last = addDays(today, -Math.floor(r() * 30));
    const needsNext = status === 'return_visit' || status === 'reschedule';
    out.push({
      id: `dl-${2000 + i}`,
      homeowner: person(r),
      address: a.address,
      city: a.city,
      status,
      contractValue: Math.round(kw * 1000 * ppw / 10) * 10,
      kw,
      financier: pick(r, FINANCIERS),
      setterId: setter.id,
      closerId: pick(r, CLOSERS).id,
      source: setter.role === 'door_setter' ? 'door' : 'phone',
      lastVisit: last.toISOString(),
      nextVisit: needsNext && r() < 0.4 ? addDays(today, 1 + Math.floor(r() * 4)).toISOString() : null,
      enerfloId: `EF-${48000 + Math.floor(r() * 1900)}`,
      sync: r() < 0.07 ? 'failed' : 'ok',
      campaignId: pick(r, CAMPAIGNS).id,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Dialer leads

function buildLeads(r: () => number): Lead[] {
  const out: Lead[] = [];
  for (let i = 0; i < 40; i++) {
    const a = addr(r);
    out.push({
      id: `ld-${3000 + i}`,
      name: person(r),
      phone: phone(r),
      address: a.address,
      city: a.city,
      zone: a.zone,
      campaignId: pick(r, CAMPAIGNS.filter(c => c.id !== 'cp-gilbert')).id,
      attempts: Math.floor(r() * 4),
      monthlyBill: 120 + Math.floor(r() * 280),
      utility: pick(r, UTILITIES),
    });
  }
  return out;
}

function buildKnocks(today: Date, r: () => number): Knock[] {
  const out: Knock[] = [];
  const reps = DOOR_SETTERS.filter(u => u.status === 'active').slice(0, 3);
  let n = 1;
  // Most homes were knocked once in the last week, some twice; the latest
  // knock decides the pin color. About a third are still untouched.
  SEED_HOMES.forEach((h, i) => {
    if (r() < 0.35) return;
    const times = r() < 0.3 ? 2 : 1;
    let back = Math.floor(r() * 6);
    for (let t = 0; t < times; t++) {
      const last = t === times - 1;
      const status = !last || r() < 0.5 ? 'ds-none' : pick(r, ['ds-later', 'ds-pass', 'ds-info', 'ds-renter', 'ds-later', 'ds-booked']);
      const rep = reps[(i + t) % reps.length];
      const when = at(addDays(today, -back), 10 + Math.floor(r() * 7), Math.floor(r() * 60));
      out.push({ id: `k-${n++}`, homeId: h.id, statusId: h.hasSolar && last ? 'ds-solar' : status, repId: rep.id, at: when });
      back = Math.max(0, back - 1 - Math.floor(r() * 3));
    }
  });
  return out;
}

function buildCalls(today: Date, leads: Lead[], r: () => number): CallLog[] {
  const out: CallLog[] = [];
  const dialers = DIALERS.filter(d => d.status === 'active');
  for (let i = 0; i < 6; i++) {
    const lead = leads[30 + i];
    out.push({
      id: `cl-${i}`, leadId: lead.id, dialerId: dialers[i % dialers.length].id, outcome: 'callback',
      at: at(today, 9, 10 * i),
      callbackAt: at(today, 13 + i, 0),
    });
  }
  void r;
  return out;
}

export const DEFAULT_TEMPLATE =
  'Hi {first}, this is {rep} with the solar team. Sorry I missed you. I have a quick idea to lower your {utility} bill. Reply here or call me back at this number.';

export function seedState(today: Date): FieldState {
  const r = rng(Number(dayKey(today).replace(/-/g, '')));
  const leads = buildLeads(r);
  const stamp = today.toISOString();
  for (const i of [4, 11]) leads[i] = { ...leads[i], dnc: { by: 'd-grace', at: stamp, reason: 'Asked us to stop calling' } };
  return {
    seedDay: dayKey(today),
    users: SEED_USERS,
    campaigns: CAMPAIGNS,
    homes: SEED_HOMES,
    doorStatuses: DEFAULT_DOOR_STATUSES,
    knocks: buildKnocks(today, r),
    appointments: buildAppointments(today, r),
    deals: buildDeals(today, r),
    leads,
    calls: buildCalls(today, leads, r),
    dispatch: {
      day: dayKey(addDays(today, 1)),
      closerIds: CLOSERS.slice(0, 4).map(c => c.id),
      maxEach: 3,
      mode: 'round_robin',
      assignments: {},
      sentAt: null,
    },
    companyTemplate: DEFAULT_TEMPLATE,
    personalTemplates: {},
    dialerProvider: 'manual',
  };
}
