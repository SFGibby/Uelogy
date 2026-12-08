'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { RT_COOKIE, RT_COOKIE_MAX_AGE, rtSessionToken, safeEqual } from '../../lib/rt/session';

// Simple per-IP throttle: 5 wrong tries a minute. Per serverless instance, so
// it's a speed bump, not a wall; the password itself is the real lock.
const failures = new Map<string, number[]>();

export interface UnlockState {
  error: string | null;
}

export async function unlockRt(_prev: UnlockState, formData: FormData): Promise<UnlockState> {
  const expected = rtSessionToken();
  if (!expected || !process.env.RT_PASSWORD) {
    return { error: 'This page has no password set yet. Add RT_PASSWORD in Vercel, then try again.' };
  }

  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
  const now = Date.now();
  const recent = (failures.get(ip) ?? []).filter(t => now - t < 60_000);
  if (recent.length >= 5) return { error: 'Too many tries. Wait a minute and try again.' };

  const pw = String(formData.get('password') ?? '');
  if (!safeEqual(pw, process.env.RT_PASSWORD)) {
    recent.push(now);
    failures.set(ip, recent);
    return { error: 'That password is wrong.' };
  }

  const store = await cookies();
  store.set({
    name: RT_COOKIE,
    value: expected,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/rt-management',
    maxAge: RT_COOKIE_MAX_AGE,
  });
  redirect('/rt-management');
}

export async function lockRt(): Promise<void> {
  const store = await cookies();
  store.set({ name: RT_COOKIE, value: '', path: '/rt-management', maxAge: 0 });
  redirect('/rt-management');
}
