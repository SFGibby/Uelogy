import type { ReactNode } from 'react';
import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import FieldLayoutShell from './FieldLayoutShell';

export const dynamic = 'force-dynamic';

// Open to anyone with the link (Sam, 2026-12-11: no passwords on the site).
export default async function FieldLayout({ children }: { children: ReactNode }) {

  return (
    <>
      <PrimaryNav />
      <FieldLayoutShell>{children}</FieldLayoutShell>
    </>
  );
}
