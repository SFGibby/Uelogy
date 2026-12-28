// Plot / Canvass rules
// The small decisions behind the door buttons and pins, kept in one place so
// the map, the street list and the home sheet agree:
// - undone knocks never count;
// - a pin's color follows how many times the home has been knocked;
// - which results a rep is offered depends on the home (fresh, already a lead)
//   and on how often a result was already used there;
// - results can nest one level under another as a second pick.
// Door results saved before these settings existed have none of the new
// fields and behave exactly as before.

import type { CanvassArea, DoorStatus, FieldState, Knock } from '../../../lib/sales-ops/field/types';
import { inRing } from '../../../lib/sales-ops/field/geo';
import { ROLES } from '../../../lib/sales-ops/field/roles';

export const isLive = (k: Knock) => !k.undoneAt;

// Results in the order reps see them. `sort` wins when set, else list order.
export function orderedStatuses(list: DoorStatus[]): DoorStatus[] {
  return list
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (a.s.sort ?? a.i) - (b.s.sort ?? b.i) || a.i - b.i)
    .map(x => x.s);
}

// Pin color for a home whose latest result is `st`, knocked `n` times.
export function pinColor(st: DoorStatus | undefined, n: number): string | null {
  if (!st) return null;
  const c = st.colors?.filter(Boolean) ?? [];
  if (c.length === 0) return st.color;
  return c[Math.min(Math.max(n, 1), c.length) - 1];
}

// The color list as the editor shows it: always at least the main color.
export function colorSlots(st: DoorStatus): string[] {
  const c = st.colors?.filter(Boolean) ?? [];
  return c.length ? c : [st.color];
}

export interface HomeContext {
  fresh: boolean;  // nobody has knocked it (live knocks only)
  lead: boolean;   // someone gave their info, a visit was booked, or it is on the call list
  marks: Map<string, number>; // live knocks per result at this home
}

export function homeContext(liveKnocks: Knock[], statusById: Map<string, DoorStatus>, hasLead: boolean): HomeContext {
  const marks = new Map<string, number>();
  let lead = hasLead;
  for (const k of liveKnocks) {
    marks.set(k.statusId, (marks.get(k.statusId) ?? 0) + 1);
    const st = statusById.get(k.statusId);
    if (k.contactName || k.apptId || st?.action === 'capture' || st?.action === 'book') lead = true;
  }
  return { fresh: liveKnocks.length === 0, lead, marks };
}

// Can this result be tapped at this home right now?
export function offered(st: DoorStatus, ctx: HomeContext): boolean {
  if (!st.visible) return false;
  if (ctx.fresh && st.offeredOnFresh === false) return false;
  if (ctx.lead && st.offeredOnLead === false) return false;
  if (st.maxMarks && st.maxMarks > 0 && (ctx.marks.get(st.id) ?? 0) >= st.maxMarks) return false;
  return true;
}

// First pick: top-level results. A nested result whose parent is gone or
// hidden shows up top so it is never lost.
export function topLevel(list: DoorStatus[]): DoorStatus[] {
  const ids = new Set(list.filter(s => s.visible).map(s => s.id));
  return orderedStatuses(list).filter(s => !s.parentId || !ids.has(s.parentId) || s.parentId === s.id);
}

export function childrenOf(list: DoorStatus[], parentId: string): DoorStatus[] {
  return orderedStatuses(list).filter(s => s.parentId === parentId && s.id !== parentId);
}

// ---------------------------------------------------------------------------
// Areas

export function canHandOut(state: FieldState, userId: string): boolean {
  const u = state.users.find(x => x.id === userId);
  if (!u) return false;
  return !!ROLES.find(r => r.id === u.role)?.grants['doors.areas'];
}

// Org units a person belongs to, including the units above them.
export function unitsOf(state: FieldState, userId: string): Set<string> {
  const out = new Set<string>();
  const byId = new Map((state.orgUnits ?? []).map(u => [u.id, u]));
  for (const m of state.memberships ?? []) {
    if (m.userId !== userId) continue;
    let cur = byId.get(m.unitId);
    let guard = 0;
    while (cur && guard++ < 20) { out.add(cur.id); cur = cur.parentId ? byId.get(cur.parentId) : undefined; }
  }
  return out;
}

// Given straight to them, or to a crew they are directly in.
export function isMine(state: FieldState, a: CanvassArea, userId: string): boolean {
  if (a.ownerId === userId) return true;
  if (!a.teamId) return false;
  return (state.memberships ?? []).some(m => m.userId === userId && m.unitId === a.teamId);
}

export interface AreaCounts { homes: number; knocked: number; contacts: number; sets: number }

export function areaCounts(state: FieldState, ring: Array<[number, number]>, statusById: Map<string, DoorStatus>): AreaCounts {
  const inside = new Set(state.homes.filter(h => inRing([h.lng, h.lat], ring)).map(h => h.id));
  const knocked = new Set<string>();
  let contacts = 0;
  let sets = 0;
  for (const k of state.knocks) {
    if (!isLive(k) || !inside.has(k.homeId)) continue;
    knocked.add(k.homeId);
    const st = statusById.get(k.statusId);
    if (st?.countsAsContact) contacts++;
    if (st?.action === 'book' || k.apptId) sets++;
  }
  return { homes: inside.size, knocked: knocked.size, contacts, sets };
}

export function givenTo(state: FieldState, a: CanvassArea): string {
  if (a.ownerId) return state.users.find(u => u.id === a.ownerId)?.name ?? 'Someone who left';
  if (a.teamId) return (state.orgUnits ?? []).find(u => u.id === a.teamId)?.name ?? 'A crew that was removed';
  return 'Nobody yet';
}
