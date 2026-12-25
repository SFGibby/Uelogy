'use server';
// The Christmas-morning lock: until OPENS_AT, only Samuel's password gets in.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createHash, timingSafeEqual } from 'node:crypto';

const GATE_COOKIE = 'anthalogy_gate';
// Christmas morning, 8:00 AM Utah time.
const OPENS_AT = Date.parse(process.env.ANTHALOGY_OPENS_AT ?? '2026-12-25T08:00:00-07:00');

export async function opensAt() { return OPENS_AT; }
export async function stillShut() { return Date.now() < OPENS_AT; }

function token() {
  return createHash('sha256').update(`anthalogy:${(process.env.ANTHALOGY_UNLOCK ?? '').trim().toLowerCase()}`).digest('hex');
}

export async function gateToken() { return token(); }

export async function enterShop(form: FormData) {
  const want = (process.env.ANTHALOGY_UNLOCK ?? '').trim().toLowerCase();
  const got = String(form.get('password') ?? '').trim().toLowerCase();
  const a = Buffer.from(got), b = Buffer.from(want);
  await new Promise(r => setTimeout(r, 400));
  if (!want || a.length !== b.length || !timingSafeEqual(a, b)) redirect('/anthalogy?nope=1');
  (await cookies()).set(GATE_COOKIE, token(), { httpOnly: true, secure: true, sameSite: 'lax', path: '/anthalogy', maxAge: 60 * 60 * 24 * 14 });
  redirect('/anthalogy');
}
