'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { areaPasswordMatches, setAreaSession } from '../../../../lib/area-auth';
import { ipFromHeaders, recordUnlockFailure, unlockAllowed } from '../../../../lib/site-auth';

export interface UnlockState { error: string | null }

export async function unlockPullthrough(_prev: UnlockState, formData: FormData): Promise<UnlockState> {
  const ip = ipFromHeaders(await headers());
  if (!unlockAllowed(ip)) return { error: 'Too many tries. Wait a minute and try again.' };
  if (!areaPasswordMatches('pullthrough', String(formData.get('password') ?? ''))) {
    recordUnlockFailure(ip);
    return { error: 'That password is wrong.' };
  }
  await setAreaSession('pullthrough');
  redirect('/sales-ops/reporting/pullthrough');
}
