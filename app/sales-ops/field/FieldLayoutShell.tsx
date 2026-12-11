'use client';

// Field Desk inner chrome. Same header pattern as Scorecard: mono kicker,
// display title, one-line subtitle, then sun-pill sub-tabs, content below.
// Sub-tabs use next/link so the in-memory store survives tab changes.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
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

function SyncBadge() {
  const { mode, health } = useField();
  const shared = mode === 'shared';
  const color = !shared ? FIELD.warn : health === 'error' ? FIELD.bad : health === 'saving' ? FIELD.inkSubtle : FIELD.good;
  const label = !shared ? 'This device only' : health === 'error' ? 'Not saved, retrying' : health === 'saving' ? 'Saving' : 'Shared, saved';
  const title = shared
    ? 'Everything here is shared with everyone who opens Field Desk. Other people\'s changes show up within about 15 seconds.'
    : 'Shared saving is not set up yet, so entries stay in this browser only.';
  return (
    <span title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: FIELD.fontMono, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: FIELD.inkBody, whiteSpace: 'nowrap' }}>
      <span style={{ width: 7, height: 7, borderRadius: 999, background: color }} />
      {label}
    </span>
  );
}

function ResetButton() {
  const { reset, mode } = useField();
  const [busy, setBusy] = useState(false);
  const msg = mode === 'shared'
    ? 'Reset Field Desk for everyone? All knocks, homes, calls, visits and edits from every user are cleared and the demo data comes back.'
    : 'Reset Field Desk to fresh demo data? Your knocks, calls and edits will be cleared.';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flexShrink: 0 }}>
    <SyncBadge />
    <button
      type="button"
      disabled={busy}
      onClick={async () => { if (!window.confirm(msg)) return; setBusy(true); await reset(); setBusy(false); }}
      style={{
        padding: '8px 14px', borderRadius: 999, border: `1px solid ${FIELD.lineHi}`, flexShrink: 0,
        background: 'transparent', color: FIELD.inkBody, fontFamily: FIELD.fontMono, fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', cursor: 'pointer', whiteSpace: 'nowrap',
      }}
    >
      {busy ? 'Resetting' : 'Reset demo'}
    </button>
    </div>
  );
}

function Loading() {
  return <div style={{ padding: 40, textAlign: 'center', color: FIELD.inkSubtle, fontSize: 13 }}>Loading Field Desk</div>;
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
  const side = narrow ? 12 : 32;
  return (
    <div style={{ background: FIELD.paper, color: FIELD.ink, fontFamily: FIELD.fontSans, minHeight: 'calc(100vh - 55px)', colorScheme: 'dark', accentColor: FIELD.accent }}>
      <div style={{ padding: `${narrow ? 22 : 28}px ${side}px 0`, borderBottom: `1px solid ${FIELD.line}` }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: FIELD.fontMono, fontSize: 11, letterSpacing: '0.28em', textTransform: 'uppercase', color: FIELD.inkMuted }}>
              Sales Ops
            </div>
            <h1 style={{ fontFamily: FIELD.fontDisplay, fontSize: narrow ? 28 : 32, letterSpacing: '0.02em', margin: '6px 0 2px', fontWeight: 400 }}>
              Field Desk
            </h1>
            <div style={{ fontSize: 13, color: FIELD.inkBody }}>
              Doors, calls, visits and deals for the whole field team in one place.
            </div>
          </div>
          {right}
        </div>
        <div
          style={{
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
            margin: `${narrow ? 16 : 20}px -${side}px 0`,
            padding: `0 ${side}px ${narrow ? 14 : 18}px`,
          }}
        >
          <div style={{ display: 'inline-flex', background: FIELD.surface, border: `1px solid ${FIELD.lineHi}`, borderRadius: 999, overflow: 'hidden' }}>
            {TABS.map(tab => {
              const on = tab.id === active;
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  aria-current={on ? 'page' : undefined}
                  style={{
                    display: 'block',
                    background: on ? FIELD.accent : 'transparent',
                    color: on ? FIELD.accentInk : FIELD.inkBody,
                    fontFamily: FIELD.fontMono,
                    fontSize: 11,
                    fontWeight: on ? 700 : 400,
                    letterSpacing: '0.2em',
                    textTransform: 'uppercase',
                    padding: narrow ? '9px 14px' : '9px 18px',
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
      <div style={{ maxWidth: FIELD.contentMaxW, margin: '0 auto', padding: narrow ? '18px 12px 72px' : '28px 32px 64px' }}>
        {children}
      </div>
    </div>
  );
}
