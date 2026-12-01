import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import LeadsLayoutShell from './LeadsLayoutShell';

export const dynamic = 'force-dynamic';

export default async function LeadsLayout({ children }: { children: ReactNode }) {
  // Auth gate: same cookie check used by all sales-ops pages.
  const store = await cookies();
  if (store.get('sales_ops_auth')?.value !== '1') redirect('/sales-ops');

  return (
    <>
      <PrimaryNav />
      <LeadsLayoutShell>{children}</LeadsLayoutShell>
    </>
  );
}
