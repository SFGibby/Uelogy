'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { LinkTabStrip } from '../../../components/sales-ops/TabStrip';

// Design tokens
const INK = '#0D1023';
const SURFACE = '#171B38';
const LINE = 'rgba(255,255,255,0.08)';
const LINE_HI = 'rgba(255,255,255,0.15)';
const TEXT = '#FFFFFF';
const MUTED = '#8B91B5';
const SUN = '#FAD646';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

type WindowOption = 'l30' | 'l90' | 'ytd' | 'qtd' | 'last_q' | 'all';

const WINDOW_OPTIONS: Array<{ id: WindowOption; label: string }> = [
  { id: 'l30', label: 'Last 30d' },
  { id: 'l90', label: 'Last 90d' },
  { id: 'ytd', label: 'YTD' },
  { id: 'qtd', label: 'QTD' },
  { id: 'last_q', label: 'Last Q' },
  { id: 'all', label: 'All' },
];

interface LeadsLayoutShellProps {
  children: ReactNode;
}

export default function LeadsLayoutShell({ children }: LeadsLayoutShellProps) {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const router = useRouter();

  const currentWindow = (searchParams.get('window') as WindowOption) || 'all';

  // Determine active tab: overview vs by-source
  const isOverview = pathname === '/sales-ops/leads' || pathname === '/sales-ops/leads/';
  const activeTab = isOverview ? 'overview' : 'by-source';

  const overviewHref = `/sales-ops/leads?window=${currentWindow}`;
  const bySourceHref = `/sales-ops/leads?window=${currentWindow}#by-source`;

  const navTabs = [
    { id: 'overview', label: 'Overview', href: overviewHref },
    { id: 'by-source', label: 'By Source', href: '/sales-ops/leads?window=' + currentWindow },
  ];

  function handleWindowChange(w: WindowOption) {
    // Replace just the window param, keep the rest of the path
    const params = new URLSearchParams(searchParams.toString());
    params.set('window', w);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div style={{ background: INK, color: TEXT, fontFamily: SANS, minHeight: 'calc(100vh - 55px)' }}>
      {/* Top-level Reporting tab strip: Bookings | Lead Tracker */}
      <div style={{ borderBottom: `1px solid ${LINE}`, padding: '12px 32px' }}>
        <LinkTabStrip
          tabs={[
            { id: 'bookings', label: 'Bookings', href: '/sales-ops/reporting/bookings' },
            { id: 'leads',    label: 'Lead Tracker', href: '/sales-ops/leads' },
          ]}
          activeId="leads"
        />
      </div>

      {/* Controls bar */}
      <div
        style={{
          borderBottom: `1px solid ${LINE}`,
          padding: '14px 32px',
          display: 'flex',
          alignItems: 'center',
          gap: '14px 24px',
          flexWrap: 'wrap',
        }}
      >
        {/* Tab strip */}
        <LinkTabStrip
          tabs={[
            { id: 'overview', label: 'Overview', href: `/sales-ops/leads?window=${currentWindow}` },
          ]}
          activeId={activeTab}
        />

        <div style={{ width: 1, height: 20, background: LINE_HI }} />

        {/* Window selector */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {WINDOW_OPTIONS.map(opt => {
            const active = opt.id === currentWindow;
            return (
              <button
                key={opt.id}
                onClick={() => handleWindowChange(opt.id)}
                style={{
                  padding: '6px 14px',
                  borderRadius: 999,
                  border: active ? 'none' : `1px solid ${LINE_HI}`,
                  background: active ? SUN : 'transparent',
                  color: active ? INK : MUTED,
                  fontFamily: MONO,
                  fontSize: 10,
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Page content */}
      <div style={{ padding: '32px 32px 64px' }}>
        {children}
      </div>
    </div>
  );
}
