import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import ReportingLayoutShell from './ReportingLayoutShell';

export const dynamic = 'force-dynamic';

export default async function ReportingLayout({ children }: { children: ReactNode }) {
  const store = await cookies();
  if (store.get('sales_ops_auth')?.value !== '1') redirect('/sales-ops');

  return (
    <>
      <PrimaryNav />
      <ReportingLayoutShell>{children}</ReportingLayoutShell>
    </>
  );
}
