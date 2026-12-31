'use client';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import SunPowerMark from './SunPowerMark';
import UniversalSearch from './UniversalSearch';
import { useIsNarrow, useIsTight } from './useBreakpoint';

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

// Two sides of the hub. The Sales / Ops switch in the top left flips between them:
// Sales is what reps see, Ops is the reporting we run the business on.
type Mode = 'sales' | 'ops';
type Tab = { key: string; label: string; href: string; flag?: string };

const TABS: Record<Mode, Tab[]> = {
  sales: [
    { key: 'scorecard', label: 'Scorecard', href: '/sales-ops/scorecard' },
    { key: 'map',       label: 'Map',       href: '/sales-ops/map' },
    { key: 'resources', label: 'Resources', href: '/sales-ops/resources' },
  ],
  ops: [
    // Funnel order: recruiting -> leads -> bookings, then the internal scorecard.
    { key: 'recruiting', label: 'Recruiting', href: '/sales-ops/reporting/recruiting', flag: 'Not ready to use yet' },
    { key: 'leads',      label: 'Leads',      href: '/sales-ops/reporting/leads' },
    { key: 'bookings',   label: 'Bookings',   href: '/sales-ops/reporting/bookings' },
    { key: 'iscorecard', label: 'Scorecard',  href: '/sales-ops/reporting/scorecard' },
  ],
};
const HOME: Record<Mode, string> = { sales: '/sales-ops/scorecard', ops: '/sales-ops/reporting/bookings' };
const LAST_KEY = 'salesops_nav_last';

const modeOf = (path: string): Mode => (path.startsWith('/sales-ops/reporting') ? 'ops' : 'sales');

function readLast(): Partial<Record<Mode, string>> {
  try { return JSON.parse(localStorage.getItem(LAST_KEY) || '{}'); } catch { return {}; }
}

export default function PrimaryNav() {
  const path = usePathname() ?? '';
  const router = useRouter();
  const tight = useIsTight();
  const narrow = useIsNarrow();
  const [, startTransition] = useTransition();

  const routeMode = modeOf(path);
  // Flip the switch the moment it is clicked; the page catches up after.
  const [flipped, setFlipped] = useState<{ to: Mode; from: string } | null>(null);
  const pending = flipped && flipped.from === path ? flipped.to : null;
  const mode = pending ?? routeMode;
  const [sweep, setSweep] = useState<{ dir: Mode; n: number } | null>(null);

  // Remember the last page on each side, so flipping back lands where you were.
  useEffect(() => {
    if (!path.startsWith('/sales-ops/')) return;
    const last = readLast();
    last[routeMode] = path + window.location.search;
    try { localStorage.setItem(LAST_KEY, JSON.stringify(last)); } catch { /* private mode */ }
  }, [path, routeMode]);

  const targetFor = useCallback((m: Mode) => readLast()[m] || HOME[m], []);

  const flip = useCallback((m: Mode) => {
    if (m === mode) return;
    setFlipped({ to: m, from: path });
    setSweep(s => ({ dir: m, n: (s?.n ?? 0) + 1 }));
    startTransition(() => router.push(targetFor(m)));
  }, [mode, path, router, targetFor]);

  const prefetch = useCallback((m: Mode) => { if (m !== mode) router.prefetch(targetFor(m)); }, [mode, router, targetFor]);

  // Phones: tabs scroll sideways; keep the active one in view.
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!narrow) return;
    navRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [narrow, path, mode]);

  const tabs = TABS[mode];
  const activeKey = pending ? null : tabs.find(t => path.startsWith(t.href))?.key ?? null;

  // One underline that glides between tabs instead of each tab owning its own.
  const barRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const b = barRef.current;
    const el = navRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    if (!b) return;
    if (!el) { b.style.opacity = '0'; return; }
    b.style.opacity = '1';
    b.style.left = `${el.offsetLeft}px`;
    b.style.width = `${el.offsetWidth}px`;
  }, [activeKey, mode, narrow, tight]);

  return (
    <header
      style={{
        background: INK,
        borderBottom: `1px solid ${LINE}`,
        padding: narrow ? '10px 12px' : '12px 24px',
        display: 'flex',
        alignItems: 'center',
        gap: narrow ? 10 : tight ? 14 : 22,
        position: 'sticky',
        top: 0,
        zIndex: 50,
        fontFamily: SANS,
      }}
    >
      <style>{CSS}</style>

      <div style={{ display: 'flex', alignItems: 'center', gap: narrow ? 10 : 16, flexShrink: 0 }}>
        <SunPowerMark height={20} compact={tight} />
        {!tight && <span style={{ width: 1, height: 20, background: LINE_HI }} />}
        <ModeSwitch mode={mode} onFlip={flip} onPeek={prefetch} compact={narrow} />
      </div>

      <nav
        ref={navRef}
        aria-label={mode === 'sales' ? 'Sales tools' : 'Ops reporting'}
        style={{
          position: 'relative',
          display: 'flex', alignItems: 'center', gap: 2, marginLeft: narrow ? 0 : 4,
          ...(narrow ? { flex: 1, minWidth: 0, overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' } : {}),
        }}
      >
        {tabs.map((item, i) => {
          const active = item.key === activeKey;
          return (
            <Link
              key={`${mode}-${item.key}`}
              href={item.href}
              className="so-tab"
              data-active={active ? 'true' : undefined}
              title={item.flag}
              style={{
                animationDelay: `${60 + i * 45}ms`,
                padding: narrow ? '10px 10px' : '10px 14px',
                flexShrink: 0,
                fontFamily: DISPLAY,
                fontSize: 13,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                textDecoration: 'none',
                color: active ? SUN : SUBTLE,
                display: 'inline-flex', alignItems: 'center', gap: 7,
              }}
            >
              {item.label}
              {item.flag && <span aria-label="Not ready" style={{ width: 5, height: 5, borderRadius: 5, background: MUTED, opacity: 0.8 }} />}
            </Link>
          );
        })}
        <span
          ref={barRef}
          aria-hidden
          className="so-bar"
          style={{ position: 'absolute', bottom: narrow ? 0 : -13, left: 0, width: 0, height: 2, background: SUN, opacity: 0 }}
        />
      </nav>

      {!narrow && (
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
          <UniversalSearch />
        </div>
      )}

      {!narrow && (
        <Link
          href="/"
          className="so-back"
          style={{
            flexShrink: 0,
            fontFamily: MONO,
            fontSize: 11,
            letterSpacing: '0.16em',
            textTransform: 'uppercase',
            color: MUTED,
            textDecoration: 'none',
            padding: '9px 14px',
            border: `1px solid ${LINE_HI}`,
            borderRadius: 999,
          }}
        >
          &larr; Sam&apos;s
        </Link>
      )}

      {/* A thin light runs along the bottom edge in the direction you switched. */}
      {sweep && (
        <span
          key={sweep.n}
          aria-hidden
          className={sweep.dir === 'ops' ? 'so-sweep so-sweep-r' : 'so-sweep so-sweep-l'}
          style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 1, pointerEvents: 'none' }}
        />
      )}
    </header>
  );
}

// The switch: one pill, two words. A yellow plate slides under the chosen word, and the
// word's color changes exactly at the plate's edge (the ink copy is clipped to the plate).
function ModeSwitch({ mode, onFlip, onPeek, compact }: {
  mode: Mode; onFlip: (m: Mode) => void; onPeek: (m: Mode) => void; compact: boolean;
}) {
  const [hover, setHover] = useState<Mode | null>(null);
  const w = compact ? 54 : 66;
  const h = compact ? 30 : 32;
  // Plate covers the chosen half; leaning toward the other half on hover hints it can move.
  const lean = hover && hover !== mode ? 7 : 0;
  const clip = mode === 'sales'
    ? `inset(3px calc(50% + 3px - ${lean}px) 3px 3px round 999px)`
    : `inset(3px 3px 3px calc(50% + 3px - ${lean}px) round 999px)`;

  const label = (m: Mode, color: string) => (
    <span style={{
      width: w, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: MONO, fontSize: 11, fontWeight: 600, letterSpacing: '0.24em', textTransform: 'uppercase',
      color, paddingLeft: '0.24em',
    }}>
      {m === 'sales' ? 'Sales' : 'Ops'}
    </span>
  );

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); onFlip('sales'); }
    if (e.key === 'ArrowRight') { e.preventDefault(); onFlip('ops'); }
  };

  return (
    <div
      role="radiogroup"
      aria-label="Sales or Ops"
      onKeyDown={onKey}
      onMouseLeave={() => setHover(null)}
      style={{
        position: 'relative', display: 'inline-flex', height: h, borderRadius: 999,
        border: `1px solid ${LINE_HI}`, background: 'rgba(255,255,255,0.03)', flexShrink: 0,
      }}
    >
      {/* Under layer: both words, quiet. Buttons live here. */}
      {(['sales', 'ops'] as Mode[]).map(m => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={mode === m}
          tabIndex={mode === m ? 0 : -1}
          onClick={() => onFlip(m)}
          onMouseEnter={() => { setHover(m); onPeek(m); }}
          onFocus={() => onPeek(m)}
          className="so-switch-btn"
          style={{ all: 'unset', cursor: mode === m ? 'default' : 'pointer', display: 'inline-flex', borderRadius: 999 }}
        >
          {label(m, hover === m && mode !== m ? '#FFFFFF' : MUTED)}
        </button>
      ))}
      {/* Top layer: the same words in ink on yellow, clipped to the plate. */}
      <span
        aria-hidden
        className="so-plate"
        style={{
          position: 'absolute', inset: -1, display: 'inline-flex', alignItems: 'center',
          padding: 1, background: SUN, borderRadius: 999, clipPath: clip, pointerEvents: 'none',
        }}
      >
        {label('sales', INK)}
        {label('ops', INK)}
      </span>
    </div>
  );
}

const CSS = `
.so-plate { transition: clip-path 520ms cubic-bezier(.7,-0.25,.25,1.25); }
.so-switch-btn:focus-visible { outline: 1px solid ${SUN}; outline-offset: 3px; }
.so-tab { opacity: 0; animation: so-tab-in 420ms cubic-bezier(.2,.8,.2,1) forwards; transition: color .15s; }
.so-tab:hover { color: #FFFFFF !important; }
.so-tab[data-active="true"]:hover { color: ${SUN} !important; }
.so-bar { transition: left 420ms cubic-bezier(.65,0,.35,1), width 420ms cubic-bezier(.65,0,.35,1), opacity .2s; }
.so-back { transition: color .15s, border-color .15s; }
.so-back:hover { color: #FFFFFF !important; border-color: rgba(255,255,255,0.35) !important; }
.so-sweep { background: linear-gradient(90deg, transparent, ${SUN} 50%, transparent); background-size: 40% 100%; background-repeat: no-repeat; opacity: 0; }
.so-sweep-r { animation: so-sweep-r 700ms cubic-bezier(.5,0,.2,1) forwards; }
.so-sweep-l { animation: so-sweep-l 700ms cubic-bezier(.5,0,.2,1) forwards; }
@keyframes so-tab-in { from { opacity: 0; transform: translateY(6px); filter: blur(3px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes so-sweep-r { 0% { opacity: 1; background-position: -40% 0; } 85% { opacity: 1; } 100% { opacity: 0; background-position: 140% 0; } }
@keyframes so-sweep-l { 0% { opacity: 1; background-position: 140% 0; } 85% { opacity: 1; } 100% { opacity: 0; background-position: -40% 0; } }
@media (prefers-reduced-motion: reduce) {
  .so-plate, .so-bar { transition: none; }
  .so-tab { animation: none; opacity: 1; }
  .so-sweep { display: none; }
}
`;
