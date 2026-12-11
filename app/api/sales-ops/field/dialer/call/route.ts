// POST /api/sales-ops/field/dialer/call { provider, phone, repUserId } -> { callId }
// GET  /api/sales-ops/field/dialer/call?id=<callId>                   -> { state, recordingUrl?, durationSec? }
// Server side of API-based dialer providers. Only Dialpad is wired, and only
// as a stub: nothing is sent to Dialpad until the TODO below is done and
// DIALPAD_API_KEY is set.

import { NextRequest, NextResponse } from 'next/server';
import { clientKey, hit } from '../../../../../../lib/sales-ops/rate-limit';
import { getCallStatus } from '../../../../../../lib/sales-ops/field/dialer/call-registry';
import { toE164 } from '../../../../../../lib/sales-ops/field/dialer/types';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const rl = hit(`dialer-call:${clientKey(req)}`, 30, 60_000);
  if (!rl.ok) return NextResponse.json({ error: 'Too many calls, wait a moment' }, { status: 429 });
  const b = await req.json().catch(() => null) as { provider?: string; phone?: string; repUserId?: string } | null;
  if (!b || b.provider !== 'dialpad') return NextResponse.json({ error: 'Unknown provider' }, { status: 400 });
  const phone = toE164(String(b.phone ?? ''));
  if (!/^\+?\d{10,15}$/.test(phone)) return NextResponse.json({ error: 'Bad phone number' }, { status: 400 });
  if (!b.repUserId || !/^[A-Za-z0-9_-]{1,40}$/.test(b.repUserId)) return NextResponse.json({ error: 'Missing rep Dialpad user id' }, { status: 400 });

  if (!process.env.DIALPAD_API_KEY) {
    return NextResponse.json({ error: 'Dialpad is not set up yet (DIALPAD_API_KEY missing).' }, { status: 501 });
  }
  // TODO(dialpad): place the call.
  // const r = await fetch('https://dialpad.com/api/v2/call', {
  //   method: 'POST',
  //   headers: { Authorization: `Bearer ${process.env.DIALPAD_API_KEY}`, 'Content-Type': 'application/json' },
  //   body: JSON.stringify({ phone_number: phone, user_id: b.repUserId }),
  // });
  // const j = await r.json(); // includes the call id Dialpad will use in webhooks
  // setCallStatus(String(j.call_id), { state: 'dialing' });
  // return NextResponse.json({ callId: String(j.call_id) });
  return NextResponse.json({ error: 'Dialpad calling is not switched on in code yet.' }, { status: 501 });
}

export async function GET(req: NextRequest) {
  const rl = hit(`dialer-status:${clientKey(req)}`, 120, 60_000);
  if (!rl.ok) return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  const id = req.nextUrl.searchParams.get('id') ?? '';
  const s = getCallStatus(id);
  if (!s) return NextResponse.json({ error: 'Unknown call' }, { status: 404 });
  return NextResponse.json(s);
}
