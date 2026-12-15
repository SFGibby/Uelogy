// Small building blocks shared by the server-rendered Reporting pages
// (Lead Tracker, Recruiting). Plain links so a screenshot or PDF matches the URL.

import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { BBHelpIcon } from './primitives';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';

export function Head({ label, help }: { label: string; help?: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {label}
      {help && <BBHelpIcon tooltip={help} />}
    </span>
  );
}

export function Pill({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      style={{
        padding: '6px 11px',
        borderRadius: BIGBOARD.radius,
        border: `1px solid ${active ? BIGBOARD.accent : BIGBOARD.lineHi}`,
        background: active ? BIGBOARD.accentBg : BIGBOARD.surface,
        color: active ? BIGBOARD.accent : BIGBOARD.ink,
        fontFamily: BIGBOARD.fontSans,
        fontSize: 13,
        fontWeight: active ? 700 : 500,
        textDecoration: 'none',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </Link>
  );
}

export function Tile({ label, value, sub, help, tone }: { label: string; value: ReactNode; sub?: ReactNode; help?: string; tone?: 'warn' | 'bad' }) {
  return (
    <div
      style={{
        background: BIGBOARD.surface,
        border: `1px solid ${BIGBOARD.lineHi}`,
        borderLeft: tone ? `4px solid ${tone === 'bad' ? BIGBOARD.bad : BIGBOARD.warn}` : `1px solid ${BIGBOARD.lineHi}`,
        borderRadius: BIGBOARD.radiusCard,
        padding: '12px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: BIGBOARD.inkBody, letterSpacing: '0.03em', textTransform: 'uppercase' }}>
        {label}
        {help && <BBHelpIcon tooltip={help} />}
      </span>
      <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 28, fontWeight: 700, color: BIGBOARD.ink, lineHeight: 1.1 }}>{value}</span>
      {sub && <span style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>{sub}</span>}
    </div>
  );
}

export function SectionLabel({ label, help }: { label: string; help?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
      {label}
      {help && <BBHelpIcon tooltip={help} />}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div style={{ padding: '18px 16px', fontSize: 13, color: BIGBOARD.inkSubtle }}>{children}</div>;
}

export const grid = (min: number): CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(min(${min}px, 100%), 1fr))`, gap: 12 });

export const dateInput: CSSProperties = {
  fontFamily: BIGBOARD.fontMono, fontSize: 13, padding: '5px 8px',
  border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: BIGBOARD.radius, background: BIGBOARD.surface, color: BIGBOARD.ink,
};

export const applyBtn: CSSProperties = {
  fontFamily: BIGBOARD.fontSans, fontSize: 13, fontWeight: 700, padding: '6px 13px',
  border: `1px solid ${BIGBOARD.accent}`, borderRadius: BIGBOARD.radius, background: BIGBOARD.accent, color: '#fff', cursor: 'pointer',
};

