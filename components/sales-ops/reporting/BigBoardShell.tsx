'use client';

// BigBoardShell
// Inner chrome for the Reporting area. Wraps both Bookings and Lead Tracker.
// Provides: Big Board paper background, top header strip (title + window selector),
// and the Bookings | Lead Tracker sub-tab strip.
// PrimaryNav stays above this in the layout as the master site nav.

import { usePathname, useSearchParams, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { BBLinkTabStrip } from './primitives';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';

type WindowOption = 'l30' | 'l90' | 'ytd' | 'qtd' | 'last_q' | 'all';

const WINDOW_OPTIONS: Array<{ id: WindowOption; label: string }> = [
  { id: 'l30',    label: 'Last 30d' },
  { id: 'l90',    label: 'Last 90d' },
  { id: 'ytd',    label: 'YTD' },
  { id: 'qtd',    label: 'QTD' },
  { id: 'last_q', label: 'Last Q' },
  { id: 'all',    label: 'All' },
];

interface BigBoardShellProps {
  children: ReactNode;
  showWindowSelector?: boolean; // leads page needs it; bookings does not
}

export default function BigBoardShell({ children, showWindowSelector }: BigBoardShellProps) {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const router = useRouter();

  const isLeads = pathname.startsWith('/sales-ops/leads');
  const isSignatures = pathname.startsWith('/sales-ops/reporting/signatures');
  const activeTab = isSignatures ? 'signatures' : isLeads ? 'leads' : 'bookings';
  const currentWindow = (searchParams.get('window') as WindowOption) || 'all';

  const tabs = [
    { id: 'bookings',   label: 'Bookings',     href: '/sales-ops/reporting/bookings' },
    { id: 'leads',      label: 'Lead Tracker', href: `/sales-ops/leads?window=${currentWindow}` },
    { id: 'signatures', label: 'Signatures',   href: '/sales-ops/reporting/signatures' },
  ];

  function handleWindowChange(w: WindowOption) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('window', w);
    router.push(`${pathname}?${params.toString()}`);
  }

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
        {/* Left: title + sub-tabs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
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

        {/* Right: window selector (leads only) */}
        {showWindowSelector && (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
            {WINDOW_OPTIONS.map(opt => {
              const active = opt.id === currentWindow;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleWindowChange(opt.id)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: BIGBOARD.radius,
                    border: `1px solid ${active ? BIGBOARD.accent : BIGBOARD.lineHi}`,
                    background: active ? BIGBOARD.accentBg : 'transparent',
                    color: active ? BIGBOARD.accent : BIGBOARD.inkBody,
                    fontFamily: BIGBOARD.fontSans,
                    fontSize: 13,
                    fontWeight: active ? 700 : 400,
                    cursor: 'pointer',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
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
