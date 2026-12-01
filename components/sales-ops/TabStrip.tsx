'use client';

import { useRef, KeyboardEvent } from 'react';
import Link from 'next/link';

// Design tokens (matches PrimaryNav / HubGibson)
const INK = '#0D1023';
const SURFACE = '#171B38';
const SURFACE_HI = '#242A58';
const LINE_HI = 'rgba(255,255,255,0.15)';
const SUN = '#FAD646';
const TEXT = '#FFFFFF';
const MUTED = '#8B91B5';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

export interface TabDef {
  id: string;
  label: string;
}

// ---------------------------------------------------------------------------
// Client-state TabStrip (driven by React state, not URL)
// ---------------------------------------------------------------------------

interface TabStripProps {
  tabs: TabDef[];
  activeId: string;
  onChange: (id: string) => void;
}

export default function TabStrip({ tabs, activeId, onChange }: TabStripProps) {
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    let next = idx;
    if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    else return;
    e.preventDefault();
    btnRefs.current[next]?.focus();
    onChange(tabs[next].id);
  }

  return (
    <div
      role="tablist"
      style={{
        display: 'flex',
        gap: 6,
        flexWrap: 'wrap',
      }}
    >
      {tabs.map((tab, idx) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={active}
            ref={el => { btnRefs.current[idx] = el; }}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            style={{
              padding: '8px 18px',
              borderRadius: 999,
              border: active ? 'none' : `1px solid ${LINE_HI}`,
              background: active ? SUN : SURFACE_HI,
              color: active ? INK : MUTED,
              fontFamily: MONO,
              fontSize: 11,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              cursor: 'pointer',
              transition: 'background 0.12s, color 0.12s',
              outline: 'none',
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// LinkTabStrip: server-safe variant that uses <Link> for URL-driven tabs.
// Active tab is determined by the caller from searchParams.
// ---------------------------------------------------------------------------

interface LinkTabDef extends TabDef {
  href: string;
}

interface LinkTabStripProps {
  tabs: LinkTabDef[];
  activeId: string;
}

export function LinkTabStrip({ tabs, activeId }: LinkTabStripProps) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 6,
        flexWrap: 'wrap',
      }}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            style={{
              padding: '8px 18px',
              borderRadius: 999,
              border: active ? 'none' : `1px solid ${LINE_HI}`,
              background: active ? SUN : SURFACE_HI,
              color: active ? INK : MUTED,
              fontFamily: MONO,
              fontSize: 11,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              textDecoration: 'none',
              transition: 'background 0.12s, color 0.12s',
              display: 'inline-block',
            }}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
