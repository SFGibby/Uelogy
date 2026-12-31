'use client';

// BigBoardShell
// Inner chrome for the Reporting area. Wraps both Bookings and Lead Tracker.
// Provides: Big Board paper background, top header strip (title + sub-tabs).
// Each tab renders its own WindowBar (components/sales-ops/reporting/WindowBar).
// PrimaryNav stays above this in the layout as the master site nav.

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { BBLinkTabStrip } from './primitives';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';

interface BigBoardShellProps {
  children: ReactNode;
}

export default function BigBoardShell({ children }: BigBoardShellProps) {
  const pathname = usePathname() ?? '';

  const isLeads = pathname.startsWith('/sales-ops/reporting/leads');
  const isEpc = pathname.startsWith('/sales-ops/reporting/epc-installs');
  const isRecruiting = pathname.startsWith('/sales-ops/reporting/recruiting');
  const isScorecard = pathname.startsWith('/sales-ops/reporting/scorecard');
  const activeTab = isEpc ? 'epc' : isLeads ? 'leads' : isRecruiting ? 'recruiting' : isScorecard ? 'scorecard' : 'bookings';

  const tabs = [
    // Funnel order: recruiting -> leads -> bookings (Sam 2026-12-29).
    { id: 'recruiting', label: 'Recruiting', href: '/sales-ops/reporting/recruiting', flag: 'Not ready to use yet' },
    { id: 'leads',    label: 'Leads',       href: '/sales-ops/reporting/leads' },
    { id: 'bookings', label: 'Bookings',    href: '/sales-ops/reporting/bookings' },
    // Pullthrough is off the tabs (Sam 2026-12-30); it lives on at /pullthrough by link.
    { id: 'scorecard', label: 'Scorecard',  href: '/sales-ops/reporting/scorecard' }, // internal-facing
    { id: 'epc',      label: '3rd Party',   href: '/sales-ops/reporting/epc-installs', flag: 'Not ready to use yet' },
  ];

  return (
    <div
      style={{
        background: BIGBOARD.paper,
        color: BIGBOARD.ink,
        fontFamily: BIGBOARD.fontSans,
        minHeight: 'calc(100vh - 55px)',
      }}
    >
      {/* Header strip */}
      <div
        style={{
          background: BIGBOARD.surface,
          borderBottom: `1px solid ${BIGBOARD.line}`,
          padding: '0 32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          minHeight: 52,
        }}
      >
        {/* Left: title + sub-tabs. Scrolls sideways on phones instead of spilling off the page. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, minWidth: 0, overflowX: 'auto' }}>
          <span
            style={{
              fontFamily: BIGBOARD.fontSans,
              fontSize: 13,
              fontWeight: 700,
              color: BIGBOARD.inkBody,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
            }}
          >
            Reporting
          </span>
          <BBLinkTabStrip tabs={tabs} activeId={activeTab} />
        </div>

      </div>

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
