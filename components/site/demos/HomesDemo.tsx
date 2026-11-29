'use client';

// Six ALF site thumbnails in a grid, each with a status pulse indicator.
// Cycles through which one is "selected"/highlighted. Cabinet: HOMES.

import { useEffect, useState } from 'react';

type SiteStatus = 'up' | 'attention';

const SITES: { label: string; status: SiteStatus }[] = [
  { label: 'CEDAR\nRIDGE', status: 'up' },
  { label: 'SUNRISE\nVILLAS', status: 'up' },
  { label: 'MESA\nVIEW', status: 'attention' },
  { label: 'PINE\nGROVE', status: 'up' },
  { label: 'VALLEY\nHOME', status: 'up' },
  { label: 'RED\nROCK', status: 'attention' },
];

const STATUS_COLOR: Record<SiteStatus, string> = {
  up: '#3dba6c',
  attention: '#e09030',
};

export default function HomesDemo() {
  const [selected, setSelected] = useState(0);
  const [pulse, setPulse] = useState(true);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let running = true;
    let id: number | undefined;

    const advance = () => {
      if (!running) return;
      setPulse(false);
      id = window.setTimeout(() => {
        setSelected((s) => (s + 1) % SITES.length);
        setPulse(true);
        id = window.setTimeout(advance, 1800);
      }, 220);
    };

    id = window.setTimeout(advance, 1200);

    const onVis = () => {
      running = !document.hidden;
      if (running) id = window.setTimeout(advance, 400);
      else if (id) window.clearTimeout(id);
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      running = false;
      if (id) window.clearTimeout(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  return (
    <div
      aria-hidden
      style={{
        width: '100%',
        height: '100%',
        background: '#0c0d0f',
        padding: '10px 8px',
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gridTemplateRows: 'repeat(2, 1fr)',
        gap: 6,
      }}
    >
      {SITES.map((site, i) => {
        const isSelected = i === selected;
        const col = STATUS_COLOR[site.status];
        return (
          <div
            key={i}
            style={{
              position: 'relative',
              background: isSelected ? 'rgba(196,122,90,0.12)' : '#141618',
              border: `1px solid ${isSelected ? '#c47a5a' : 'rgba(255,255,255,0.08)'}`,
              borderRadius: 2,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '4px 2px',
              transition: 'background 180ms ease, border-color 180ms ease',
              overflow: 'hidden',
            }}
          >
            {/* Tiny browser chrome strip */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 4,
                background: isSelected ? 'rgba(196,122,90,0.3)' : 'rgba(255,255,255,0.05)',
                borderBottom: `1px solid ${isSelected ? 'rgba(196,122,90,0.4)' : 'rgba(255,255,255,0.06)'}`,
              }}
            />
            {/* Status pulse dot */}
            <div
              style={{
                position: 'absolute',
                top: 7,
                right: 4,
                width: 4,
                height: 4,
                borderRadius: '50%',
                background: col,
                boxShadow: isSelected && pulse ? `0 0 5px ${col}` : 'none',
              }}
            />
            {/* Label */}
            <span
              style={{
                fontFamily: 'var(--font-vt323), ui-monospace, monospace',
                fontSize: 8,
                color: isSelected ? '#c47a5a' : 'rgba(200,190,185,0.5)',
                textAlign: 'center',
                lineHeight: 1.3,
                whiteSpace: 'pre',
                marginTop: 2,
                letterSpacing: '0.04em',
                transition: 'color 180ms ease',
              }}
            >
              {site.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
