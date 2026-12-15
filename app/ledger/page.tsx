import { isSiteAuthed } from '../../lib/site-auth';
import { redirect } from 'next/navigation';
import TheLedger from '../../components/ledger/TheLedger';
import LedgerLocked from '../../components/ledger/LedgerLocked';

export const dynamic = 'force-dynamic';

export default async function LedgerPage() {
  const ok = await isSiteAuthed();
  if (!ok) return <LedgerLocked />;
  return <TheLedger />;
}
