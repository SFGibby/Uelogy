// Server-side record of provider call states, fed by provider webhooks and
// read by the dialer screen while a call is live.
// TODO(dialpad): move to field_records (collection 'callevent') so it
// survives across server instances. In memory is fine for a stub.

import type { CallState } from './types';

export interface CallStatus { state: CallState; recordingUrl?: string; durationSec?: number; updatedAt: number }

const calls = new Map<string, CallStatus>();

export function setCallStatus(id: string, s: Omit<CallStatus, 'updatedAt'>) {
  if (calls.size > 2000) calls.delete(calls.keys().next().value as string);
  calls.set(id, { ...calls.get(id), ...s, updatedAt: Date.now() });
}

export function getCallStatus(id: string): CallStatus | undefined {
  return calls.get(id);
}
