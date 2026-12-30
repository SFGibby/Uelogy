import { NextRequest } from 'next/server';
import { ipFromHeaders, recordUnlockFailure, unlockAllowed } from '../../../../lib/site-auth';
import { areaPasswordMatches, setAreaSession } from '../../../../lib/area-auth';

// Plot's own password (lib/area-auth.ts, area 'plot'). Shares the site's per-IP throttle.
export async function POST(request: NextRequest) {
  const ip = ipFromHeaders(request.headers);
  if (!unlockAllowed(ip)) return Response.json({ ok: false, error: 'too many attempts' }, { status: 429 });
  let body: { password?: string };
  try { body = await request.json(); } catch { return Response.json({ ok: false, error: 'bad json' }, { status: 400 }); }
  if (!areaPasswordMatches('plot', typeof body.password === 'string' ? body.password : '')) {
    recordUnlockFailure(ip);
    return Response.json({ ok: false, error: 'wrong password' }, { status: 401 });
  }
  await setAreaSession('plot');
  return Response.json({ ok: true });
}
