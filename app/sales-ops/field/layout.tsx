import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import FieldLayoutShell from './FieldLayoutShell';

export const dynamic = 'force-dynamic';

// Field Desk carries rep-level activity, so it sits behind the same
// sales_ops_auth gate as Scorecard and Map.
export default async function FieldLayout({ children }: { children: ReactNode }) {
  const store = await cookies();
  if (store.get('sales_ops_auth')?.value !== '1') redirect('/sales-ops/unlock');

  return (
    <>
      <PrimaryNav />
      <FieldLayoutShell>{children}</FieldLayoutShell>
    </>
  );
}
