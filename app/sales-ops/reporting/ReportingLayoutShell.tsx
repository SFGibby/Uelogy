'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { LinkTabStrip } from '../../../components/sales-ops/TabStrip';

const INK = '#0D1023';
const LINE = 'rgba(255,255,255,0.08)';
const TEXT = '#FFFFFF';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';

interface ReportingLayoutShellProps {
  children: ReactNode;
}

export default function ReportingLayoutShell({ children }: ReportingLayoutShellProps) {
  const pathname = usePathname() ?? '';

  // Active tab: "bookings" for /sales-ops/reporting/bookings*, "leads" for /sales-ops/leads*
  // The hub page /sales-ops/reporting itself defaults to bookings
  const isLeads = pathname.startsWith('/sales-ops/leads');
  const activeTab = isLeads ? 'leads' : 'bookings';

  const tabs = [
    { id: 'bookings', label: 'Bookings', href: '/sales-ops/reporting/bookings' },
    { id: 'leads',    label: 'Lead Tracker', href: '/sales-ops/leads' },
  ];

  return (
    <div style={{ background: INK, color: TEXT, fontFamily: SANS, minHeight: 'calc(100vh - 55px)' }}>
      {/* Top tab strip */}
      <div
        style={{
          borderBottom: `1px solid ${LINE}`,
          padding: '12px 32px',
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <LinkTabStrip tabs={tabs} activeId={activeTab} />
      </div>

      {/* Page content */}
      <div>
        {children}
      </div>
    </div>
  );
}
