'use client';

// Field Desk inner chrome. Same pattern as the Reporting shell: Big Board paper,
// a white header strip with the section title and sub-tabs, content below.
// Sub-tabs use next/link so the in-memory store survives tab changes.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { FieldStoreProvider, useField } from '../../../components/sales-ops/field/FieldStore';
import { useIsNarrow } from '../../../components/sales-ops/useBreakpoint';

const TABS = [
  { id: 'today',     label: 'Today',      href: '/sales-ops/field' },
  { id: 'canvass',   label: 'Canvass',    href: '/sales-ops/field/canvass' },
  { id: 'dialer',    label: 'Dialer',     href: '/sales-ops/field/dialer' },
  { id: 'calendar',  label: 'Calendar',   href: '/sales-ops/field/calendar' },
  { id: 'my-day',    label: 'My day',     href: '/sales-ops/field/my-day' },
  { id: 'deals',     label: 'Deals',      href: '/sales-ops/field/deals' },
  { id: 'campaigns', label: 'Campaigns',  href: '/sales-ops/field/campaigns' },
  { id: 'team',      label: 'Team',       href: '/sales-ops/field/team' },
];

function ResetButton() {
  const { reset } = useField();
  return (
    <button
      type="button"
      onClick={() => { if (window.confirm('Reset Field Desk to fresh demo data? Your knocks, calls and edits will be cleared.')) reset(); }}
      style={{
        padding: '4px 10px', borderRadius: BIGBOARD.radius, border: `1px solid ${BIGBOARD.lineHi}`,
        background: 'transparent', color: BIGBOARD.inkBody, fontFamily: BIGBOARD.fontSans, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap',
      }}
    >
      Reset demo
    </button>
  );
}

function Loading() {
  return <div style={{ padding: 40, textAlign: 'center', color: BIGBOARD.inkSubtle, fontSize: 13 }}>Loading Field Desk</div>;
}

export default function FieldLayoutShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const narrow = useIsNarrow();
  const active = TABS.slice(1).find(t => pathname.startsWith(t.href))?.id ?? 'today';

  return (
    <FieldStoreProvider fallback={<Shell narrow={narrow} active={active} right={null}><Loading /></Shell>}>
      <Shell narrow={narrow} active={active} right={<ResetButton />}>{children}</Shell>
    </FieldStoreProvider>
  );
}

function Shell({ narrow, active, right, children }: { narrow: boolean; active: string; right: ReactNode; children: ReactNode }) {
  return (
    <div style={{ background: BIGBOARD.paper, color: BIGBOARD.ink, fontFamily: BIGBOARD.fontSans, minHeight: 'calc(100vh - 55px)' }}>
      <div
        style={{
          background: BIGBOARD.surface,
          borderBottom: `1px solid ${BIGBOARD.line}`,
          padding: narrow ? '10px 12px' : '0 32px',
          display: 'flex',
          flexDirection: narrow ? 'column' : 'row',
          alignItems: narrow ? 'stretch' : 'center',
          justifyContent: 'space-between',
          gap: narrow ? 8 : 16,
          minHeight: 52,
        }}
      >
        <div style={{ display: 'flex', alignItems: narrow ? 'stretch' : 'center', flexDirection: narrow ? 'column' : 'row', gap: narrow ? 8 : 24, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: BIGBOARD.inkBody, letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
              Field Desk
            </span>
            {narrow && right}
          </div>
          <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', maxWidth: '100%' }}>
            <div style={{ display: 'inline-flex', border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: BIGBOARD.radiusMini, overflow: 'hidden' }}>
              {TABS.map((tab, i) => {
                const on = tab.id === active;
                return (
                  <Link
                    key={tab.id}
                    href={tab.href}
                    style={{
                      display: 'block',
                      borderLeft: i > 0 ? `1px solid ${BIGBOARD.lineHi}` : 'none',
                      background: BIGBOARD.surface,
                      color: on ? BIGBOARD.accent : BIGBOARD.inkBody,
                      boxShadow: on ? `inset 0 -3px 0 ${BIGBOARD.accent}` : 'none',
                      fontSize: narrow ? 13 : 14,
                      fontWeight: on ? 700 : 400,
                      padding: narrow ? '7px 12px' : '7px 16px',
                      textDecoration: 'none',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
        {!narrow && right}
      </div>
      <div style={{ maxWidth: BIGBOARD.contentMaxW, margin: '0 auto', padding: narrow ? '16px 12px 72px' : '28px 32px 64px' }}>
        {children}
      </div>
    </div>
  );
}
