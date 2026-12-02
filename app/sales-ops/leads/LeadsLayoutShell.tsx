'use client';

import type { ReactNode } from 'react';
import BigBoardShell from '../../../components/sales-ops/reporting/BigBoardShell';

interface LeadsLayoutShellProps {
  children: ReactNode;
}

export default function LeadsLayoutShell({ children }: LeadsLayoutShellProps) {
  return (
    <BigBoardShell showWindowSelector>
      {children}
    </BigBoardShell>
  );
}
