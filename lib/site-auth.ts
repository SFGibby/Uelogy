// One login for every locked area of the site: The Grid (/grid, /api/tasks),
// the Ledger (/ledger) and RT Management (/rt-management). Unlocking once
// opens all of them.
//
//   - The password comes from SITE_PASSWORD (set in Vercel; change it with
//     scripts/change-site-password.sh). No fallback: if it is missing,
//     nothing unlocks. For local dev put SITE_PASSWORD in .env.local.
//   - Passwords are compared case-insensitively.
//   - The cookie holds an HMAC derived from the password, not '1', so it can't
//     be forged by hand. Changing SITE_PASSWORD signs everyone out.
// Server-only.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const SITE_COOKIE = 'site_session';
export const SITE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

function normalize(pw: string): string {
  return pw.trim().toLowerCase();
}

function expectedPassword(): string {
  return normalize(process.env.SITE_PASSWORD ?? '');
}

export function siteSessionToken(): string {
  return createHmac('sha256', expectedPassword()).update('uelogy-site-session-v1').digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

// Hash both sides first so the constant-time compare always sees equal lengths.
export function sitePasswordMatches(input: string): boolean {
  if (!expectedPassword() || !normalize(input)) return false;
  const a = createHash('sha256').update(normalize(input)).digest();
  const b = createHash('sha256').update(expectedPassword()).digest();
  return timingSafeEqual(a, b);
}

export async function isSiteAuthed(): Promise<boolean> {
  const store = await cookies();
  const got = store.get(SITE_COOKIE)?.value;
  return !!expectedPassword() && !!got && safeEqual(got, siteSessionToken());
}

export async function setSiteSession(): Promise<void> {
  const store = await cookies();
  store.set({
    name: SITE_COOKIE,
    value: siteSessionToken(),
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SITE_COOKIE_MAX_AGE,
  });
}

export async function clearSiteSession(): Promise<void> {
  const store = await cookies();
  store.set({ name: SITE_COOKIE, value: '', path: '/', maxAge: 0 });
}

// Per-IP failure throttle: 5 wrong tries a minute. In-memory, per serverless
// instance, so it's a speed bump, not a wall.
const failures = new Map<string, number[]>();
const MAX_FAILURES = 5;
const WINDOW_MS = 60 * 1000;

function recent(ip: string): number[] {
  const now = Date.now();
  return (failures.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
}

export function unlockAllowed(ip: string): boolean {
  return recent(ip).length < MAX_FAILURES;
}

export function recordUnlockFailure(ip: string): void {
  const hits = recent(ip);
  hits.push(Date.now());
  failures.set(ip, hits);
}

export function ipFromHeaders(h: Headers): string {
  return h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
}
