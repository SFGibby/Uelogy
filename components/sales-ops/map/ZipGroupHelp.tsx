'use client';

import { useEffect, useId, useRef, useState } from 'react';

const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';
const INK = '#0D1023';
const TEXT = '#FFFFFF';
const SUBTLE = '#CED3E8';
const MUTED = '#8B91B5';
const SUN = '#FAD646';

// "?" bubble that explains Zip Groups: the 3-digit numbers on the drilled map.
// Hover or focus opens it on a computer; tap toggles it on a phone.
export default function ZipGroupHelp({ align = 'left' }: { align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <span
      ref={ref}
      style={{ position: 'relative', display: 'inline-flex', verticalAlign: 'middle' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label="What is a Zip Group?"
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen(o => !o)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        style={{
          width: 16, height: 16, borderRadius: 16, padding: 0, cursor: 'help',
          border: `1px solid ${open ? SUN : 'rgba(255,255,255,0.25)'}`, background: 'transparent',
          color: open ? SUN : SUBTLE, fontFamily: MONO, fontSize: 10, lineHeight: '14px', textAlign: 'center',
          letterSpacing: 0, textTransform: 'none',
        }}
      >
        ?
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          style={{
            position: 'absolute', top: 24, [align]: -6, zIndex: 30, width: 260,
            background: INK, border: `1px solid rgba(255,255,255,0.18)`, borderRadius: 10,
            boxShadow: '0 12px 32px rgba(0,0,0,0.45)', padding: '12px 14px',
            fontFamily: SANS, fontSize: 12.5, lineHeight: 1.5, color: SUBTLE,
            letterSpacing: 0, textTransform: 'none', fontWeight: 400, whiteSpace: 'normal',
          }}
        >
          <span style={{ display: 'block', color: TEXT, fontWeight: 600, marginBottom: 4 }}>Zip Groups</span>
          Each number on the map is a Zip Group: every ZIP code that starts with the same three digits.
          {' '}<span style={{ color: SUN, fontFamily: MONO }}>802XX</span>{' '}is all of Denver&apos;s 802 ZIPs
          (80201 to 80299). The color shows the metric you picked (booking to install unless you change it).
          <span style={{ display: 'block', marginTop: 6, color: MUTED }}>Click one to see its ZIP codes.</span>
        </span>
      )}
    </span>
  );
}
