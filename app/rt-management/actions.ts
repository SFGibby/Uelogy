'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  clearSiteSession,
  ipFromHeaders,
  recordUnlockFailure,
  setSiteSession,
  sitePasswordMatches,
  unlockAllowed,
} from '../../lib/site-auth';

// Uses the one site login (lib/site-auth.ts), same as The Grid and the Ledger.

export interface UnlockState {
  error: string | null;
}

export async function unlockRt(_prev: UnlockState, formData: FormData): Promise<UnlockState> {
  const ip = ipFromHeaders(await headers());
  if (!unlockAllowed(ip)) return { error: 'Too many tries. Wait a minute and try again.' };

  const pw = String(formData.get('password') ?? '');
  if (!sitePasswordMatches(pw)) {
    recordUnlockFailure(ip);
    return { error: 'That password is wrong.' };
  }

  await setSiteSession();
  redirect('/rt-management');
}

export async function lockRt(): Promise<void> {
  await clearSiteSession();
  redirect('/rt-management');
}
