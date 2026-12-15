'use client';

// Small shared pieces for Plot screens. Theodolite skin: Plex type, hairlines,
// hard edges, sun only where something is live or chosen.

import { useEffect, useId, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import { useIsNarrow } from '../useBreakpoint';

export function SectionHeader({ label, sub, right }: { label: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
      <div>
        <div style={{ fontFamily: FIELD.fontSans, fontSize: 22, fontWeight: 600, letterSpacing: '-0.01em', color: FIELD.ink, lineHeight: 1.1 }}>
          {label}
        </div>
        {sub && <div style={{ fontSize: 13, color: FIELD.inkMuted, marginTop: 5 }}>{sub}</div>}
      </div>
      {right}
    </div>
  );
}

export function Divider() {
  return <div style={{ borderTop: `1px solid ${FIELD.line}`, margin: '28px 0' }} />;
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
      <div style={{ display: 'inline-flex', gap: 18, borderBottom: `1px solid ${FIELD.line}` }}>
        {options.map(o => {
          const active = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => onChange(o.id)}
              style={{
                border: 'none',
                background: 'transparent',
                color: active ? FIELD.ink : FIELD.inkMuted,
                fontFamily: FIELD.fontSans,
                fontSize: 14,
                fontWeight: active ? 600 : 400,
                padding: '7px 0 6px',
                boxShadow: active ? `inset 0 -2px 0 ${FIELD.accent}` : undefined,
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
        padding: '6px 12px',
        borderRadius: FIELD.radius,
        border: `1px solid ${active ? FIELD.accent : FIELD.lineHi}`,
        background: active ? FIELD.accentBg : 'transparent',
        color: active ? FIELD.ink : FIELD.inkBody,
        fontFamily: FIELD.fontSans,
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
        <span style={{ fontFamily: FIELD.fontMono, fontSize: 11, color: active ? FIELD.accent : FIELD.inkMuted }}>{count}</span>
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
    <div style={{ fontFamily: FIELD.fontSans, fontSize: 12, color: FIELD.inkMuted, marginBottom: 6, display: 'flex', gap: 8, alignItems: 'baseline' }}>
      {children}
      {optional && <span style={{ fontFamily: FIELD.fontSans, color: FIELD.inkMuted, fontSize: 11, opacity: 0.7 }}>optional</span>}
    </div>
  );
}

export const inputStyle: CSSProperties = {
  width: '100%',
  padding: '9px 12px',
  background: FIELD.surfaceSub,
  border: `1px solid ${FIELD.lineHi}`,
  borderRadius: FIELD.radius,
  color: FIELD.ink,
  fontFamily: FIELD.fontSans,
  fontSize: 15,
  outline: 'none',
  boxSizing: 'border-box',
  colorScheme: 'dark',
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
      {options.map(o => <option key={o.id} value={o.id} style={{ background: FIELD.surface, color: FIELD.ink }}>{o.label}</option>)}
    </select>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div style={{ padding: '18px 14px', textAlign: 'center', color: FIELD.inkSubtle, fontSize: 13, background: FIELD.surface, border: `1px dashed ${FIELD.lineHi}`, borderRadius: FIELD.radiusCard }}>
      {children}
    </div>
  );
}

export function Muted({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <span style={{ color: FIELD.inkSubtle, fontSize: 12, ...style }}>{children}</span>;
}

export function Mono({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <span style={{ fontFamily: FIELD.fontMono, fontVariantNumeric: 'tabular-nums', ...style }}>{children}</span>;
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
        transform: shown ? 'translateY(0)' : 'translateY(100%)',
      }
    : {
        top: 0, right: 0, bottom: 0, width: 460,
        transform: shown ? 'translateX(0)' : 'translateX(100%)',
      };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200 }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(5,7,18,0.66)', opacity: shown ? 1 : 0, transition: 'opacity 0.18s' }} />
      <div
        role="dialog"
        aria-modal="true"
        style={{
          position: 'absolute',
          background: FIELD.surface,
          borderTop: narrow ? `1px solid ${FIELD.lineHi}` : undefined,
          borderLeft: narrow ? undefined : `1px solid ${FIELD.lineHi}`,
          boxShadow: FIELD.shadowDrawer,
          display: 'flex',
          flexDirection: 'column',
          transition: 'transform 0.2s cubic-bezier(0.2, 0.7, 0.2, 1)',
          fontFamily: FIELD.fontSans,
          color: FIELD.ink,
          ...panel,
        }}
      >
        <div style={{ padding: '16px 18px 12px', borderBottom: `1px solid ${FIELD.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.15 }}>{title}</div>
            {sub && <div style={{ fontSize: 13, color: FIELD.inkMuted, marginTop: 4 }}>{sub}</div>}
          </div>
          <CloseX onClick={onClose} />
        </div>
        <div style={{ padding: '16px 18px', overflowY: 'auto', flex: 1 }}>{children}</div>
        {footer && (
          <div style={{ padding: '12px 18px', borderTop: `1px solid ${FIELD.line}`, display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function CloseX({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Close" style={{ width: 36, height: 36, display: 'grid', placeItems: 'center', background: 'none', border: 0, color: FIELD.inkMuted, cursor: 'pointer', flexShrink: 0 }}>
      <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth={1.5} /></svg>
    </button>
  );
}

// Key/value rows inside drawers.
export function KV({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, auto) 1fr', rowGap: 8, columnGap: 14, fontSize: 14 }}>
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <div style={{ color: FIELD.inkMuted, fontSize: 12, paddingTop: 2 }}>{k}</div>
          <div style={{ color: FIELD.ink, minWidth: 0, overflowWrap: 'anywhere' }}>{v}</div>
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
        borderBottom: `1px solid ${FIELD.line}`,
        borderLeft: accent ? `3px solid ${accent}` : undefined,
        cursor: onClick ? 'pointer' : undefined,
        background: FIELD.surface,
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
        position: 'fixed', left: '50%', bottom: 'calc(84px + env(safe-area-inset-bottom))', transform: 'translateX(-50%)', zIndex: 300,
        background: FIELD.surfaceHi, color: FIELD.ink, border: `1px solid ${FIELD.lineHi}`, borderLeft: `2px solid ${FIELD.accent}`, padding: '10px 18px',
        fontSize: 13, boxShadow: FIELD.shadowDrawer, maxWidth: 'calc(100vw - 32px)',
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

// "?" that explains something on hover, focus or tap. Use it instead of
// helper paragraphs.
export function Hint({ children, label = 'More info' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span style={{ position: 'relative', display: 'inline-flex', verticalAlign: 'middle' }} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        style={{
          width: 18, height: 18, borderRadius: 999, border: `1px solid ${FIELD.lineHi}`, background: 'transparent', color: FIELD.inkSubtle,
          fontFamily: FIELD.fontMono, fontSize: 11, lineHeight: '16px', padding: 0, cursor: 'help', marginLeft: 6,
        }}
      >
        ?
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          style={{
            position: 'absolute', top: 24, left: 0, zIndex: 50, width: 'max-content', maxWidth: 260,
            background: FIELD.surfaceHi, color: FIELD.ink, border: `1px solid ${FIELD.lineHi}`, padding: '8px 10px',
            fontFamily: FIELD.fontSans, fontSize: 12, lineHeight: 1.45, letterSpacing: 0, textTransform: 'none', fontWeight: 400,
            boxShadow: FIELD.shadowDrawer,
          }}
        >
          {children}
        </span>
      )}
    </span>
  );
}

function PinIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden style={{ flexShrink: 0 }}>
      <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" fill="currentColor" />
    </svg>
  );
}

// An address that opens turn-by-turn directions in Google Maps.
// Tapping an address offers Google Maps or Apple Maps. `href` is the Google
// directions URL from directionsUrl(); the Apple link reuses its destination.
function appleMapsUrl(googleHref: string): string {
  let dest = '';
  try { dest = new URL(googleHref).searchParams.get('destination') ?? ''; } catch { /* keep empty */ }
  return `https://maps.apple.com/?daddr=${encodeURIComponent(dest)}&dirflg=d`;
}

export function AddressLink({ href, children, style }: { href: string; children: ReactNode; style?: CSSProperties }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      if (e instanceof MouseEvent && (e.target as HTMLElement | null)?.closest(`[data-addr="${id}"]`)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [open, id]);
  const option: CSSProperties = {
    display: 'block', padding: '10px 14px', color: FIELD.ink, textDecoration: 'none', fontSize: 14, whiteSpace: 'nowrap',
  };
  return (
    <span data-addr={id} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Directions to ${typeof children === 'string' ? children : 'this address'}`}
        style={{ background: 'none', border: 0, padding: 0, font: 'inherit', cursor: 'pointer', color: 'inherit', textDecoration: 'underline', textDecorationColor: FIELD.lineHi, textUnderlineOffset: 3, display: 'inline-flex', alignItems: 'center', gap: 4, textAlign: 'left', ...style }}
      >
        {children}
        <span style={{ color: FIELD.accent, display: 'inline-flex' }}><PinIcon /></span>
      </button>
      {open && (
        <span role="menu" style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 50, background: FIELD.surfaceSub, border: `1px solid ${FIELD.lineHi}`, boxShadow: '0 12px 32px rgba(0,0,0,0.45)', minWidth: 160 }}>
          <a role="menuitem" href={href} target="_blank" rel="noreferrer" onClick={() => setOpen(false)} style={option}>Google Maps</a>
          <a role="menuitem" href={appleMapsUrl(href)} target="_blank" rel="noreferrer" onClick={() => setOpen(false)} style={{ ...option, borderTop: `1px solid ${FIELD.line}` }}>Apple Maps</a>
        </span>
      )}
    </span>
  );
}

// Opens one or more Google Maps routes through a list of stops.
export function RouteLinks({ urls, label = 'Route' }: { urls: string[]; label?: string }) {
  if (urls.length === 0) return null;
  return (
    <span style={{ display: 'inline-flex', gap: 8 }}>
      {urls.map((u, i) => (
        <a
          key={u}
          href={u}
          target="_blank"
          rel="noreferrer"
          aria-label={urls.length > 1 ? `Driving route, part ${i + 1} of ${urls.length}` : 'Driving route for these visits'}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: FIELD.accent, fontSize: 13, fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}
        >
          <PinIcon />{urls.length > 1 ? `${label} ${i + 1}` : label}
        </a>
      ))}
    </span>
  );
}
