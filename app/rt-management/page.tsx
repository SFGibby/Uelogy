// /rt-management
// Agreements desk for RT Management side work. Locked behind the one site login
// (see lib/site-auth.ts). Sending goes through the self-hosted SignuDoc
// instance at SIGNUDOC_URL once it's deployed.

import type { Metadata } from 'next';
import RtUnlock from '../../components/rt/RtUnlock';
import RtDesk from '../../components/rt/RtDesk';
import { isSiteAuthed } from '../../lib/site-auth';
import { loadPipeline } from '../../lib/rt/pipeline';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'RT Management',
  robots: { index: false, follow: false },
};

export default async function RtManagementPage() {
  if (!(await isSiteAuthed())) return <RtUnlock />;
  const url = process.env.SIGNUDOC_URL;
  const signudocUrl = url && /^https:\/\//.test(url) ? url : null;
  const pipeline = await loadPipeline();
  return <RtDesk signudocUrl={signudocUrl} pipeline={pipeline} />;
}
