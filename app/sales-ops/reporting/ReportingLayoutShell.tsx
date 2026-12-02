'use client';

import type { ReactNode } from 'react';
import BigBoardShell from '../../../components/sales-ops/reporting/BigBoardShell';

interface ReportingLayoutShellProps {
  children: ReactNode;
}

export default function ReportingLayoutShell({ children }: ReportingLayoutShellProps) {
  return (
    <BigBoardShell showWindowSelector={false}>
      {children}
    </BigBoardShell>
  );
}
