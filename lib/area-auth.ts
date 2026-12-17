// Separate password gates for single areas that shouldn't share the site login
// (lib/site-auth.ts). Each area has its own env var and cookie:
//
//   pullthrough -> PULLTHROUGH_PASSWORD, cookie pt_session  (/sales-ops/reporting/pullthrough)
//
// Same rules as site-auth: the password lives only in Vercel (the repo is public),
// compare is case-insensitive, the cookie is an HMAC of the password so changing
// it signs everyone out, and a missing env var means nothing unlocks.
// Set or change it with:  ! zsh scripts/set-area-password.sh PULLTHROUGH_PASSWORD
// Server-only.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const AREAS = {
  pullthrough: { env: 'PULLTHROUGH_PASSWORD', cookie: 'pt_session', path: '/sales-ops/reporting/pullthrough' },
} as const;
export type Area = keyof typeof AREAS;

const norm = (s: string) => s.trim().toLowerCase();
const expected = (a: Area) => norm(process.env[AREAS[a].env] ?? '');
const token = (a: Area) => createHmac('sha256', expected(a)).update(`uelogy-area-${a}-v1`).digest('hex');

export function areaPasswordMatches(a: Area, input: string): boolean {
  if (!expected(a) || !norm(input)) return false;
  const x = createHash('sha256').update(norm(input)).digest();
  const y = createHash('sha256').update(expected(a)).digest();
  return timingSafeEqual(x, y);
}

export async function isAreaAuthed(a: Area): Promise<boolean> {
  if (!expected(a)) return false;
  const got = (await cookies()).get(AREAS[a].cookie)?.value ?? '';
  const want = token(a);
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

export async function setAreaSession(a: Area): Promise<void> {
  (await cookies()).set({
    name: AREAS[a].cookie, value: token(a), httpOnly: true, sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production', path: AREAS[a].path, maxAge: 60 * 60 * 24 * 30,
  });
}
