// Plot / Campaign rules
// Pure helpers for the Campaigns screen: status, the shapes a campaign covers,
// homes inside them, overlap with other campaigns, recent contact, lead pool
// buckets and the per-campaign numbers. No React here.

import { inRing, type LngLat } from '../../../lib/sales-ops/field/geo';
import type { CallLog, Campaign, CampaignStatus, FieldState, Home, Lead, LeadInventory } from '../../../lib/sales-ops/field/types';

// ---------------------------------------------------------------------------
// Status

export const STATUS_ORDER: CampaignStatus[] = ['setup', 'live', 'paused', 'done'];

export const STATUS_LABEL: Record<CampaignStatus, { label: string; chip: 'good' | 'warn' | 'mute' | 'acc' }> = {
  setup: { label: 'Getting ready', chip: 'warn' },
  live: { label: 'Running', chip: 'good' },
  paused: { label: 'Paused', chip: 'mute' },
  done: { label: 'Finished', chip: 'acc' },
};

export const statusOf = (c: Campaign): CampaignStatus => c.status ?? 'live';

// ---------------------------------------------------------------------------
// Shapes

export interface Shape { id: string; name: string; ring: LngLat[] }

export const MAIN_SHAPE = 'main';

// Every shape the campaign covers. `area` comes first as the main shape.
export function shapesOf(c: Campaign): Shape[] {
  const out: Shape[] = [];
  if (c.area && c.area.length >= 3) out.push({ id: MAIN_SHAPE, name: 'Main shape', ring: c.area });
  for (const x of c.extraAreas ?? []) if (x.ring.length >= 3) out.push({ id: x.id, name: x.name || 'Extra shape', ring: x.ring });
  return out;
}

// Write a list of shapes back onto the campaign: the first becomes `area`.
export function withShapes(c: Campaign, shapes: Shape[]): Campaign {
  const [first, ...rest] = shapes;
  const next: Campaign = { ...c, area: first?.ring, extraAreas: rest.map(s => ({ id: s.id === MAIN_SHAPE ? `sh-${Date.now().toString(36)}` : s.id, name: s.name, ring: s.ring })) };
  if (!first) delete next.area;
  if (!rest.length) delete next.extraAreas;
  return next;
}

export const inRings = (h: Home, rings: LngLat[][]) => rings.some(r => inRing([h.lng, h.lat], r));

export function homesInRings(homes: Home[], rings: LngLat[][]): Home[] {
  const ok = rings.filter(r => r.length >= 3);
  if (!ok.length) return [];
  return homes.filter(h => inRings(h, ok));
}

// Homes a campaign covers: inside any of its shapes, or tagged to it when added.
export function homesOf(c: Campaign, homes: Home[]): Home[] {
  const rings = shapesOf(c).map(s => s.ring);
  return homes.filter(h => h.campaignId === c.id || inRings(h, rings));
}

// ---------------------------------------------------------------------------
// Overlap and recent contact

const YEAR_MS = 365 * 24 * 3600 * 1000;
const digits = (p: string | undefined) => (p ?? '').replace(/\D/g, '').slice(-10);

export interface Overlap {
  homes: number;                                         // homes inside the shapes being checked
  shared: Array<{ id: string; name: string; count: number }>; // other campaigns covering the same homes
  sharedHomes: Set<string>;
  contacted: number;                                     // knocked or called in the last 365 days
  contactedHomes: Set<string>;
}

export function overlapFor(s: FieldState, rings: LngLat[][], selfId: string | null, now = Date.now()): Overlap {
  const inside = homesInRings(s.homes, rings);
  const ids = new Set(inside.map(h => h.id));
  const shared: Overlap['shared'] = [];
  const sharedHomes = new Set<string>();
  for (const c of s.campaigns) {
    if (c.id === selfId || statusOf(c) === 'done') continue;
    const cr = shapesOf(c).map(x => x.ring);
    let count = 0;
    for (const h of inside) {
      if ((h.campaignId === c.id && h.campaignId !== selfId) || inRings(h, cr)) { count++; sharedHomes.add(h.id); }
    }
    if (count) shared.push({ id: c.id, name: c.name || 'Untitled', count });
  }
  shared.sort((a, b) => b.count - a.count);

  const since = now - YEAR_MS;
  const contactedHomes = new Set<string>();
  for (const k of s.knocks) {
    if (!k.undoneAt && ids.has(k.homeId) && Date.parse(k.at) >= since) contactedHomes.add(k.homeId);
  }
  const byPhone = new Map<string, string>();
  for (const h of inside) { const d = digits(h.phone); if (d.length === 10) byPhone.set(d, h.id); }
  for (const c of s.calls) {
    if (Date.parse(c.at) < since) continue;
    if (c.homeId && ids.has(c.homeId)) { contactedHomes.add(c.homeId); continue; }
    const hit = byPhone.get(digits(c.phone));
    if (hit) contactedHomes.add(hit);
  }
  return { homes: inside.length, shared, sharedHomes, contacted: contactedHomes.size, contactedHomes };
}

// ---------------------------------------------------------------------------
// Lead pool buckets

export type Pool = keyof LeadInventory;

export const POOLS: Array<{ key: Pool; label: string; color: string }> = [
  { key: 'untouched', label: 'Not tried', color: '#7F9CFF' },
  { key: 'backInPool', label: 'Back in the pool', color: '#5AB8FF' },
  { key: 'working', label: 'Being worked', color: '#2DD4BF' },
  { key: 'paused', label: 'On hold', color: '#D9B98A' },
  { key: 'visitBooked', label: 'Visit set', color: '#B39DFF' },
  { key: 'exhausted', label: 'Used up', color: '#5C628A' },
  { key: 'blocked', label: 'Do not contact', color: '#FF5E7A' },
  { key: 'won', label: 'Sold', color: '#5EE493' },
];
export const POOL_LABEL = Object.fromEntries(POOLS.map(p => [p.key, p.label])) as Record<Pool, string>;

export const poolOf = (l: Lead): Pool => l.pool ?? (l.dnc ? 'blocked' : 'untouched');

export function emptyInventory(): LeadInventory {
  return { untouched: 0, backInPool: 0, working: 0, paused: 0, visitBooked: 0, exhausted: 0, blocked: 0, won: 0 };
}

export function inventoryOf(leads: Lead[]): LeadInventory {
  const inv = emptyInventory();
  for (const l of leads) inv[poolOf(l)]++;
  return inv;
}

// ---------------------------------------------------------------------------
// Where a lead came from. Plot keeps `origin` and `addedBy` on hand-added leads
// (optional fields, not in the shared Lead type yet).

export type CampaignLead = Lead; // origin, addedBy, addedAt and zip live on Lead now

export function normAddress(a: string): string {
  return a.toLowerCase().replace(/[.,#]/g, ' ').replace(/\b(street)\b/g, 'st').replace(/\b(drive)\b/g, 'dr').replace(/\b(avenue)\b/g, 'ave').replace(/\b(lane)\b/g, 'ln').replace(/\b(road)\b/g, 'rd').replace(/\b(court)\b/g, 'ct').replace(/\s+/g, ' ').trim();
}
export const normPhone10 = digits;

export function originOf(l: CampaignLead, s: FieldState, homeAddrs: Set<string>): string {
  if (l.importId) {
    const imp = s.imports.find(i => i.id === l.importId);
    return imp ? imp.fileName : 'An import';
  }
  if (l.origin === 'hand') return 'Added by hand';
  if (l.origin === 'map' || homeAddrs.has(normAddress(l.address))) return 'From the map';
  return 'Not recorded';
}

// ---------------------------------------------------------------------------
// Numbers per campaign (table row)

const SAT = ['sitting', 'report_due', 'signed', 'no_sale'];

export function campaignNumbers(c: Campaign, s: FieldState, knocked: Set<string>, callsByLead: Map<string, CallLog[]>) {
  const homes = homesOf(c, s.homes);
  const leads = s.leads.filter(l => l.campaignId === c.id);
  const visits = s.appointments.filter(a => a.campaignId === c.id && a.state !== 'canceled');
  const phoneSets = visits.filter(a => a.source === 'phone').length;
  let calls = 0;
  const callers = new Set<string>();
  for (const l of leads) for (const cl of callsByLead.get(l.id) ?? []) { calls++; callers.add(cl.dialerId); }
  for (const a of visits) if (a.source === 'phone' && a.setterId) callers.add(a.setterId);
  return {
    homes: homes.length,
    knocked: homes.filter(h => knocked.has(h.id)).length,
    addedByReps: homes.filter(h => h.addedBy).length,
    leads: leads.length,
    inv: inventoryOf(leads),
    visits: visits.length,
    upcoming: visits.filter(a => ['open', 'booked', 'confirmed'].includes(a.state)).length,
    sat: visits.filter(a => SAT.includes(a.state)).length,
    signed: visits.filter(a => a.state === 'signed').length,
    calls,
    phoneSets,
    callers: callers.size,
  };
}

export type Numbers = ReturnType<typeof campaignNumbers>;

export function callsByLeadMap(calls: CallLog[]): Map<string, CallLog[]> {
  const m = new Map<string, CallLog[]>();
  for (const c of calls) {
    if (!c.leadId || c.outcome === 'dialed') continue;
    const a = m.get(c.leadId);
    if (a) a.push(c); else m.set(c.leadId, [c]);
  }
  return m;
}

export function blankCampaign(id: string, name: string): Campaign {
  return {
    id, name, territory: '', zips: [], homes: 0, addedByHand: 0, overlap: 0,
    inventory: emptyInventory(),
    teamIds: [], spend: 0, appts: 0, closes: 0, leads: 0, hourlyCap: 4, refreshedDaysAgo: 0, notes: '', shape: [],
    status: 'setup', dialerIds: [],
  };
}
