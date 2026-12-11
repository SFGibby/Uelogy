'use client';

// Small shared pieces for Field Desk screens. Big Board skin throughout.

import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBButton } from '../reporting/primitives';
import { useIsNarrow } from '../useBreakpoint';

export function SectionHeader({ label, sub, right }: { label: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
      <div>
        <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink, lineHeight: 1.1 }}>
          {label}
        </div>
        {sub && <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 4 }}>{sub}</div>}
      </div>
      {right}
    </div>
  );
}

export function Divider() {
  return <div style={{ borderTop: `1px solid ${BIGBOARD.line}`, margin: '28px 0' }} />;
}

// Pill tab strip that scrolls sideways instead of overflowing on phones.
export function Segmented<T extends string>({
  options, value, onChange, style,
}: {
  options: Array<{ id: T; label: ReactNode }>;
  value: T;
  onChange: (v: T) => void;
  style?: CSSProperties;
}) {
  return (
    <div style={{ maxWidth: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch', ...style }}>
      <div style={{ display: 'inline-flex', border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: BIGBOARD.radiusMini, overflow: 'hidden', background: BIGBOARD.surface }}>
        {options.map((o, i) => {
          const active = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => onChange(o.id)}
              style={{
                border: 'none',
                borderLeft: i > 0 ? `1px solid ${BIGBOARD.lineHi}` : 'none',
                background: BIGBOARD.surface,
                color: active ? BIGBOARD.accent : BIGBOARD.inkBody,
                boxShadow: active ? `inset 0 -3px 0 ${BIGBOARD.accent}` : 'none',
                fontFamily: BIGBOARD.fontSans,
                fontSize: 13,
                fontWeight: active ? 700 : 400,
                padding: '7px 14px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Filter chips (toggle style) used for status filters.
export function FilterChip({ active, onClick, children, count }: { active: boolean; onClick: () => void; children: ReactNode; count?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '5px 11px',
        borderRadius: 999,
        border: `1px solid ${active ? BIGBOARD.accent : BIGBOARD.lineHi}`,
        background: active ? BIGBOARD.accentBg : BIGBOARD.surface,
        color: active ? BIGBOARD.accent : BIGBOARD.inkBody,
        fontFamily: BIGBOARD.fontSans,
        fontSize: 13,
        fontWeight: active ? 700 : 400,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        display: 'inline-flex',
        gap: 6,
        alignItems: 'center',
      }}
    >
      {children}
      {count != null && (
        <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 11, color: active ? BIGBOARD.accent : BIGBOARD.inkMuted }}>{count}</span>
      )}
    </button>
  );
}

export function TileGrid({ children, min = 150 }: { children: ReactNode; min?: number }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 10 }}>
      {children}
    </div>
  );
}

export function Label({ children, optional }: { children: ReactNode; optional?: boolean }) {
  return (
    <div style={{ fontSize: 12, fontWeight: 600, color: BIGBOARD.inkBody, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 5, display: 'flex', gap: 6 }}>
      {children}
      {optional && <span style={{ fontWeight: 400, color: BIGBOARD.inkMuted, textTransform: 'none', letterSpacing: 0, fontSize: 11 }}>optional</span>}
    </div>
  );
}

export const inputStyle: CSSProperties = {
  width: '100%',
  padding: '9px 10px',
  background: BIGBOARD.surface,
  border: `1px solid ${BIGBOARD.lineHi}`,
  borderRadius: BIGBOARD.radius,
  color: BIGBOARD.ink,
  fontFamily: BIGBOARD.fontSans,
  fontSize: 15,
  outline: 'none',
  boxSizing: 'border-box',
};

export function Select<T extends string>({
  value, onChange, options, style, ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ id: T; label: string }>;
  style?: CSSProperties;
  ariaLabel?: string;
}) {
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={e => onChange(e.target.value as T)}
      style={{ ...inputStyle, width: 'auto', fontSize: 14, padding: '7px 10px', cursor: 'pointer', ...style }}
    >
      {options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div style={{ padding: '18px 14px', textAlign: 'center', color: BIGBOARD.inkSubtle, fontSize: 13, background: BIGBOARD.surfaceSub, borderRadius: BIGBOARD.radiusCard }}>
      {children}
    </div>
  );
}

export function Muted({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <span style={{ color: BIGBOARD.inkSubtle, fontSize: 12, ...style }}>{children}</span>;
}

export function Mono({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <span style={{ fontFamily: BIGBOARD.fontMono, ...style }}>{children}</span>;
}

// Right-side drawer on desktop, bottom sheet on phones.
export function Drawer({
  title, sub, onClose, children, footer,
}: {
  title: ReactNode;
  sub?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const narrow = useIsNarrow();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShown(true), 10);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
  }, [onClose]);

  const panel: CSSProperties = narrow
    ? {
        left: 0, right: 0, bottom: 0, maxHeight: '88vh',
        borderRadius: `${BIGBOARD.radiusDrawer}px ${BIGBOARD.radiusDrawer}px 0 0`,
        transform: shown ? 'translateY(0)' : 'translateY(100%)',
      }
    : {
        top: 0, right: 0, bottom: 0, width: 460,
        transform: shown ? 'translateX(0)' : 'translateX(100%)',
      };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200 }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(11,18,32,0.32)', opacity: shown ? 1 : 0, transition: 'opacity 0.18s' }} />
      <div
        role="dialog"
        aria-modal="true"
        style={{
          position: 'absolute',
          background: BIGBOARD.surface,
          boxShadow: BIGBOARD.shadowDrawer,
          display: 'flex',
          flexDirection: 'column',
          transition: 'transform 0.22s ease',
          fontFamily: BIGBOARD.fontSans,
          color: BIGBOARD.ink,
          ...panel,
        }}
      >
        <div style={{ padding: '14px 18px', borderBottom: `1px solid ${BIGBOARD.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{title}</div>
            {sub && <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 3 }}>{sub}</div>}
          </div>
          <BBButton variant="ghost" small onClick={onClose}>Close</BBButton>
        </div>
        <div style={{ padding: '16px 18px', overflowY: 'auto', flex: 1 }}>{children}</div>
        {footer && (
          <div style={{ padding: '12px 18px', borderTop: `1px solid ${BIGBOARD.line}`, display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// Key/value rows inside drawers.
export function KV({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, auto) 1fr', rowGap: 8, columnGap: 14, fontSize: 14 }}>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <div style={{ color: BIGBOARD.inkSubtle, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.04em', paddingTop: 2 }}>{k}</div>
          <div style={{ color: BIGBOARD.ink, minWidth: 0, overflowWrap: 'anywhere' }}>{v}</div>
        </div>
      ))}
    </div>
  );
}

// A row-style list item used on phones in place of wide tables.
export function ListRow({ children, onClick, accent }: { children: ReactNode; onClick?: () => void; accent?: string }) {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? e => { if (e.key === 'Enter') onClick(); } : undefined}
      style={{
        padding: '10px 12px',
        borderBottom: `1px solid ${BIGBOARD.line}`,
        borderLeft: accent ? `3px solid ${accent}` : undefined,
        cursor: onClick ? 'pointer' : undefined,
        background: BIGBOARD.surface,
      }}
    >
      {children}
    </div>
  );
}

export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div
      role="status"
      style={{
        position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 300,
        background: BIGBOARD.ink, color: '#fff', padding: '10px 16px', borderRadius: BIGBOARD.radiusMini,
        fontSize: 13, boxShadow: BIGBOARD.shadowDrawer, maxWidth: 'calc(100vw - 32px)',
      }}
    >
      {text}
    </div>
  );
}

export function useToast(): [string | null, (t: string) => void] {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(() => setText(null), 2400);
    return () => clearTimeout(t);
  }, [text]);
  return [text, setText];
}
