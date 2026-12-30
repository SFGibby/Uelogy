// Sales Ops reporting login (Sam 2026-12-30): its own password, separate from the
// site login that opens The Grid, the Ledger and RT Management. It unlocks private
// details on the Sales Ops reporting pages (addresses in the Lead page click-through).
//
//   - Password: SALES_OPS_PASSWORD (Vercel env, and .env.local for dev). No fallback:
//     if it is missing, nothing unlocks. Compared case-insensitively.
//   - Cookie holds an HMAC derived from the password, so changing it signs everyone out.
// Server-only.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const SALES_OPS_COOKIE = 'salesops_session';
const MAX_AGE = 60 * 60 * 24 * 365; // 1 year

const expected = () => (process.env.SALES_OPS_PASSWORD ?? '').trim().toLowerCase();
const token = () => createHmac('sha256', expected()).update('uelogy-salesops-session-v1').digest('hex');

function safeEqual(a: string, b: string): boolean {
  const ab = createHash('sha256').update(a).digest();
  const bb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ab, bb) && a === b;
}

export function salesOpsPasswordMatches(input: string): boolean {
  const got = (input ?? '').trim().toLowerCase();
  return !!expected() && !!got && safeEqual(got, expected());
}

export async function isSalesOpsAuthed(): Promise<boolean> {
  const got = (await cookies()).get(SALES_OPS_COOKIE)?.value;
  return !!expected() && !!got && safeEqual(got, token());
}

export async function setSalesOpsSession(): Promise<void> {
  (await cookies()).set({
    name: SALES_OPS_COOKIE, value: token(), httpOnly: true, sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE,
  });
}

export async function clearSalesOpsSession(): Promise<void> {
  (await cookies()).set({ name: SALES_OPS_COOKIE, value: '', path: '/', maxAge: 0 });
}
