import type { ReactNode } from 'react';
import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import ReportingLayoutShell from './ReportingLayoutShell';

export const dynamic = 'force-dynamic';

// Reporting is intentionally public: anyone with the link can view the Big Board.
// Edit controls (Add Blitz, inline forecast editing, etc.) still require the
// salesops role via useRole(), so read-only is the default without a login.
export default function ReportingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PrimaryNav />
      <ReportingLayoutShell>{children}</ReportingLayoutShell>
    </>
  );
}
