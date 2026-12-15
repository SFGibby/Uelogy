import { NextRequest } from 'next/server';
import {
  ipFromHeaders,
  recordUnlockFailure,
  setSiteSession,
  sitePasswordMatches,
  unlockAllowed,
} from '../../../../lib/site-auth';

// One password for every locked area (see lib/site-auth.ts). The old `gate`
// field from the home page modals is accepted and ignored.
export async function POST(request: NextRequest) {
  const ip = ipFromHeaders(request.headers);

  if (!unlockAllowed(ip)) {
    return Response.json({ ok: false, error: 'too many attempts' }, { status: 429 });
  }

  let body: { password?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: 'bad json' }, { status: 400 });
  }

  const password = typeof body.password === 'string' ? body.password : '';
  if (!sitePasswordMatches(password)) {
    recordUnlockFailure(ip);
    return Response.json({ ok: false, error: 'wrong password' }, { status: 401 });
  }

  await setSiteSession();
  return Response.json({ ok: true });
}
