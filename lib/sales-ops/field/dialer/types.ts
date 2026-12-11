// Plot dialer: the contract every phone provider implements.
//
// The dialer screen only knows this interface. It asks the active provider to
// place a call, listens for state events, and can hang up. Everything after
// the call (result, notes, callback, do-not-contact, the call log row) is
// handled by Plot the same way for every provider.
//
// To add a provider: write one file next to this one that exports a
// DialerProvider, then add it to the list in ./index.ts.

export type CallState = 'idle' | 'dialing' | 'ringing' | 'connected' | 'ended' | 'failed';

export interface CallTarget {
  leadId: string;
  name: string;
  phone: string; // as entered; providers normalize it (see toE164)
}

export interface CallRep {
  id: string;
  name: string;
  // The rep's user id inside the provider (e.g. their Dialpad user id).
  // Set on the Team tab. Providers that place calls from a rep's own line need it.
  providerUserId?: string;
}

export interface CallEvent {
  state: CallState;
  at: number; // ms epoch
  providerCallId?: string;
  recordingUrl?: string; // when the provider has one (usually after 'ended')
  durationSec?: number; // talk time, when known
  error?: string; // with 'failed'
}

export interface CallHandle {
  hangUp(): void;
}

export interface DialerProvider {
  id: string;
  label: string;
  description: string;
  // 'manual': the rep places the call on their own phone (tel: link) and Plot
  // only records the result. 'api': the provider places the call and reports state.
  kind: 'manual' | 'api';
  // false when env/config is missing. Plot then falls back to Manual.
  available(): boolean;
  setupHint?: string; // shown when not available
  startCall(target: CallTarget, rep: CallRep, onEvent: (e: CallEvent) => void): Promise<CallHandle>;
}

// US-centric phone cleanup: "(480) 555-0142" -> "+14805550142".
export function toE164(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return phone.trim().startsWith('+') ? `+${digits}` : digits;
}

export function telHref(phone: string): string {
  return `tel:${toE164(phone)}`;
}

export function smsHref(phone: string, body: string): string {
  // iOS and Android both accept ?body= on sms: links.
  return `sms:${toE164(phone)}?body=${encodeURIComponent(body)}`;
}
