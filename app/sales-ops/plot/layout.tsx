import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import FieldLayoutShell from './FieldLayoutShell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Plot',
  description: 'Doors, calls, visits and deals for the whole field team in one place.',
};

// Open to anyone with the link (Sam, 2026-12-11: no passwords on the site).
export default async function FieldLayout({ children }: { children: ReactNode }) {

  return (
    <>
      <PrimaryNav />
      <FieldLayoutShell>{children}</FieldLayoutShell>
    </>
  );
}
