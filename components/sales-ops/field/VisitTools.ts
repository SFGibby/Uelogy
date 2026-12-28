// Plot / Visits: shared rules for booking, moving and running visits.
// Blocked time, booking hours, the per-campaign hourly cap, visit history and
// who may reopen a filed report. Used by Calendar, My day and the booking form.

import { ROLES } from '../../../lib/sales-ops/field/roles';
import { dayKey } from '../../../lib/sales-ops/field/mock-data';
import type { Appointment, CalendarBlock, FieldState } from '../../../lib/sales-ops/field/types';

// How long a visit holds a closer, for overlap checks against blocked time.
export const VISIT_MINUTES = 90;

// States that still hold a slot on the calendar.
export const HOLDS_SLOT = (a: Appointment) => a.state !== 'canceled' && a.state !== 'no_show';

// States a closer can still head out on.
export const READY_TO_GO: Appointment['state'][] = ['booked', 'confirmed', 'moved'];

export function bookingHours(s: FieldState): { first: number; last: number } {
  const v = s.settings?.values ?? {};
  const first = Number(v['booking.firstHour'] ?? 9);
  const last = Number(v['booking.lastHour'] ?? 19);
  return { first: Number.isFinite(first) ? first : 9, last: Number.isFinite(last) ? Math.max(last, first) : 19 };
}

export function hourOptions(s: FieldState): string[] {
  const { first, last } = bookingHours(s);
  const out: string[] = [];
  for (let h = first; h <= last; h++) out.push(`${String(h).padStart(2, '0')}:00`);
  return out;
}

export function label12(t: string) {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export function hourLabel(h: number) {
  return label12(`${String(h).padStart(2, '0')}:00`);
}

// Blocks that overlap a visit starting at `start`, for this closer or for everyone.
export function blocksAt(blocks: CalendarBlock[], start: Date, closerId: string | null): CalendarBlock[] {
  const a = start.getTime();
  const b = a + VISIT_MINUTES * 60_000;
  return blocks.filter(bl =>
    (bl.userId === null || (closerId != null && bl.userId === closerId)) &&
    Date.parse(bl.start) < b && Date.parse(bl.end) > a,
  );
}

// Is this closer free of blocked time for a visit at `start`?
export function closerBlocked(blocks: CalendarBlock[], start: Date, closerId: string): CalendarBlock | undefined {
  return blocksAt(blocks, start, closerId)[0];
}

export function blocksOnDay(blocks: CalendarBlock[], dKey: string): CalendarBlock[] {
  return blocks.filter(bl => dayKey(new Date(bl.start)) <= dKey && dayKey(new Date(Date.parse(bl.end) - 1)) >= dKey)
    .sort((x, y) => x.start.localeCompare(y.start));
}

// Visits already in this campaign's hour, not counting `exceptId`.
export function hourCount(s: FieldState, campaignId: string, start: Date, exceptId?: string): number {
  return s.appointments.filter(a =>
    a.id !== exceptId && a.campaignId === campaignId && HOLDS_SLOT(a) &&
    dayKey(new Date(a.start)) === dayKey(start) && new Date(a.start).getHours() === start.getHours(),
  ).length;
}

export interface SlotCheck {
  cap: number;
  count: number;
  full: boolean;
  outsideHours: boolean;
  blocks: CalendarBlock[];
  closerBusy: Appointment | undefined;
}

export function checkSlot(s: FieldState, campaignId: string, start: Date, closerId: string | null, exceptId?: string): SlotCheck {
  const cap = s.campaigns.find(c => c.id === campaignId)?.hourlyCap ?? 99;
  const count = hourCount(s, campaignId, start, exceptId);
  const { first, last } = bookingHours(s);
  const h = start.getHours() + start.getMinutes() / 60;
  const closerBusy = closerId
    ? s.appointments.find(a => a.id !== exceptId && a.closerId === closerId && HOLDS_SLOT(a) &&
        Math.abs(Date.parse(a.start) - start.getTime()) < VISIT_MINUTES * 60_000)
    : undefined;
  return { cap, count, full: count >= cap, outsideHours: h < first || h > last, blocks: blocksAt(s.blocks ?? [], start, closerId), closerBusy };
}

export function blockWho(bl: CalendarBlock, nameOf: (id: string) => string) {
  return bl.userId ? nameOf(bl.userId) : 'Everyone';
}

export function blockSpan(bl: CalendarBlock) {
  const t = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${t(bl.start)} to ${t(bl.end)}`;
}

// Append a line to a visit's history.
export function withHistory(a: Appointment, by: string, what: string): Appointment {
  return { ...a, history: [...(a.history ?? []), { at: new Date().toISOString(), by, what }] };
}

// Patch one appointment and record what happened.
export function changeAppt(s: FieldState, id: string, by: string, what: string, p: Partial<Appointment>): FieldState {
  return { ...s, appointments: s.appointments.map(a => a.id === id ? withHistory({ ...a, ...p }, by, what) : a) };
}

export function canDo(s: FieldState, userId: string, perm: string): boolean {
  const u = s.users.find(x => x.id === userId);
  if (!u) return false;
  return !!ROLES.find(r => r.id === u.role)?.grants[perm];
}

export function photosRequired(s: FieldState): boolean {
  return s.settings?.values?.['report.photosRequired'] === true;
}

export const METHOD_LABEL: Record<NonNullable<Appointment['bookingMethod']>, string> = {
  door: 'At the door',
  phone: 'On a call',
  inbound: 'Web lead call back',
  manual: 'Added by hand',
};

export function solarLine(a: Appointment): string {
  const q = a.qualification;
  if (!q || q.existingSolar === undefined) return 'Not asked';
  if (q.existingSolar === null) return 'None';
  return [q.existingSolar.company || 'Unknown company', q.existingSolar.year ? `put in ${q.existingSolar.year}` : ''].filter(Boolean).join(', ');
}
