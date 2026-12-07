'use client';

// Sub-tab strip for the EPC Installs section. One row of pill links below
// the BigBoard header. Active tab inferred from the current pathname.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';

const TABS: Array<{ id: string; label: string; href: string }> = [
  { id: 'weekly',   label: 'Weekly',           href: '/sales-ops/reporting/epc-installs' },
  { id: 'wip',      label: 'WIP Assessment',   href: '/sales-ops/reporting/epc-installs/wip' },
  { id: 'pipeline', label: 'Pipeline',         href: '/sales-ops/reporting/epc-installs/pipeline' },
  { id: 'plan',     label: 'Q4 Plan',          href: '/sales-ops/reporting/epc-installs/plan' },
  { id: 'bookings', label: 'Bookings History', href: '/sales-ops/reporting/epc-installs/bookings' },
  { id: 'holds',    label: 'Holds',            href: '/sales-ops/reporting/epc-installs/holds' },
];

export default function EpcSubNav() {
  const pathname = usePathname() ?? '';
  const activeId = (() => {
    if (pathname.endsWith('/wip')) return 'wip';
    if (pathname.endsWith('/pipeline')) return 'pipeline';
    if (pathname.endsWith('/plan')) return 'plan';
    if (pathname.endsWith('/bookings')) return 'bookings';
    if (pathname.endsWith('/holds')) return 'holds';
    return 'weekly';
  })();

  return (
    <div
      style={{
        padding: '10px 32px 0',
        display: 'flex',
        gap: 6,
        borderBottom: `1px solid ${BIGBOARD.line}`,
        background: BIGBOARD.surface,
      }}
    >
      {TABS.map(t => {
        const active = t.id === activeId;
        return (
          <Link
            key={t.id}
            href={t.href}
            style={{
              padding: '7px 12px',
              borderRadius: `${BIGBOARD.radius} ${BIGBOARD.radius} 0 0`,
              border: `1px solid ${active ? BIGBOARD.accent : BIGBOARD.line}`,
              borderBottom: active ? `1px solid ${BIGBOARD.surface}` : `1px solid ${BIGBOARD.line}`,
              marginBottom: -1,
              background: active ? BIGBOARD.surface : 'transparent',
              color: active ? BIGBOARD.accent : BIGBOARD.inkBody,
              fontFamily: BIGBOARD.fontSans,
              fontSize: 12,
              fontWeight: active ? 700 : 500,
              textDecoration: 'none',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
            }}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
