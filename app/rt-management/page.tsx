// /rt-management
// Agreements desk for RT Management side work. Locked to Sam with RT_PASSWORD
// (see lib/rt/session.ts). Sending goes through the self-hosted SignuDoc
// instance at SIGNUDOC_URL once it's deployed.

import type { Metadata } from 'next';
import RtUnlock from '../../components/rt/RtUnlock';
import RtDesk from '../../components/rt/RtDesk';
import { isRtAuthed, rtPasswordConfigured } from '../../lib/rt/session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'RT Management',
  robots: { index: false, follow: false },
};

export default async function RtManagementPage() {
  if (!(await isRtAuthed())) return <RtUnlock configured={rtPasswordConfigured()} />;
  const url = process.env.SIGNUDOC_URL;
  const signudocUrl = url && /^https:\/\//.test(url) ? url : null;
  return <RtDesk signudocUrl={signudocUrl} />;
}
