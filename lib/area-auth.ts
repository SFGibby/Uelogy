// Separate password gates for single areas that shouldn't share the site login
// (lib/site-auth.ts). Each area has its own password and cookie:
//
//   pullthrough -> cookie pt_session   (/pullthrough, standalone page)
//   plot        -> cookie plot_session (/plot and its data API, so path '/').
//                  Password only in the PLOT_PASSWORD env var (Vercel + .env.local),
//                  never in the repo: Plot holds real homeowner info.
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
    password: 'TDW',
    cookie: 'pt_session',
    path: '/pullthrough',
    maxAge: 60 * 60 * 24 * 30,
  },
  plot: {
    env: 'PLOT_PASSWORD',
    password: '',
    cookie: 'plot_session',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  },
} as const;
export type Area = keyof typeof AREAS;

// Case doesn't count, and a phone's curly quotes and apostrophes count as straight
// ones, but the punctuation itself does count (Sam wants the quote marks in Plot's).
const norm = (s: string) => s
  .replace(/[‘’ʼ]/g, "'")
  .replace(/[“”]/g, '"')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();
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
    secure: process.env.NODE_ENV === 'production', path: AREAS[a].path, maxAge: AREAS[a].maxAge,
  });
}
