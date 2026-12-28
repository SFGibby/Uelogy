// Field Desk shared saving: how FieldState maps onto rows in the
// `field_records` table, and how to diff and merge those rows.
// Used by the browser store (to push and apply changes) and by the API route
// (to validate what comes in). No secrets here.

import type { DispatchDraft, DoorStatus, FieldState, Goals, Settings, SurveyQuestion } from './types';

// Array collections in FieldState, keyed by the row `collection` value.
export const LIST_COLLECTIONS = {
  user: 'users',
  campaign: 'campaigns',
  home: 'homes',
  knock: 'knocks',
  appt: 'appointments',
  deal: 'deals',
  lead: 'leads',
  call: 'calls',
  area: 'areas',
  block: 'blocks',
  import: 'imports',
  inbound: 'inbound',
  dnc: 'dncRequests',
  consent: 'consent',
  unit: 'orgUnits',
  member: 'memberships',
  audit: 'audit',
  announce: 'announcements',
  notice: 'notices',
} as const satisfies Record<string, keyof FieldState>;

export type ListCollection = keyof typeof LIST_COLLECTIONS;
type ListKey = (typeof LIST_COLLECTIONS)[ListCollection];

// Single documents live in collection `config`.
export const CONFIG_IDS = ['doorStatuses', 'dispatch', 'templates', 'meta', 'dialer', 'survey', 'goals', 'settings'] as const;
export type ConfigId = (typeof CONFIG_IDS)[number];

export const ALL_COLLECTIONS = [...Object.keys(LIST_COLLECTIONS), 'config'] as string[];

export interface FieldRow {
  collection: string;
  id: string;
  data: Record<string, unknown> | null; // null when deleted
  deleted?: boolean;
  updated_at?: string;
}

export const rowKey = (collection: string, id: string) => `${collection}|${id}`;

const LIST_ENTRIES = Object.entries(LIST_COLLECTIONS) as Array<[ListCollection, ListKey]>;

function configDoc(s: FieldState, id: ConfigId): Record<string, unknown> {
  switch (id) {
    case 'doorStatuses': return { list: s.doorStatuses };
    case 'dispatch': return { ...s.dispatch };
    case 'templates': return { company: s.companyTemplate, personal: s.personalTemplates };
    case 'meta': return { seedDay: s.seedDay };
    case 'dialer': return { provider: s.dialerProvider };
    case 'survey': return { list: s.survey };
    case 'goals': return { ...s.goals };
    case 'settings': return { ...s.settings };
  }
}

// Every row needed to store a whole state (used for seeding).
export function stateToRows(s: FieldState): FieldRow[] {
  const rows: FieldRow[] = [];
  for (const [col, key] of LIST_ENTRIES) {
    for (const item of s[key] as Array<{ id: string }>) rows.push({ collection: col, id: item.id, data: item as unknown as Record<string, unknown> });
  }
  for (const id of CONFIG_IDS) rows.push({ collection: 'config', id, data: configDoc(s, id) });
  return rows;
}

// Rows that changed between two states. Relies on immutable updates: a record
// whose object identity did not change is assumed unchanged.
export function diffState(prev: FieldState, next: FieldState): FieldRow[] {
  const out: FieldRow[] = [];
  for (const [col, key] of LIST_ENTRIES) {
    const a = prev[key] as Array<{ id: string }>;
    const b = next[key] as Array<{ id: string }>;
    if (a === b) continue;
    const before = new Map(a.map(x => [x.id, x]));
    const seen = new Set<string>();
    for (const item of b) {
      seen.add(item.id);
      if (before.get(item.id) !== item) out.push({ collection: col, id: item.id, data: item as unknown as Record<string, unknown> });
    }
    for (const id of before.keys()) if (!seen.has(id)) out.push({ collection: col, id, data: null, deleted: true });
  }
  if (prev.doorStatuses !== next.doorStatuses) out.push({ collection: 'config', id: 'doorStatuses', data: configDoc(next, 'doorStatuses') });
  if (prev.dispatch !== next.dispatch) out.push({ collection: 'config', id: 'dispatch', data: configDoc(next, 'dispatch') });
  if (prev.survey !== next.survey) out.push({ collection: 'config', id: 'survey', data: configDoc(next, 'survey') });
  if (prev.goals !== next.goals) out.push({ collection: 'config', id: 'goals', data: configDoc(next, 'goals') });
  if (prev.settings !== next.settings) out.push({ collection: 'config', id: 'settings', data: configDoc(next, 'settings') });
  if (prev.dialerProvider !== next.dialerProvider) out.push({ collection: 'config', id: 'dialer', data: configDoc(next, 'dialer') });
  if (prev.companyTemplate !== next.companyTemplate || prev.personalTemplates !== next.personalTemplates) {
    out.push({ collection: 'config', id: 'templates', data: configDoc(next, 'templates') });
  }
  return out;
}

// Merge rows from the server into a state. Rows whose key is in `skip`
// (local edits not yet saved) are ignored so typing never gets overwritten.
export function applyRows(s: FieldState, rows: FieldRow[], skip?: Set<string>): FieldState {
  if (rows.length === 0) return s;
  const next: FieldState = { ...s };
  const lists = new Map<ListKey, Map<string, unknown>>();
  const listFor = (key: ListKey) => {
    let m = lists.get(key);
    if (!m) { m = new Map((next[key] as Array<{ id: string }>).map(x => [x.id, x])); lists.set(key, m); }
    return m;
  };
  for (const r of rows) {
    if (skip?.has(rowKey(r.collection, r.id))) continue;
    if (r.collection === 'config') {
      if (r.deleted || !r.data) continue;
      const d = r.data;
      if (r.id === 'doorStatuses' && Array.isArray(d.list)) next.doorStatuses = d.list as DoorStatus[];
      else if (r.id === 'dispatch') next.dispatch = d as unknown as DispatchDraft;
      else if (r.id === 'templates') {
        if (typeof d.company === 'string') next.companyTemplate = d.company;
        if (d.personal && typeof d.personal === 'object') next.personalTemplates = d.personal as Record<string, string>;
      } else if (r.id === 'meta' && typeof d.seedDay === 'string') next.seedDay = d.seedDay;
      else if (r.id === 'dialer' && typeof d.provider === 'string') next.dialerProvider = d.provider;
      else if (r.id === 'survey' && Array.isArray(d.list)) next.survey = d.list as SurveyQuestion[];
      else if (r.id === 'goals' && d.company) next.goals = d as unknown as Goals;
      else if (r.id === 'settings' && d.values) next.settings = d as unknown as Settings;
      continue;
    }
    const key = LIST_COLLECTIONS[r.collection as ListCollection];
    if (!key) continue;
    const m = listFor(key);
    if (r.deleted || !r.data) m.delete(r.id);
    else m.set(r.id, r.data);
  }
  for (const [key, m] of lists) (next as unknown as Record<string, unknown>)[key] = Array.from(m.values());
  return next;
}

// Build a full state from rows, filling anything missing from `base`.
// Collections added after the table was first seeded keep their demo rows
// until the first row of that kind is saved.
const LATE_COLLECTIONS = new Set<string>(['area', 'block', 'import', 'inbound', 'dnc', 'consent', 'unit', 'member', 'audit', 'announce', 'notice']);

export function rowsToState(rows: FieldRow[], base: FieldState): FieldState {
  const empty: FieldState = { ...base };
  const present = new Set(rows.map(r => r.collection));
  for (const [col, key] of LIST_ENTRIES) {
    if (LATE_COLLECTIONS.has(col) && !present.has(col)) continue;
    (empty as unknown as Record<string, unknown>)[key] = [];
  }
  return applyRows(empty, rows.filter(r => !r.deleted));
}

// ---------------------------------------------------------------------------
// Validation (server side, but pure so it can be shared)

export const ID_RE = /^[A-Za-z0-9_.:-]{1,80}$/;
export const MAX_ROW_BYTES = 24_000;

// Walk a value and reject anything too deep, too long or not plain JSON.
export function checkJson(v: unknown, depth = 0): string | null {
  if (depth > 6) return 'too deep';
  if (v === null || typeof v === 'boolean') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? null : 'bad number';
  if (typeof v === 'string') return v.length > 4000 ? 'string too long' : null;
  if (Array.isArray(v)) {
    if (v.length > 600) return 'array too long';
    for (const x of v) { const e = checkJson(x, depth + 1); if (e) return e; }
    return null;
  }
  if (typeof v === 'object') {
    const keys = Object.keys(v as object);
    if (keys.length > 120) return 'too many keys';
    for (const k of keys) {
      if (k.length > 80) return 'key too long';
      const e = checkJson((v as Record<string, unknown>)[k], depth + 1);
      if (e) return e;
    }
    return null;
  }
  return 'unsupported value';
}

export function validateRow(r: unknown): { ok: true; row: FieldRow } | { ok: false; error: string } {
  if (!r || typeof r !== 'object') return { ok: false, error: 'row must be an object' };
  const { collection, id, data, deleted } = r as Record<string, unknown>;
  if (typeof collection !== 'string' || !ALL_COLLECTIONS.includes(collection)) return { ok: false, error: 'unknown collection' };
  if (typeof id !== 'string' || !ID_RE.test(id)) return { ok: false, error: 'bad id' };
  if (collection === 'config' && !(CONFIG_IDS as readonly string[]).includes(id)) return { ok: false, error: 'unknown config doc' };
  if (deleted === true) return { ok: true, row: { collection, id, data: null, deleted: true } };
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'data must be an object' };
  const err = checkJson(data);
  if (err) return { ok: false, error: err };
  if (JSON.stringify(data).length > MAX_ROW_BYTES) return { ok: false, error: 'row too large' };
  if (collection !== 'config' && (data as Record<string, unknown>).id !== id) return { ok: false, error: 'data.id must match id' };
  return { ok: true, row: { collection, id, data: data as Record<string, unknown>, deleted: false } };
}
