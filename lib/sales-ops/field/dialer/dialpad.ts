// Dialpad provider (stub). Wired to the interface, inactive until set up.
//
// How it is meant to work (Dialpad API v2):
// 1. Rep taps Call. The browser asks our server to place the call:
//    POST /api/sales-ops/field/dialer/call { provider: 'dialpad', phone, repUserId }
//    The server calls Dialpad: POST https://dialpad.com/api/v2/call
//    with { phone_number, user_id } and the DIALPAD_API_KEY bearer token.
//    Dialpad rings the rep's own Dialpad app first, then the homeowner.
// 2. Dialpad posts call events (ringing, connected, hangup, recording) to our
//    webhook: /api/sales-ops/field/dialer/webhook, signed with
//    DIALPAD_WEBHOOK_SECRET. The webhook records the latest state per call id.
// 3. This provider polls /api/sales-ops/field/dialer/call?id=<callId> and
//    turns those states into CallEvents for the dialer screen.
// Optional later: Dialpad's embeddable CTI iframe could replace step 1 for
// reps who want the softphone inside Plot.
//
// Env vars:
//   DIALPAD_API_KEY              server only, API key from Dialpad admin
//   DIALPAD_WEBHOOK_SECRET       server only, shared secret for webhook JWTs
//   NEXT_PUBLIC_DIALPAD_ENABLED  set to 1 to show Dialpad as ready in the picker
// Each rep's Dialpad user id goes on the Team tab.
//
// TODO(dialpad): server call in app/api/sales-ops/field/dialer/call/route.ts,
// webhook verification in .../webhook/route.ts, and persistence of call
// state (today it is held in memory per server instance).

import type { CallEvent, CallState, DialerProvider } from './types';

const ENABLED = process.env.NEXT_PUBLIC_DIALPAD_ENABLED === '1';
const API = '/api/sales-ops/field/dialer/call';

export const dialpadProvider: DialerProvider = {
  id: 'dialpad',
  label: 'Dialpad',
  description: 'Places calls from the rep\'s Dialpad line and tracks them by webhook.',
  kind: 'api',
  available: () => ENABLED,
  setupHint: 'Needs DIALPAD_API_KEY, DIALPAD_WEBHOOK_SECRET and NEXT_PUBLIC_DIALPAD_ENABLED=1 in Vercel, plus each rep\'s Dialpad user id on the Team tab.',
  async startCall(target, rep, onEvent) {
    const fail = (error: string) => onEvent({ state: 'failed', at: Date.now(), error });
    if (!rep.providerUserId) {
      fail(`${rep.name} has no Dialpad user id yet. Add it on the Team tab.`);
      return { hangUp: () => {} };
    }
    onEvent({ state: 'dialing', at: Date.now() });
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'dialpad', phone: target.phone, repUserId: rep.providerUserId }),
    }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) as { callId?: string; error?: string } : {};
    if (!res?.ok || !j.callId) {
      fail(j.error ?? 'Dialpad did not accept the call.');
      return { hangUp: () => {} };
    }
    const callId = j.callId;
    let last: CallState = 'dialing';
    const timer = setInterval(async () => {
      const r = await fetch(`${API}?id=${encodeURIComponent(callId)}`).catch(() => null);
      const s = r?.ok ? await r.json().catch(() => null) as Partial<CallEvent> | null : null;
      if (!s?.state || s.state === last) return;
      last = s.state;
      onEvent({ state: s.state, at: Date.now(), providerCallId: callId, recordingUrl: s.recordingUrl, durationSec: s.durationSec });
      if (s.state === 'ended' || s.state === 'failed') clearInterval(timer);
    }, 1500);
    return {
      hangUp: () => {
        // TODO(dialpad): POST to our server to hang up via Dialpad's API.
        clearInterval(timer);
        onEvent({ state: 'ended', at: Date.now(), providerCallId: callId });
      },
    };
  },
};
