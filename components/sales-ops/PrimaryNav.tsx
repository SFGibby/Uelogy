'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import SunPowerMark from './SunPowerMark';
import UniversalSearch from './UniversalSearch';
import { useIsNarrow, useIsTight } from './useBreakpoint';
import { useRole } from '../../lib/sales-ops/auth';

import { GIBSON } from '../../lib/sales-ops/reporting-design';
const INK = GIBSON.ink;
const SUBTLE = GIBSON.subtle;
const MUTED = GIBSON.muted;
const LINE = GIBSON.line;
const LINE_HI = GIBSON.lineHi;
const SUN = GIBSON.sun;
const SANS = GIBSON.fontSans;
const DISPLAY = GIBSON.fontDisplay;
const MONO = GIBSON.fontMono;

const NAV = [
  { key: 'map',        label: 'Map',        href: '/sales-ops/map',                salesOpsOnly: false },
  { key: 'scorecard',  label: 'Scorecard',  href: '/sales-ops/scorecard',          salesOpsOnly: false },
  { key: 'resources',  label: 'Resources',  href: '/sales-ops/resources',          salesOpsOnly: false },
  { key: 'reporting',  label: 'Reporting',  href: '/sales-ops/reporting/bookings', salesOpsOnly: false },
  { key: 'field',      label: 'Field',      href: '/sales-ops/field',              salesOpsOnly: false },
  { key: 'leads',      label: 'Leads',      href: '/sales-ops/leads',              salesOpsOnly: true  },
];

export default function PrimaryNav() {
  const path = usePathname();
  const tight = useIsTight();
  // Phones: tabs scroll sideways, search and the back link drop out so the bar fits 390px.
  const narrow = useIsNarrow();
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!narrow) return;
    navRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [narrow, path]);
  const role = useRole();
  const visibleNav = NAV.filter(item => !item.salesOpsOnly || role === 'salesops');

  async function lock() {
    await fetch('/api/grid/lock', { method: 'POST' });
    window.location.href = '/';
  }

  return (
    <header
      style={{
        background: INK,
        borderBottom: `1px solid ${LINE}`,
        padding: narrow ? '12px 12px' : '14px 24px',
        display: 'flex',
        alignItems: 'center',
        gap: narrow ? 8 : tight ? 14 : 24,
        position: 'sticky',
        top: 0,
        zIndex: 50,
        fontFamily: SANS,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
        <SunPowerMark height={20} compact={tight} />
        {!tight && (
          <>
            <span style={{ width: 1, height: 20, background: LINE_HI }} />
            <span style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '0.28em', color: MUTED, textTransform: 'uppercase' }}>
              Sales Ops
            </span>
          </>
        )}
      </div>

      <nav
        ref={navRef}
        style={{
          display: 'flex', alignItems: 'center', gap: 4, marginLeft: narrow ? 0 : 10,
          ...(narrow ? { flex: 1, minWidth: 0, overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' } : {}),
        }}
      >
        {visibleNav.map(item => {
          // Reporting tab stays active on any /sales-ops/reporting/* sub-route.
          // Leads has its own tab now so it no longer piggybacks on Reporting.
          const active = item.key === 'reporting'
            ? (path?.startsWith('/sales-ops/reporting') ?? false)
            : (path?.startsWith(item.href) ?? false);
          const style: React.CSSProperties = {
            padding: narrow ? '10px 10px' : '10px 16px',
            flexShrink: 0,
            fontFamily: DISPLAY,
            fontSize: 13,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            textDecoration: 'none',
            color: active ? SUN : SUBTLE,
            borderBottom: active ? `2px solid ${SUN}` : '2px solid transparent',
            marginBottom: -1,
          };
          return (
            <Link key={item.key} href={item.href} style={style} data-active={active ? 'true' : undefined}>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {!narrow && (
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
          <UniversalSearch />
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        {!narrow && <Link
          href="/"
          style={{
            fontFamily: MONO,
            fontSize: 11,
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            color: MUTED,
            textDecoration: 'none',
            padding: '9px 14px',
            border: `1px solid ${LINE_HI}`,
            borderRadius: 999,
            transition: 'color 0.15s',
          }}
        >
          &larr; Sam&apos;s
        </Link>}
        <button
          onClick={lock}
          style={{
            background: 'transparent',
            border: `1px solid ${LINE_HI}`,
            borderRadius: 999,
            color: SUBTLE,
            padding: narrow ? '8px 12px' : '9px 18px',
            fontFamily: MONO,
            fontSize: 11,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            cursor: 'pointer',
          }}
        >
          Lock
        </button>
      </div>
    </header>
  );
}
