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

const WINDOWS = [
  { id: 'week',    label: 'This Week' },
  { id: 'month',   label: 'This Month' },
  { id: 'quarter', label: 'This Quarter' },
];

const VALID_WINDOWS = new Set(WINDOWS.map(w => w.id));

interface BookingsLayoutShellProps {
  children: ReactNode;
}

export default function BookingsLayoutShell({ children }: BookingsLayoutShellProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawWindow = searchParams.get('window') ?? 'week';
  const currentWindow = VALID_WINDOWS.has(rawWindow) ? rawWindow : 'week';

  function handleWindowChange(w: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('window', w);
    router.push(`/sales-ops/reporting/bookings?${params.toString()}`);
  }

  return (
    <div style={{ background: INK, color: TEXT, fontFamily: SANS }}>
      {/* Window selector bar */}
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
          View
        </span>
        {WINDOWS.map(w => {
          const active = w.id === currentWindow;
          return (
            <button
              key={w.id}
              onClick={() => handleWindowChange(w.id)}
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
              {w.label}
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
