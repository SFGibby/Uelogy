'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';

const INK = '#0D1023';
const LINE = 'rgba(255,255,255,0.08)';
const LINE_HI = 'rgba(255,255,255,0.15)';
const TEXT = '#FFFFFF';
const MUTED = '#8B91B5';
const SUN = '#FAD646';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

const QUARTERS = [
  { id: '2026-Q4', label: 'Q4 2026' },
  { id: '2026-Q3', label: 'Q3 2026' },
  { id: '2026-Q2', label: 'Q2 2026' },
  { id: '2026-Q1', label: 'Q1 2026' },
  { id: '2025-Q4', label: 'Q4 2025' },
  { id: '2025-Q3', label: 'Q3 2025' },
];

interface BookingsLayoutShellProps {
  children: ReactNode;
}

export default function BookingsLayoutShell({ children }: BookingsLayoutShellProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const currentQuarter = searchParams.get('quarter') ?? '2026-Q4';

  function handleQuarterChange(q: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('quarter', q);
    router.push(`/sales-ops/reporting/bookings?${params.toString()}`);
  }

  return (
    <div style={{ background: INK, color: TEXT, fontFamily: SANS }}>
      {/* Quarter selector bar */}
      <div
        style={{
          borderBottom: `1px solid ${LINE}`,
          padding: '14px 32px',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <span
          style={{
            fontFamily: MONO,
            fontSize: 10,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: MUTED,
            marginRight: 8,
          }}
        >
          Quarter
        </span>
        {QUARTERS.map(q => {
          const active = q.id === currentQuarter;
          return (
            <button
              key={q.id}
              onClick={() => handleQuarterChange(q.id)}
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
              {q.label}
            </button>
          );
        })}
      </div>

      {/* Page content */}
      <div style={{ padding: '32px 32px 64px' }}>
        {children}
      </div>
    </div>
  );
}
