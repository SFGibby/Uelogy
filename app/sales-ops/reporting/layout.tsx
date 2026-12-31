import type { ReactNode } from 'react';
import ReportingLayoutShell from './ReportingLayoutShell';

export const dynamic = 'force-dynamic';

// Sales Ops is open: no login, anyone with the link can view and edit.
// See lib/sales-ops/config.ts.
export default function ReportingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ReportingLayoutShell>{children}</ReportingLayoutShell>
    </>
  );
}
