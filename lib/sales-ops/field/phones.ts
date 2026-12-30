// Plot phones rules: call hours, the contact record, do-not-contact requests
// and lead pool buckets. Pure functions on FieldState, used by the Dialer and
// the web leads queue. Call them inside one update() with the change they
// belong to.
//
// Do not contact is a request now. A caller asks ('add'), the lead comes off
// every list right away while it waits, and a call desk lead or owner approves
// or declines it. Taking a household off the list is a 'lift' request, and
// approving one is logged as high risk. Leads that already carry lead.dnc stay
// blocked.
//
// Pool buckets (lead.pool) match the campaign lead inventory keys. The dialer
// keeps them current: working while a caller has the lead, back in the pool
// when they let it go, visit booked, exhausted (out of tries, not interested,
// bad number) and blocked (do not contact, approved or pending).

import { addAudit } from './audit';
import { toE164 } from './dialer/types';
import type { CallLog, CallOutcome, ConsentEvent, DncRequest, FieldState, FieldUser, Lead, LeadInventory } from './types';

type Pool = keyof LeadInventory;

// The wording read to the homeowner before we log that they agreed.
export const CONSENT_WORDING =
  'Is it okay if we call and text you at this number about solar for your home? You can tell us to stop at any time.';

// ---------------------------------------------------------------------------
// Settings

export function settingNum(s: FieldState, key: string, fallback: number): number {
  const v = s.settings?.values?.[key];
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

export const maxAttempts = (s: FieldState) => settingNum(s, 'dialer.maxAttempts', 6);

export function callHours(s: FieldState): { start: number; end: number } {
  return { start: settingNum(s, 'dialer.callHoursStart', 9), end: settingNum(s, 'dialer.callHoursEnd', 20) };
}

export function hourLabel(h: number): string {
  const hh = ((h % 24) + 24) % 24;
  return `${((hh + 11) % 12) + 1} ${hh < 12 ? 'AM' : 'PM'}`;
}

// Rough US time zone from a ZIP, so call hours follow the homeowner's clock,
// not the rep's. Close enough for a calling window; unknown ZIPs use the rep's.
export function zipTimeZone(zip?: string): string | undefined {
  if (!/^\d{3}/.test(zip ?? '')) return undefined;
  const z = Number(zip!.slice(0, 3));
  const inR = (lo: number, hi: number) => z >= lo && z <= hi;
  if (inR(967, 968)) return 'Pacific/Honolulu';
  if (inR(995, 999)) return 'America/Anchorage';
  if (inR(850, 865)) return 'America/Phoenix';
  if (inR(889, 898) || inR(900, 994)) return 'America/Los_Angeles';
  if (inR(798, 799) || z === 885 || inR(590, 599) || inR(800, 884) || inR(899, 899)) return 'America/Denver';
  if (inR(350, 372) || inR(380, 397) || inR(500, 589) || inR(600, 797)) return 'America/Chicago';
  return 'America/New_York';
}

function hourIn(at: Date, tz?: string): number {
  if (!tz) return at.getHours() + at.getMinutes() / 60;
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(at);
  const n = (t: string) => Number(parts.find(p => p.type === t)?.value ?? 0);
  return n('hour') + n('minute') / 60;
}

// True when `at` falls outside the allowed calling window (end hour exclusive),
// on the homeowner's clock when their ZIP is known.
export function outsideCallHours(s: FieldState, at: Date = new Date(), zip?: string): boolean {
  const { start, end } = callHours(s);
  const h = hourIn(at, zipTimeZone(zip));
  return h < start || h >= end;
}

// Ask before dialing outside call hours. Returns true when it is fine to go on.
export function okToDialNow(s: FieldState, zip?: string): boolean {
  if (!outsideCallHours(s, new Date(), zip)) return true;
  const { start, end } = callHours(s);
  if (typeof window === 'undefined') return false;
  return window.confirm(`It is outside call hours for this homeowner (${hourLabel(start)} to ${hourLabel(end)} their time). Only call if they asked you to call now. Call anyway?`);
}

// ---------------------------------------------------------------------------
// Contact record

export function addConsent(s: FieldState, ev: Omit<ConsentEvent, 'id' | 'at'> & { at?: string }): FieldState {
  const e: ConsentEvent = {
    id: `ce-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    at: ev.at ?? new Date().toISOString(),
    leadId: ev.leadId, phone: ev.phone, kind: ev.kind, text: ev.text, source: ev.source, by: ev.by,
  };
  return { ...s, consent: [...s.consent, e] };
}

export function consentFor(s: FieldState, leadId: string, phone?: string): ConsentEvent[] {
  const n = phone ? toE164(phone) : '';
  return s.consent
    .filter(e => e.leadId === leadId || (!!n && !!e.phone && toE164(e.phone) === n))
    .sort((a, b) => b.at.localeCompare(a.at));
}

export const CONSENT_LABEL: Record<ConsentEvent['kind'], string> = {
  agreed: 'Agreed to be contacted',
  agreed_texts: 'Agreed to texts',
  opted_out: 'Asked us to stop',
  contact_allowed_again: 'Contact allowed again',
  called: 'Called',
  texted: 'Texted',
  result: 'Result',
};

// ---------------------------------------------------------------------------
// Do not contact

export function pendingDnc(s: FieldState, leadId: string, kind?: DncRequest['kind']): DncRequest | undefined {
  return s.dncRequests.find(r => r.leadId === leadId && r.state === 'pending' && (!kind || r.kind === kind));
}

// Off every list: flagged, or a stop request is waiting for review.
export function isHeld(s: FieldState, lead: Lead): boolean {
  return !!lead.dnc || !!pendingDnc(s, lead.id, 'add');
}

export function canReviewDnc(user: FieldUser | undefined): boolean {
  return !!user && user.status === 'active' && (user.role === 'owner' || user.role === 'call_desk_lead');
}

function mapLead(s: FieldState, leadId: string, fn: (l: Lead) => Lead): FieldState {
  return { ...s, leads: s.leads.map(l => l.id === leadId ? fn(l) : l) };
}

export function setPool(l: Lead, pool: Pool, note?: string, assignedTo: string | null = null): Lead {
  const next: Lead = { ...l, pool, assignedTo };
  if (note) next.poolNote = note; else delete next.poolNote;
  return next;
}

export function requestDnc(s: FieldState, by: string, lead: Lead, reason: string, source = 'Phone'): FieldState {
  if (lead.dnc || pendingDnc(s, lead.id, 'add')) return s;
  const why = reason.trim() || 'Asked us to stop calling';
  const req: DncRequest = {
    id: `dr-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    leadId: lead.id, phone: lead.phone, kind: 'add', reason: why, by, at: new Date().toISOString(), state: 'pending',
  };
  let next: FieldState = { ...s, dncRequests: [...s.dncRequests, req] };
  next = mapLead(next, lead.id, l => setPool(l, 'blocked', 'Do not contact, waiting for review'));
  next = addConsent(next, { leadId: lead.id, phone: lead.phone, kind: 'opted_out', text: why, source, by });
  return addAudit(next, by, 'dnc.request', lead.name, `Asked to stop contact: ${why}`);
}

export function requestLift(s: FieldState, by: string, lead: Lead, reason: string): FieldState {
  if (!lead.dnc || pendingDnc(s, lead.id, 'lift')) return s;
  const why = reason.trim();
  const req: DncRequest = {
    id: `dr-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    leadId: lead.id, phone: lead.phone, kind: 'lift', reason: why, by, at: new Date().toISOString(), state: 'pending',
  };
  return addAudit({ ...s, dncRequests: [...s.dncRequests, req] }, by, 'dnc.lift_request', lead.name, `Asked to allow contact again: ${why}`);
}

export function reviewDnc(s: FieldState, reviewer: string, reqId: string, approve: boolean): FieldState {
  const req = s.dncRequests.find(r => r.id === reqId);
  if (!req || req.state !== 'pending') return s;
  const at = new Date().toISOString();
  const done: DncRequest = { ...req, state: approve ? 'approved' : 'declined', reviewedBy: reviewer, reviewedAt: at };
  let next: FieldState = { ...s, dncRequests: s.dncRequests.map(r => r.id === reqId ? done : r) };
  const lead = next.leads.find(l => l.id === req.leadId);
  const name = lead?.name ?? req.phone;

  if (req.kind === 'add') {
    if (lead) {
      next = mapLead(next, lead.id, l => approve
        ? setPool({ ...l, dnc: { by: req.by, at, reason: req.reason } }, 'blocked', 'Do not contact')
        : setPool(l, 'backInPool'));
    }
    return addAudit(next, reviewer, approve ? 'dnc.approve' : 'dnc.decline', name,
      approve ? `Approved do not contact: ${req.reason}` : `Declined the stop request, back on the list: ${req.reason}`);
  }

  // Lift
  if (approve && lead) {
    next = mapLead(next, lead.id, l => { const x = setPool(l, 'backInPool'); delete x.dnc; return x; });
    next = addConsent(next, { leadId: lead.id, phone: lead.phone, kind: 'contact_allowed_again', text: req.reason || 'Contact allowed again', source: 'Review', by: reviewer });
  }
  return addAudit(next, reviewer, approve ? 'dnc.lift' : 'dnc.lift_decline', name,
    approve ? `Lifted do not contact: ${req.reason}` : `Kept do not contact: ${req.reason}`, approve);
}

// ---------------------------------------------------------------------------
// Pool buckets from dialer actions

export function claimLead(s: FieldState, leadId: string, rep: string): FieldState {
  const l = s.leads.find(x => x.id === leadId);
  if (!l || isHeld(s, l) || (l.pool === 'working' && l.assignedTo === rep)) return s;
  return mapLead(s, leadId, x => setPool(x, 'working', undefined, rep));
}

// The caller moved on without a final result.
export function releaseLead(s: FieldState, leadId: string, rep: string): FieldState {
  const l = s.leads.find(x => x.id === leadId);
  if (!l || l.pool !== 'working' || l.assignedTo !== rep) return s;
  return mapLead(s, leadId, x => setPool(x, 'backInPool'));
}

// After a result is logged on a call-list lead.
export function poolAfterResult(s: FieldState, leadId: string, outcome: CallOutcome): FieldState {
  const l = s.leads.find(x => x.id === leadId);
  if (!l) return s;
  if (outcome === 'do_not_contact' || l.dnc) return s; // requestDnc sets blocked
  let next: Lead;
  if (outcome === 'booked') next = setPool(l, 'visitBooked');
  else if (outcome === 'not_interested') next = setPool(l, 'exhausted', 'Not interested');
  else if (outcome === 'bad_number') next = setPool(l, 'exhausted', 'Bad number');
  else if (l.attempts >= maxAttempts(s)) next = setPool(l, 'exhausted', `Out of tries (${l.attempts})`);
  else next = setPool(l, 'backInPool');
  return mapLead(s, leadId, () => next);
}

export function isOutOfTries(s: FieldState, lead: Lead): boolean {
  return lead.attempts >= maxAttempts(s);
}

// ---------------------------------------------------------------------------
// Calls to web leads. Logged straight to the call log with the web lead's id,
// so the dial never lands on a call-list lead that happens to share a number.

export function startInboundCall(s: FieldState, input: { id: string; inboundId: string; phone: string; rep: string; provider: string }): FieldState {
  const call: CallLog = {
    id: input.id, leadId: input.inboundId, phone: toE164(input.phone), dialerId: input.rep,
    outcome: 'dialed', at: new Date().toISOString(), provider: input.provider,
  };
  return {
    ...s,
    calls: [...s.calls, call],
    inbound: s.inbound.map(x => x.id === input.inboundId ? { ...x, attempts: x.attempts + 1 } : x),
  };
}
