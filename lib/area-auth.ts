// Separate password gates for single areas that shouldn't share the site login
// (lib/site-auth.ts). Each area has its own password and cookie:
//
//   pullthrough -> cookie pt_session  (/sales-ops/reporting/pullthrough)
//
// The pullthrough password is set right here on purpose (Sam's call: it's a light
// gate, fine to be visible in the public repo). An env var with the same name, if
// ever set in Vercel, overrides it. Compare is case-insensitive, and the cookie is
// an HMAC of the password so changing it signs everyone out.
// Server-only.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const AREAS = {
  pullthrough: {
    env: 'PULLTHROUGH_PASSWORD',
    password: 'SantaHasABrandNewSleigh',
    cookie: 'pt_session',
    path: '/sales-ops/reporting/pullthrough',
  },
} as const;
export type Area = keyof typeof AREAS;

const norm = (s: string) => s.trim().toLowerCase();
const expected = (a: Area) => norm(process.env[AREAS[a].env] || AREAS[a].password);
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
