'use client';

// BigBoardShell
// Inner chrome for the Reporting area. Wraps both Bookings and Lead Tracker.
// Provides: Big Board paper background. The Ops tabs (Recruiting, Leads, Bookings,
// Scorecard) live in PrimaryNav now, under the Ops side of the Sales / Ops switch.
// Each tab renders its own WindowBar (components/sales-ops/reporting/WindowBar).
// PrimaryNav stays above this in the layout as the master site nav.

import type { ReactNode } from 'react';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';

interface BigBoardShellProps {
  children: ReactNode;
}

export default function BigBoardShell({ children }: BigBoardShellProps) {
  return (
    <div
      style={{
        background: BIGBOARD.paper,
        color: BIGBOARD.ink,
        fontFamily: BIGBOARD.fontSans,
        minHeight: 'calc(100vh - 57px)',
      }}
    >
      {/* Content */}
      <div
        style={{
          maxWidth: BIGBOARD.contentMaxW,
          margin: '0 auto',
          padding: '28px 32px 64px',
        }}
      >
        {children}
      </div>
    </div>
  );
}
