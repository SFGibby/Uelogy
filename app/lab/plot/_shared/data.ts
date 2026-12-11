// Invented data for the Plot design mocks under /lab/plot. Nothing here is real.

// Palette is fixed across all three directions: the live Plot / Gibson tokens
// (lib/sales-ops/reporting-design.ts GIBSON + FIELD, door pins from mock-data).
export const P = {
  ink: '#0D1023',
  surface: '#171B38',
  surfaceSub: '#1E2346',
  surfaceHi: '#242A58',
  line: 'rgba(255,255,255,0.08)',
  lineHi: 'rgba(255,255,255,0.15)',
  text: '#FFFFFF',
  subtle: '#CED3E8',
  muted: '#8B91B5',
  sun: '#FAD646',
  good: '#5EE493',
  watch: '#FFD54F',
  behind: '#FF5E7A',
  pinBlue: '#5AB8FF',
  pinViolet: '#B39DFF',
  pinOrange: '#FF8A4C',
  pinWhite: '#EEF0FA',
} as const;

// Board origin for invented coordinates (a neighborhood in St. George, UT).
const LAT0 = 37.1302;
const LNG0 = -113.5521;
export function geoFor(x: number, y: number) {
  return { lat: +(LAT0 - y * 0.000012).toFixed(6), lng: +(LNG0 + x * 0.000015).toFixed(6) };
}
export function geoForId(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 100000;
  return { lat: +(37.08 + (h % 900) / 10000).toFixed(6), lng: +(-113.62 + (h % 1300) / 10000).toFixed(6) };
}

export type Section =
  | 'today'
  | 'canvass'
  | 'dialer'
  | 'calendar'
  | 'day'
  | 'deals'
  | 'campaigns'
  | 'team';

export const SECTIONS: { id: Section; label: string; short: string }[] = [
  { id: 'today', label: 'Today', short: 'Today' },
  { id: 'canvass', label: 'Canvass', short: 'Doors' },
  { id: 'dialer', label: 'Dialer', short: 'Calls' },
  { id: 'day', label: 'My day', short: 'Day' },
  { id: 'calendar', label: 'Calendar', short: 'Calendar' },
  { id: 'deals', label: 'Deals', short: 'Deals' },
  { id: 'campaigns', label: 'Campaigns', short: 'Campaigns' },
  { id: 'team', label: 'Team', short: 'Team' },
];

// ---------------------------------------------------------------------------
// Doors

export type Result = 'nh' | 'talk' | 'set' | 'sold' | 'dnk';

// Colors are the live door-pin colors.
export const RESULTS: { id: Result; code: string; label: string; hold: boolean; color: string }[] = [
  { id: 'nh', code: 'NH', label: 'Not home', hold: false, color: '#8B91B5' },
  { id: 'talk', code: 'TK', label: 'Talked', hold: false, color: '#5AB8FF' },
  { id: 'set', code: 'SET', label: 'Set', hold: true, color: '#5EE493' },
  { id: 'sold', code: 'SLD', label: 'Sold', hold: true, color: '#FAD646' },
  { id: 'dnk', code: 'DNK', label: 'Do not knock', hold: true, color: '#FF5E7A' },
];
export const RESULT_COLOR: Record<Result, string> = Object.fromEntries(RESULTS.map((r) => [r.id, r.color])) as Record<Result, string>;

export interface Door {
  id: string;
  street: string;
  num: number;
  x: number;
  y: number;
  lat: number;
  lng: number;
  owner: string;
  result: Result | null;
  attempts: number;
  lastAt: string;
  bill: number;
  solar: boolean;
  today: boolean; // logged today (counts toward the strip)
}

const SURNAMES = [
  'Ruiz', 'Okafor', 'Lindqvist', 'Pham', 'Barrett', 'Sandoval', 'Whitcomb', 'Ahn', 'Delgado',
  'Kowalski', 'Mendez', 'Thorne', 'Haddad', 'Nakamura', 'Pryor', 'Vance', 'Oduya', 'Castillo',
  'Brennan', 'Iverson', 'Moreau', 'Yazzie', 'Fontaine', 'Gill', 'Holloway', 'Ibarra', 'Jensen',
  'Keane', 'Lowell', 'Marsh', 'Nolan', 'Ortega', 'Pruitt', 'Quinlan', 'Rasmussen', 'Soto',
  'Tran', 'Ueda', 'Valdez', 'Wren', 'Abbott', 'Beck', 'Cho', 'Dorsey', 'Ellison', 'Farr',
  'Greer', 'Hale', 'Ivers', 'Joyner', 'Kerr', 'Lund', 'Mayo', 'Nash', 'Orr', 'Pace',
];

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Larkspur Ln runs left to right across the middle of a 1000 x 1000 board.
// Odd numbers on the north side, even on the south. Quail Ct drops south.
// Ash St runs across the top and was finished yesterday.
export const ACTIVE_STREET = 'Larkspur Ln';

// Results already logged on Larkspur today, keyed by house number.
const LARKSPUR_TODAY: Record<number, Result> = {
  101: 'nh', 103: 'talk', 105: 'nh', 107: 'set', 109: 'nh', 111: 'dnk', 113: 'nh',
  100: 'talk', 102: 'nh', 104: 'nh', 106: 'talk', 108: 'set', 110: 'talk', 112: 'nh',
};

export function buildDoors(): Door[] {
  const rnd = seeded(42);
  const doors: Door[] = [];
  let n = 0;
  const name = () => SURNAMES[n++ % SURNAMES.length];
  for (let i = 0; i < 20; i++) {
    for (const side of ['odd', 'even'] as const) {
      const num = side === 'odd' ? 101 + i * 2 : 100 + i * 2;
      const r = LARKSPUR_TODAY[num] ?? null;
      doors.push({
        id: `lk-${num}`,
        street: 'Larkspur Ln',
        num,
        x: 120 + i * 40,
        y: side === 'odd' ? 466 : 534,
        lat: 0,
        lng: 0,
        owner: name(),
        result: r,
        attempts: r === 'nh' ? 1 + Math.floor(rnd() * 3) : r ? 1 : 0,
        lastAt: r ? `${10 + Math.floor(rnd() * 5)}:${String(Math.floor(rnd() * 60)).padStart(2, '0')}` : '',
        bill: 140 + Math.round(rnd() * 22) * 10,
        solar: rnd() > 0.92,
        today: !!r,
      });
    }
  }
  for (let i = 0; i < 6; i++) {
    for (const side of ['west', 'east'] as const) {
      const num = side === 'west' ? 1 + i * 2 : 2 + i * 2;
      doors.push({
        id: `qc-${num}`,
        street: 'Quail Ct',
        num,
        x: side === 'west' ? 506 : 574,
        y: 590 + i * 44,
        lat: 0,
        lng: 0,
        owner: name(),
        result: null,
        attempts: 0,
        lastAt: '',
        bill: 150 + Math.round(rnd() * 20) * 10,
        solar: false,
        today: false,
      });
    }
  }
  const ash: Result[] = ['nh', 'talk', 'nh', 'nh', 'set', 'talk', 'nh', 'dnk', 'talk', 'nh', 'sold', 'nh', 'talk', 'nh', 'nh', 'talk'];
  for (let i = 0; i < 16; i++) {
    const num = 200 + i * 4;
    doors.push({
      id: `as-${num}`,
      street: 'Ash St',
      num,
      x: 200 + i * 42,
      y: i % 2 ? 214 : 146,
      lat: 0,
      lng: 0,
      owner: name(),
      result: ash[i],
      attempts: 1,
      lastAt: 'Wed',
      bill: 160 + Math.round(rnd() * 18) * 10,
      solar: false,
      today: false,
    });
  }
  return doors.map((d) => ({ ...d, ...geoFor(d.x, d.y) }));
}

// Street geometry for the stylized map. Coordinates on a 1000 x 1000 board.
export const MAP = {
  streets: [
    { name: 'Larkspur Ln', d: 'M 40 500 L 960 500', major: false, label: { x: 860, y: 492 } },
    { name: 'Ash St', d: 'M 120 180 L 960 180', major: false, label: { x: 860, y: 172 } },
    { name: 'Quail Ct', d: 'M 540 500 L 540 840', major: false, label: { x: 548, y: 600 } },
    { name: 'Ridgeview Dr', d: 'M 80 40 L 80 960', major: true, label: { x: 90, y: 300 } },
    { name: 'Canyon Rd', d: 'M 0 930 C 300 880 620 900 1000 760', major: true, label: { x: 700, y: 862 } },
    { name: 'Fern Way', d: 'M 960 60 L 960 960', major: false, label: { x: 900, y: 340 } },
    { name: 'Sage Ln', d: 'M 80 330 L 960 330', major: false, label: { x: 860, y: 322 } },
    { name: 'Briar Ct', d: 'M 300 500 L 300 700', major: false, label: { x: 308, y: 690 } },
    { name: 'Briar Ct', d: 'M 760 500 L 760 700', major: false, label: { x: 768, y: 690 } },
  ],
  culDeSacs: [
    { x: 540, y: 850, r: 34 },
    { x: 300, y: 710, r: 26 },
    { x: 760, y: 710, r: 26 },
  ],
  park: 'M 610 560 L 720 560 L 720 700 L 640 760 L 610 700 Z',
  creek: 'M 0 620 C 120 600 180 680 260 640 C 320 610 360 760 420 800 C 470 830 500 900 470 1000',
  territory: 'M 96 120 L 944 120 L 944 880 L 96 880 Z',
};

export function mapsLinks(lat: number, lng: number) {
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
    apple: `https://maps.apple.com/?daddr=${lat},${lng}`,
  };
}

// ---------------------------------------------------------------------------
// Dialer

export type CallResult = 'na' | 'vm' | 'cb' | 'ni' | 'bk' | 'bad' | 'dnc';

export const CALL_RESULTS: { id: CallResult; code: string; label: string; hold: boolean }[] = [
  { id: 'na', code: 'NA', label: 'No answer', hold: false },
  { id: 'vm', code: 'VM', label: 'Voicemail', hold: false },
  { id: 'cb', code: 'CB', label: 'Call back', hold: false },
  { id: 'ni', code: 'NI', label: 'Not interested', hold: false },
  { id: 'bk', code: 'BK', label: 'Booked', hold: true },
  { id: 'bad', code: 'BAD', label: 'Bad number', hold: false },
  { id: 'dnc', code: 'DNC', label: 'Do not call', hold: true },
];

export interface Lead {
  id: string;
  name: string;
  town: string;
  address: string;
  phone: string;
  bill: number;
  utility: string;
  due: string; // HH:MM
  source: 'door' | 'web' | 'referral';
  history: (CallResult | null)[]; // last five attempts, oldest first
}

export const LEADS: Lead[] = [
  { id: 'l1', name: 'Dana Whitcomb', town: 'Washington', address: '318 Cottonwood Dr', phone: '(435) 555-0142', bill: 238, utility: 'RMP', due: '4:30', source: 'door', history: [null, null, 'na', 'vm', 'cb'] },
  { id: 'l2', name: 'Marco Ibarra', town: 'St. George', address: '77 Red Hills Pkwy', phone: '(435) 555-0187', bill: 191, utility: 'RMP', due: '4:35', source: 'web', history: [null, null, null, null, 'na'] },
  { id: 'l3', name: 'Ruth Haddad', town: 'Ivins', address: '1204 Kayenta Pl', phone: '(435) 555-0119', bill: 312, utility: 'RMP', due: '4:40', source: 'referral', history: [null, null, null, null, null] },
  { id: 'l4', name: 'Kenji Ueda', town: 'Hurricane', address: '45 Sky Mtn Blvd', phone: '(435) 555-0163', bill: 205, utility: 'Hurricane City', due: '4:45', source: 'door', history: [null, 'na', 'na', 'vm', 'na'] },
  { id: 'l5', name: 'Alma Castillo', town: 'Santa Clara', address: '920 Pioneer Pkwy', phone: '(435) 555-0108', bill: 264, utility: 'Santa Clara', due: '4:50', source: 'web', history: [null, null, null, 'vm', 'cb'] },
  { id: 'l6', name: 'Trevor Lund', town: 'St. George', address: '2210 Dixie Dr', phone: '(435) 555-0171', bill: 178, utility: 'RMP', due: '5:00', source: 'door', history: [null, null, null, null, 'na'] },
  { id: 'l7', name: 'Priya Nash', town: 'Washington', address: '6 Coral Ridge Ct', phone: '(435) 555-0136', bill: 289, utility: 'RMP', due: '5:05', source: 'referral', history: [null, null, null, null, null] },
  { id: 'l8', name: 'Hal Brennan', town: 'Ivins', address: '388 Tuacahn Dr', phone: '(435) 555-0154', bill: 222, utility: 'RMP', due: '5:15', source: 'web', history: ['na', 'na', 'vm', 'na', 'vm'] },
  { id: 'l9', name: 'Lena Moreau', town: 'Hurricane', address: '14 Turf Sod Rd', phone: '(435) 555-0129', bill: 199, utility: 'Hurricane City', due: '5:20', source: 'door', history: [null, null, null, 'na', 'na'] },
  { id: 'l10', name: 'Omar Delgado', town: 'St. George', address: '501 Bluff St', phone: '(435) 555-0193', bill: 341, utility: 'RMP', due: '5:30', source: 'web', history: [null, null, null, null, 'cb'] },
  { id: 'l11', name: 'Wes Pruitt', town: 'Santa Clara', address: '73 Lava Flow Dr', phone: '(435) 555-0115', bill: 187, utility: 'Santa Clara', due: '5:40', source: 'door', history: [null, null, null, null, null] },
  { id: 'l12', name: 'Gina Soto', town: 'Washington', address: '1680 Telegraph St', phone: '(435) 555-0178', bill: 256, utility: 'RMP', due: '5:45', source: 'referral', history: [null, null, 'na', 'na', 'vm'] },
];

export const SCRIPT: string[] = [
  'Confirm it is them and the address.',
  'Ask what they paid last summer.',
  'Roof age and any shade on the south side.',
  'Who else is on the title.',
  'Offer two visit times.',
];

// ---------------------------------------------------------------------------
// Team

export interface Rep {
  id: string;
  name: string;
  initials: string;
  role: 'setter' | 'closer';
  hours: number[]; // doors per hour, 10am to 5pm; -1 = not yet
  setHours: number[]; // hour indexes where a set happened
  talks: number;
  sold: number;
}

export const REPS: Rep[] = [
  { id: 'r1', name: 'Jace Holloway', initials: 'JH', role: 'setter', hours: [11, 14, 9, 13, 15, 12, -1, -1], setHours: [1, 4, 4], talks: 21, sold: 1 },
  { id: 'r2', name: 'Maya Ortega', initials: 'MO', role: 'setter', hours: [12, 10, 13, 11, 12, 14, -1, -1], setHours: [2, 5], talks: 24, sold: 0 },
  { id: 'r3', name: 'Sam Keane', initials: 'SK', role: 'setter', hours: [9, 12, 8, 10, 11, 9, -1, -1], setHours: [3], talks: 15, sold: 1 },
  { id: 'r4', name: 'Bri Tran', initials: 'BT', role: 'setter', hours: [10, 11, 12, 6, 13, 10, -1, -1], setHours: [0, 4], talks: 19, sold: 0 },
  { id: 'r5', name: 'Luis Valdez', initials: 'LV', role: 'setter', hours: [8, 9, 7, 9, 10, 8, -1, -1], setHours: [], talks: 12, sold: 0 },
  { id: 'r6', name: 'Kara Wren', initials: 'KW', role: 'setter', hours: [7, 10, 0, 0, 9, 11, -1, -1], setHours: [5], talks: 13, sold: 0 },
  { id: 'r7', name: 'Theo Marsh', initials: 'TM', role: 'setter', hours: [6, 8, 9, 7, 5, 6, -1, -1], setHours: [], talks: 9, sold: 0 },
  { id: 'r8', name: 'Ines Cho', initials: 'IC', role: 'setter', hours: [11, 13, 12, 14, 0, 0, -1, -1], setHours: [1, 3], talks: 18, sold: 1 },
];

export const HOUR_LABELS = ['10', '11', '12', '1', '2', '3', '4', '5'];

export function repDoors(r: Rep) {
  return r.hours.reduce((a, b) => a + Math.max(0, b), 0);
}

// ---------------------------------------------------------------------------
// Campaigns

export interface Campaign {
  id: string;
  name: string;
  spend: number;
  knocked: number;
  talked: number;
  set: number;
  sat: number;
  sold: number;
  weeks: number[]; // sales per week, last 8 weeks
}

export const CAMPAIGNS: Campaign[] = [
  { id: 'c1', name: 'Maple Ridge', spend: 9890, knocked: 812, talked: 140, set: 31, sat: 22, sold: 9, weeks: [0, 1, 1, 2, 0, 1, 2, 2] },
  { id: 'c2', name: 'Coral Canyon', spend: 7420, knocked: 640, talked: 102, set: 19, sat: 12, sold: 4, weeks: [1, 0, 0, 1, 1, 0, 1, 0] },
  { id: 'c3', name: 'Green Valley', spend: 11200, knocked: 905, talked: 171, set: 38, sat: 30, sold: 12, weeks: [1, 2, 1, 1, 2, 2, 1, 2] },
  { id: 'c4', name: 'Sky Mountain', spend: 4310, knocked: 388, talked: 51, set: 8, sat: 5, sold: 1, weeks: [0, 0, 0, 0, 1, 0, 0, 0] },
];

export const FUNNEL: { key: keyof Pick<Campaign, 'knocked' | 'talked' | 'set' | 'sat' | 'sold'>; label: string }[] = [
  { key: 'knocked', label: 'Knocked' },
  { key: 'talked', label: 'Talked' },
  { key: 'set', label: 'Set' },
  { key: 'sat', label: 'Sat' },
  { key: 'sold', label: 'Sold' },
];

export function costPerSale(c: Campaign) {
  return c.sold ? Math.round(c.spend / c.sold) : 0;
}

// ---------------------------------------------------------------------------
// Deals

export type Stage = 'booked' | 'signed' | 'survey' | 'permit' | 'installed';

export const STAGES: { id: Stage; label: string }[] = [
  { id: 'booked', label: 'Booked' },
  { id: 'signed', label: 'Signed' },
  { id: 'survey', label: 'Survey' },
  { id: 'permit', label: 'Permit' },
  { id: 'installed', label: 'Installed' },
];

export interface Deal {
  id: string;
  name: string;
  address: string;
  stage: Stage;
  value: number;
  kw: number;
  days: number;
  closer: string;
}

export const DEALS: Deal[] = [
  { id: 'd1', name: 'Ruiz', address: '212 Elm St', stage: 'booked', value: 0, kw: 0, days: 0, closer: 'AV' },
  { id: 'd2', name: 'Okafor', address: '48 Desert Rose Ln', stage: 'booked', value: 0, kw: 0, days: 1, closer: 'RP' },
  { id: 'd3', name: 'Pham', address: '930 Sunbrook Dr', stage: 'booked', value: 0, kw: 0, days: 2, closer: 'AV' },
  { id: 'd4', name: 'Sandoval', address: '15 Gap Canyon Pkwy', stage: 'signed', value: 38400, kw: 8.4, days: 3, closer: 'DN' },
  { id: 'd5', name: 'Ahn', address: '702 Snow Canyon Dr', stage: 'signed', value: 44100, kw: 9.6, days: 1, closer: 'AV' },
  { id: 'd6', name: 'Kowalski', address: '3381 Bloomington Dr', stage: 'survey', value: 31800, kw: 7.2, days: 6, closer: 'RP' },
  { id: 'd7', name: 'Mendez', address: '27 Paradise Canyon', stage: 'survey', value: 52600, kw: 11.4, days: 9, closer: 'DN' },
  { id: 'd8', name: 'Thorne', address: '119 Little Valley Rd', stage: 'permit', value: 40250, kw: 8.8, days: 14, closer: 'AV' },
  { id: 'd9', name: 'Nakamura', address: '560 Brigham Rd', stage: 'permit', value: 36900, kw: 8.0, days: 22, closer: 'RP' },
  { id: 'd10', name: 'Price', address: '88 Mall Dr', stage: 'permit', value: 47700, kw: 10.2, days: 31, closer: 'DN' },
  { id: 'd11', name: 'Vance', address: '1450 Riverside Dr', stage: 'installed', value: 33300, kw: 7.6, days: 2, closer: 'AV' },
];

// ---------------------------------------------------------------------------
// Calendar

export interface Closer {
  id: string;
  name: string;
  initials: string;
}

export const CLOSERS: Closer[] = [
  { id: 'AV', name: 'Ava Vance', initials: 'AV' },
  { id: 'RP', name: 'Reid Pace', initials: 'RP' },
  { id: 'DN', name: 'Dev Nolan', initials: 'DN' },
];

export interface Appt {
  id: string;
  name: string;
  address: string;
  start: number; // hour, 24h, may be fractional
  closer: string | null;
  state: 'booked' | 'confirmed' | 'sitting' | 'open';
}

export const APPTS: Appt[] = [
  { id: 'a1', name: 'Ruiz', address: '212 Elm St', start: 16.5, closer: 'AV', state: 'confirmed' },
  { id: 'a2', name: 'Okafor', address: '48 Desert Rose Ln', start: 13, closer: 'RP', state: 'sitting' },
  { id: 'a3', name: 'Pham', address: '930 Sunbrook Dr', start: 18, closer: 'AV', state: 'booked' },
  { id: 'a4', name: 'Greer', address: '67 Sugarloaf Dr', start: 11, closer: 'DN', state: 'confirmed' },
  { id: 'a5', name: 'Hale', address: '401 Foremaster Dr', start: 15, closer: 'DN', state: 'booked' },
  { id: 'a6', name: 'Joyner', address: '1120 Mathis Park Ct', start: 17, closer: null, state: 'open' },
  { id: 'a7', name: 'Kerr', address: '88 Vermillion Ave', start: 19, closer: null, state: 'open' },
  { id: 'a8', name: 'Lowell', address: '233 Main St', start: 14, closer: 'AV', state: 'booked' },
];

export function fmtHour(h: number) {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  const h12 = hh > 12 ? hh - 12 : hh;
  return `${h12}:${String(mm).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// My day (the signed-in rep: Jace Holloway)

export const ME = {
  name: 'Jace',
  goal: 90,
  callbacks: 5,
  next: { time: '4:30', name: 'Ruiz', address: '212 Elm St' },
};

export function money(n: number) {
  return '$' + n.toLocaleString('en-US');
}
