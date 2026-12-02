'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';

const WINDOWS = [
  { id: 'week',      label: 'This Week' },
  { id: 'last_week', label: 'Last Week' },
  { id: 'quarter',   label: 'Quarter' },
  { id: 'year',      label: 'Annual' },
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
    <div style={{ background: BIGBOARD.paper, color: BIGBOARD.ink, fontFamily: BIGBOARD.fontSans }}>
      {/* Window selector bar */}
      <div
        style={{
          background: BIGBOARD.surface,
          borderBottom: `1px solid ${BIGBOARD.line}`,
          padding: '12px 32px',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <span
          style={{
            fontFamily: BIGBOARD.fontMono,
            fontSize: 10,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color: BIGBOARD.inkSubtle,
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
              type="button"
              onClick={() => handleWindowChange(w.id)}
              style={{
                padding: '5px 12px',
                borderRadius: BIGBOARD.radius,
                border: `1px solid ${active ? BIGBOARD.accent : BIGBOARD.lineHi}`,
                background: active ? BIGBOARD.accentBg : 'transparent',
                color: active ? BIGBOARD.accent : BIGBOARD.inkBody,
                fontFamily: BIGBOARD.fontSans,
                fontSize: 12,
                fontWeight: active ? 700 : 500,
                cursor: 'pointer',
              }}
            >
              {w.label}
            </button>
          );
        })}
      </div>

      {/* Page content */}
      <div style={{ padding: '28px 32px 64px', maxWidth: BIGBOARD.contentMaxW, margin: '0 auto' }}>
        {children}
      </div>
    </div>
  );
}
