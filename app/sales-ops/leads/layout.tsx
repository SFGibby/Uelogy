import type { ReactNode } from 'react';
import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import LeadsLayoutShell from './LeadsLayoutShell';

export const dynamic = 'force-dynamic';

export default async function LeadsLayout({ children }: { children: ReactNode }) {
  // Auth gate: same cookie check used by all sales-ops pages.

  return (
    <>
      <PrimaryNav />
      <LeadsLayoutShell>{children}</LeadsLayoutShell>
    </>
  );
}
