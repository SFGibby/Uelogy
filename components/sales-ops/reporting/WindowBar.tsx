'use client';

// WindowBar: the one date-window bar for every Reporting tab (Bookings,
// Lead Tracker, Recruiting). Windows and their dates come from
// lib/sales-ops/windows.ts, so This Week means the same Sunday to Saturday
// (Mountain time) on every tab.
//
// URL: ?window=week|last_week|quarter|year|custom (&start=&end= for custom).
// Other query params on the page (source, state, by...) are kept when the
// window changes. `rows` resets so a long list doesn't stay expanded.
// Extra filter rows (Lead Tracker's source, state, count by) go in `children`
// and render under the window row inside the same bar.

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { WINDOW_OPTIONS, ISO_DATE_RE, parseWindowParams, windowRange } from '../../../lib/sales-ops/windows';

const label: React.CSSProperties = {
  fontFamily: BIGBOARD.fontMono,
  fontSize: 10,
  letterSpacing: '0.2em',
  textTransform: 'uppercase',
  color: BIGBOARD.inkSubtle,
  marginRight: 8,
};

const dateInput: React.CSSProperties = {
  padding: '4px 8px',
  borderRadius: BIGBOARD.radius,
  border: `1px solid ${BIGBOARD.lineHi}`,
  background: BIGBOARD.surface,
  color: BIGBOARD.ink,
  fontFamily: BIGBOARD.fontMono,
  fontSize: 12,
  minWidth: 0,
};

export function WindowButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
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
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </button>
  );
}

/** A labelled row of filter buttons, for extra rows under the window row. */
export function FilterRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <span style={label}>{title}</span>
      {children}
    </div>
  );
}

/** Push a param change, keeping the rest of the URL. null deletes. */
export function useParamPush() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname() ?? '';
  return (patch: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) params.delete(k);
      else params.set(k, v);
    }
    const qs = params.toString();
    router.push(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
  };
}

/** A filter button that sets one query param (null clears it). */
export function ParamButton({ param, value, active, children }: { param: string; value: string | null; active: boolean; children: ReactNode }) {
  const push = useParamPush();
  return <WindowButton active={active} onClick={() => push({ [param]: value, rows: null })}>{children}</WindowButton>;
}

/** collapsible: start closed behind a one-line "Filters" toggle (Lead page), with `summary` saying what's applied. */
export default function WindowBar({ children, collapsible, summary }: { children?: ReactNode; collapsible?: boolean; summary?: string }) {
  const [open, setOpen] = useState(!collapsible);
  const searchParams = useSearchParams();
  const push = useParamPush();
  const { window: currentWindow, custom } = parseWindowParams({
    window: searchParams.get('window') ?? undefined,
    start: searchParams.get('start') ?? undefined,
    end: searchParams.get('end') ?? undefined,
  });
  // A custom URL with bad dates parses as week; still show the custom picker
  // so the user can fix it.
  const showCustom = currentWindow === 'custom' || searchParams.get('window') === 'custom';
  const urlStart = custom?.start ?? searchParams.get('start') ?? '';
  const urlEnd = custom?.end ?? searchParams.get('end') ?? '';

  // Draft dates; the URL only changes on Apply.
  const [draftStart, setDraftStart] = useState(urlStart);
  const [draftEnd, setDraftEnd] = useState(urlEnd);
  useEffect(() => { setDraftStart(urlStart); setDraftEnd(urlEnd); }, [urlStart, urlEnd]);

  function choose(w: string) {
    if (w === 'custom') {
      // Seed the picker with this week (Mountain time) if the URL has no dates.
      if (!custom) {
        const wk = windowRange('week');
        push({ window: 'custom', start: wk.start, end: wk.end, rows: null });
      } else {
        push({ window: 'custom', rows: null });
      }
      return;
    }
    // Leaving custom drops start/end so they don't ghost around the URL.
    push({ window: w === 'week' ? null : w, start: null, end: null, rows: null });
  }

  const customInvalid = !ISO_DATE_RE.test(draftStart) || !ISO_DATE_RE.test(draftEnd) || draftStart > draftEnd;

  function apply() {
    if (customInvalid) return;
    push({ window: 'custom', start: draftStart, end: draftEnd, rows: null });
  }

  const toggle = collapsible && (
    <button
      type="button"
      onClick={() => setOpen(o => !o)}
      aria-expanded={open}
      style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 0, padding: 0, cursor: 'pointer', fontFamily: BIGBOARD.fontSans, textAlign: 'left' }}
    >
      <span style={{ ...label, marginRight: 0 }}>{open ? '▾' : '▸'} Filters</span>
      {!open && summary && <span style={{ fontSize: 12, color: BIGBOARD.inkBody }}>{summary}</span>}
    </button>
  );
  if (collapsible && !open) {
    return (
      <div style={{ background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.line}`, padding: '10px 16px' }}>{toggle}</div>
    );
  }

  return (
    <div
      style={{
        background: BIGBOARD.surface,
        border: `1px solid ${BIGBOARD.line}`,
        padding: '12px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        fontFamily: BIGBOARD.fontSans,
      }}
    >
      {toggle}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={label}>View</span>
        {WINDOW_OPTIONS.map(w => (
          <WindowButton
            key={w.id}
            active={w.id === 'custom' ? showCustom : !showCustom && w.id === currentWindow}
            onClick={() => choose(w.id)}
          >
            {w.label}
          </WindowButton>
        ))}

        {showCustom && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
              paddingLeft: 12,
              borderLeft: `1px solid ${BIGBOARD.line}`,
            }}
          >
            <input type="date" value={draftStart} onChange={e => setDraftStart(e.target.value)} aria-label="Start date" style={dateInput} />
            <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkSubtle }}>to</span>
            <input type="date" value={draftEnd} onChange={e => setDraftEnd(e.target.value)} aria-label="End date" style={dateInput} />
            <button
              type="button"
              onClick={apply}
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
      {children}
    </div>
  );
}
