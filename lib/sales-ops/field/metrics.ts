// Plot numbers, computed from the shared entries (knocks, calls, visits,
// deals). Nothing here is stored; every screen derives from the same rows.

import type { DailyStat, FieldState } from './types';
import { dayKey } from './mock-data';

const NO_TALK = new Set(['dialed', 'no_answer', 'voicemail', 'bad_number']);
const SAT = new Set(['sitting', 'report_due', 'signed', 'no_sale']);

// One row per rep per day with activity.
export function computeDailyStats(s: FieldState): DailyStat[] {
  const m = new Map<string, DailyStat>();
  const row = (day: string, repId: string) => {
    const k = `${day}|${repId}`;
    let r = m.get(k);
    if (!r) { r = { day, repId, doors: 0, dials: 0, convos: 0, sets: 0, sits: 0, signed: 0, kw: 0, revenue: 0 }; m.set(k, r); }
    return r;
  };
  const contact = new Map(s.doorStatuses.map(d => [d.id, d.countsAsContact]));
  const d = (iso: string) => dayKey(new Date(iso));

  for (const k of s.knocks) {
    if (k.undoneAt) continue;
    const r = row(d(k.at), k.repId);
    r.doors += 1;
    if (contact.get(k.statusId)) r.convos += 1;
  }
  for (const c of s.calls) {
    const r = row(d(c.at), c.dialerId);
    r.dials += 1;
    if (!NO_TALK.has(c.outcome)) r.convos += 1;
  }
  for (const a of s.appointments) {
    // Setter: credited with the set on the day it was booked, and with the
    // sit and the signature on the day of the visit.
    row(d(a.createdAt), a.setterId).sets += 1;
    if (SAT.has(a.state)) {
      row(d(a.start), a.setterId).sits += 1;
      if (a.closerId) row(d(a.start), a.closerId).sits += 1;
    }
    if (a.state === 'signed') row(d(a.start), a.setterId).signed += 1;
  }
  // Closer signatures, kW and contract value come from deals.
  for (const deal of s.deals) {
    if (!['signed', 'site_survey', 'permitting', 'installed'].includes(deal.status)) continue;
    const r = row(d(deal.lastVisit), deal.closerId);
    r.signed += 1;
    r.kw += deal.kw;
    r.revenue += deal.contractValue;
  }
  return Array.from(m.values());
}

// Latest activity per person (knock, call, booking or report), ISO.
export function lastActivity(s: FieldState): Map<string, string> {
  const m = new Map<string, string>();
  const see = (id: string | null | undefined, at: string | undefined) => {
    if (!id || !at) return;
    const cur = m.get(id);
    if (!cur || at > cur) m.set(id, at);
  };
  for (const k of s.knocks) if (!k.undoneAt) see(k.repId, k.at);
  for (const c of s.calls) see(c.dialerId, c.at);
  for (const a of s.appointments) { see(a.setterId, a.createdAt); see(a.closerId, a.report?.filedAt ?? a.arrivedAt); }
  return m;
}

export function ago(iso: string | undefined, now: number): string {
  if (!iso) return 'No activity yet';
  const min = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (min < 2) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hr ago`;
  const days = Math.round(h / 24);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}
