// POST /api/sales-ops/field/dialer/webhook
// Receives call events from the phone provider (Dialpad shaped) and records
// the latest state per call for the dialer screen.
// Stub: rejects everything until DIALPAD_WEBHOOK_SECRET is set.
//
// TODO(dialpad): Dialpad signs webhook bodies as a JWT (HS256) with the
// secret given when the webhook was created. Verify it before trusting the
// payload. Event fields to map (call event subscription):
//   call_id                       -> callId
//   state: calling | ringing      -> 'dialing' / 'ringing'
//   state: connected              -> 'connected'
//   state: hangup                 -> 'ended' (duration from date_connected/date_ended)
//   state: recording              -> recordingUrl (recording_details / recording_url)

import { NextRequest, NextResponse } from 'next/server';
import { clientKey, hit } from '../../../../../../lib/sales-ops/rate-limit';
import { setCallStatus } from '../../../../../../lib/sales-ops/field/dialer/call-registry';
import type { CallState } from '../../../../../../lib/sales-ops/field/dialer/types';

export const dynamic = 'force-dynamic';

const STATE_MAP: Record<string, CallState> = {
  calling: 'dialing', ringing: 'ringing', connected: 'connected', hangup: 'ended', missed: 'ended', voicemail: 'ended',
};

export async function POST(req: NextRequest) {
  const rl = hit(`dialer-hook:${clientKey(req)}`, 600, 60_000);
  if (!rl.ok) return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  if (!process.env.DIALPAD_WEBHOOK_SECRET) return NextResponse.json({ error: 'Webhook not set up' }, { status: 501 });

  const raw = await req.text();
  if (raw.length > 50_000) return NextResponse.json({ error: 'Too large' }, { status: 413 });
  // TODO(dialpad): verify the JWT signature with DIALPAD_WEBHOOK_SECRET and decode it.
  // Until that is written, refuse to trust anything.
  void raw;
  void STATE_MAP;
  void setCallStatus;
  return NextResponse.json({ error: 'Webhook verification not written yet' }, { status: 501 });
}
