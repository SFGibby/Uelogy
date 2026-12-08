// RT Management lock. Separate from the arcade/sales-ops gates on purpose:
//   - No fallback password. If RT_PASSWORD isn't set in the environment the
//     page stays locked for everyone.
//   - The cookie holds an HMAC derived from RT_PASSWORD, not '1', so it can't
//     be forged by hand. Changing RT_PASSWORD signs everyone out.
// Server-only.

import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const RT_COOKIE = 'rt_session';
export const RT_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export function rtPasswordConfigured(): boolean {
  return !!process.env.RT_PASSWORD;
}

export function rtSessionToken(): string | null {
  const pw = process.env.RT_PASSWORD;
  if (!pw) return null;
  return createHmac('sha256', pw).update('rt-management-session-v1').digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export async function isRtAuthed(): Promise<boolean> {
  const expected = rtSessionToken();
  if (!expected) return false;
  const store = await cookies();
  const got = store.get(RT_COOKIE)?.value;
  return !!got && safeEqual(got, expected);
}
