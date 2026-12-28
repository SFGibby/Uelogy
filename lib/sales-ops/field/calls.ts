// Plot call log. One place that writes and reads calls, used by both the pin
// popup on the canvass map and the Dialer, so a call logged in either shows in
// the other.
//
// A call is logged the moment the rep taps Call ('dialed'), which bumps the
// lead's attempts. Picking a result later updates that same row. Calls match a
// lead by leadId or by number, and a home by homeId, by its leads, or by any
// number seen there.

import { requestDnc } from './phones';
import { toE164 } from './dialer/types';
import { homeAddress } from './directions';
import type { CallLog, CallOutcome, FieldState, Home, Knock, Lead } from './types';

export const normPhone = (p: string | undefined | null) => (p ? toE164(p) : '');

const knocksAt = (state: FieldState, home: Home) => state.knocks.filter(k => k.homeId === home.id && !k.undoneAt);

// The lead a call belongs to: its leadId, or a lead with the number dialed.
export function leadForCall(state: FieldState, call: Pick<CallLog, 'leadId' | 'phone'>): Lead | undefined {
  if (call.leadId) {
    const l = state.leads.find(x => x.id === call.leadId);
    if (l) return l;
  }
  const n = normPhone(call.phone);
  return n ? state.leads.find(l => normPhone(l.phone) === n) : undefined;
}

// Every call to a lead, from the Dialer or from a map pin.
export function callsForLead(state: FieldState, lead: Lead): CallLog[] {
  const n = normPhone(lead.phone);
  return state.calls.filter(c => c.leadId === lead.id || (!!n && !!c.phone && normPhone(c.phone) === n));
}

// Leads on the call list that belong to this home (same address, or a number seen here).
export function leadsForHome(state: FieldState, home: Home, knocks: Knock[] = knocksAt(state, home)): Lead[] {
  const phones = new Set([home.phone, ...knocks.map(k => k.contactPhone)].map(normPhone).filter(Boolean));
  const addr = homeAddress(home).toLowerCase();
  return state.leads.filter(l => (l.address.toLowerCase() === addr && (!l.city || !home.city || l.city === home.city)) || phones.has(normPhone(l.phone)));
}

// Numbers for a home, best first: the home's own, then the newest door
// capture, then call-list leads, then visits booked at the address.
export function phonesForHome(state: FieldState, home: Home, knocks: Knock[] = knocksAt(state, home)): string[] {
  const addr = homeAddress(home).toLowerCase();
  const all = [
    home.phone,
    ...[...knocks].reverse().map(k => k.contactPhone),
    ...leadsForHome(state, home, knocks).map(l => l.phone),
    ...state.appointments.filter(a => a.address.toLowerCase() === addr).map(a => a.phone),
  ].filter((p): p is string => !!p && p.trim().length > 0);
  const seen = new Set<string>();
  return all.filter(p => { const n = normPhone(p); if (seen.has(n)) return false; seen.add(n); return true; });
}

// Every call to a home: placed from its pin, to one of its leads, or to any number seen there.
export function callsForHome(state: FieldState, home: Home, knocks: Knock[] = knocksAt(state, home)): CallLog[] {
  const leadIds = new Set(leadsForHome(state, home, knocks).map(l => l.id));
  const phones = new Set(phonesForHome(state, home, knocks).map(normPhone));
  return state.calls.filter(c => c.homeId === home.id || (!!c.leadId && leadIds.has(c.leadId)) || (!!c.phone && phones.has(normPhone(c.phone))));
}

export interface StartCall {
  id: string;
  phone: string;
  rep: string;
  provider: string;
  leadId?: string; // found by number when not given
  homeId?: string;
  at?: string;
}

// Log the tap on Call. Returns the new state and the 'dialed' row.
export function startCall(state: FieldState, input: StartCall): { state: FieldState; call: CallLog } {
  const phone = toE164(input.phone);
  const lead = leadForCall(state, { leadId: input.leadId ?? '', phone });
  const call: CallLog = {
    id: input.id,
    leadId: lead?.id ?? '',
    phone,
    dialerId: input.rep,
    outcome: 'dialed',
    at: input.at ?? new Date().toISOString(),
    provider: input.provider,
  };
  if (input.homeId) call.homeId = input.homeId;
  return {
    call,
    state: {
      ...state,
      calls: [...state.calls, call],
      leads: lead ? state.leads.map(l => l.id === lead.id ? { ...l, attempts: l.attempts + 1 } : l) : state.leads,
    },
  };
}

export interface FinishCall {
  notes?: string;
  durationSec?: number;
  callbackAt?: string;
  providerCallId?: string;
  recordingUrl?: string;
  dncReason?: string;
}

// Put a result on a logged call. do_not_contact files a stop-contact request
// for review (lib/sales-ops/field/phones.ts); the lead is held off the list now.
export function finishCall(state: FieldState, callId: string, rep: string, outcome: CallOutcome, extra: FinishCall = {}): FieldState {
  const prev = state.calls.find(c => c.id === callId);
  if (!prev) return state;
  const { dncReason, ...rest } = extra;
  const call: CallLog = { ...prev, outcome };
  for (const [k, v] of Object.entries(rest)) {
    if (v !== undefined && v !== '') (call as unknown as Record<string, unknown>)[k] = v;
  }
  const lead = outcome === 'do_not_contact' ? leadForCall(state, call) : undefined;
  const next = { ...state, calls: state.calls.map(c => c.id === callId ? call : c) };
  return lead ? requestDnc(next, rep, lead, dncReason || call.notes || '', call.homeId ? 'Map' : 'Phone') : next;
}
