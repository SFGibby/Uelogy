'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';

const WINDOWS = [
  { id: 'week',      label: 'This Week' },
  { id: 'last_week', label: 'Last Week' },
  { id: 'quarter',   label: 'Quarter' },
  { id: 'year',      label: 'Annual' },
  { id: 'custom',    label: 'Custom' },
];

const VALID_WINDOWS = new Set(WINDOWS.map(w => w.id));
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

interface BookingsLayoutShellProps {
  children: ReactNode;
}

export default function BookingsLayoutShell({ children }: BookingsLayoutShellProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawWindow = searchParams.get('window') ?? 'week';
  const currentWindow = VALID_WINDOWS.has(rawWindow) ? rawWindow : 'week';
  const urlStart = searchParams.get('start') ?? '';
  const urlEnd = searchParams.get('end') ?? '';

  // Local draft state for the two date inputs. We only push the URL when the
  // user clicks Apply (prevents a router roundtrip on every keystroke).
  const [draftStart, setDraftStart] = useState(urlStart);
  const [draftEnd, setDraftEnd] = useState(urlEnd);
  useEffect(() => { setDraftStart(urlStart); setDraftEnd(urlEnd); }, [urlStart, urlEnd]);

  function pushWindow(view: string, extra?: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    params.set('window', view);
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        if (v == null) params.delete(k);
        else params.set(k, v);
      }
    }
    router.push(`/sales-ops/reporting/bookings?${params.toString()}`);
  }

  function handleWindowChange(w: string) {
    if (w === 'custom') {
      // Seed the picker from the current week if the URL has no dates yet.
      if (!urlStart || !urlEnd) {
        const now = new Date();
        const dow = now.getDay() || 7; // Sun -> 7
        const mon = new Date(now); mon.setDate(now.getDate() - (dow - 1));
        const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
        const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        pushWindow('custom', { start: fmt(mon), end: fmt(sun) });
        return;
      }
      pushWindow('custom');
      return;
    }
    // Leaving custom view drops start/end so they don't ghost around the URL.
    pushWindow(w, { start: null, end: null });
  }

  function applyCustomRange() {
    if (!ISO_DATE_RE.test(draftStart) || !ISO_DATE_RE.test(draftEnd)) return;
    if (draftStart > draftEnd) return;
    pushWindow('custom', { start: draftStart, end: draftEnd });
  }

  const customInvalid =
    currentWindow === 'custom' &&
    (
      !ISO_DATE_RE.test(draftStart) ||
      !ISO_DATE_RE.test(draftEnd) ||
      draftStart > draftEnd
    );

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

        {currentWindow === 'custom' && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginLeft: 12,
              paddingLeft: 12,
              borderLeft: `1px solid ${BIGBOARD.line}`,
            }}
          >
            <input
              type="date"
              value={draftStart}
              onChange={(e) => setDraftStart(e.target.value)}
              aria-label="Start date"
              style={{
                padding: '4px 8px',
                borderRadius: BIGBOARD.radius,
                border: `1px solid ${BIGBOARD.lineHi}`,
                background: BIGBOARD.surface,
                color: BIGBOARD.ink,
                fontFamily: BIGBOARD.fontMono,
                fontSize: 12,
              }}
            />
            <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkSubtle }}>to</span>
            <input
              type="date"
              value={draftEnd}
              onChange={(e) => setDraftEnd(e.target.value)}
              aria-label="End date"
              style={{
                padding: '4px 8px',
                borderRadius: BIGBOARD.radius,
                border: `1px solid ${BIGBOARD.lineHi}`,
                background: BIGBOARD.surface,
                color: BIGBOARD.ink,
                fontFamily: BIGBOARD.fontMono,
                fontSize: 12,
              }}
            />
            <button
              type="button"
              onClick={applyCustomRange}
              disabled={customInvalid}
              style={{
                padding: '5px 12px',
                borderRadius: BIGBOARD.radius,
                border: `1px solid ${customInvalid ? BIGBOARD.line : BIGBOARD.accent}`,
                background: customInvalid ? 'transparent' : BIGBOARD.accent,
                color: customInvalid ? BIGBOARD.inkSubtle : '#fff',
                fontFamily: BIGBOARD.fontSans,
                fontSize: 12,
                fontWeight: 600,
                cursor: customInvalid ? 'not-allowed' : 'pointer',
              }}
            >
              Apply
            </button>
          </div>
        )}
      </div>

      {/* Page content */}
      <div style={{ padding: '28px 32px 64px', maxWidth: BIGBOARD.contentMaxW, margin: '0 auto' }}>
        {children}
      </div>
    </div>
  );
}
