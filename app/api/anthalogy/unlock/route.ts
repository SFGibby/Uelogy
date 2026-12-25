import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';

// Samuel's secret password for undoing her locks. It lives only in ANTHALOGY_UNLOCK.
export async function POST(req: NextRequest) {
  const want = process.env.ANTHALOGY_UNLOCK ?? '';
  const body = await req.json().catch(() => ({}));
  const got = typeof body?.password === 'string' ? body.password.trim().toLowerCase() : '';
  const a = Buffer.from(got), b = Buffer.from(want.trim().toLowerCase());
  const ok = !!want && a.length === b.length && timingSafeEqual(a, b);
  await new Promise(r => setTimeout(r, 400));
  return NextResponse.json({ ok });
}
