'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DIVISIONS, TEAMS, REPS, divisionHref, teamHref, repHref } from '../../lib/sales-ops/roster';
import resourcesContent from '../../lib/sales-ops/resources-content.json';

const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

const INK = '#0D1023';
const SURFACE = '#171B38';
const SURFACE_HI = '#242A58';
const LINE_HI = 'rgba(255,255,255,0.14)';
const LINE = 'rgba(255,255,255,0.08)';
const TEXT = '#FFFFFF';
const SUBTLE = '#CED3E8';
const MUTED = '#8B91B5';
const SUN = '#FAD646';

// Resource guide tabs, straight from the Resources content (key + label only).
const RESOURCES: { label: string; tab: string }[] =
  (resourcesContent as { tabs: Array<{ key: string; label: string }> }).tabs.map(t => ({ label: t.label, tab: t.key }));

interface Result {
  key: string;
  kind: 'rep' | 'team' | 'region' | 'resource' | 'surface';
  label: string;
  context?: string;
  href: string;
}

const SURFACES: Result[] = [
  { key: 'surface-map', kind: 'surface', label: 'Install speed map', href: '/sales-ops/map' },
  { key: 'surface-scorecard', kind: 'surface', label: 'Scorecard', href: '/sales-ops/scorecard' },
  { key: 'surface-resources', kind: 'surface', label: 'Resource guide', href: '/sales-ops/resources' },
];

// Reps, teams and divisions all come from the master roster (lib/sales-ops/roster.ts).
// Each result lands on the matching Scorecard view: a division opens that
// division, a team opens the team, a rep opens their team with the account view up.
function buildIndex(): Result[] {
  const items: Result[] = [...SURFACES];
  for (const r of REPS) {
    items.push({ key: `rep-${r.name}`, kind: 'rep', label: r.name, context: r.team ? `${r.team} \u00b7 ${r.division}` : r.division, href: repHref(r.name) });
  }
  for (const t of TEAMS) {
    items.push({ key: `team-${t.name}`, kind: 'team', label: t.name, context: `${t.division} \u00b7 team`, href: teamHref(t.name) });
  }
  for (const d of DIVISIONS) {
    items.push({ key: `region-${d}`, kind: 'region', label: d, context: 'Division', href: divisionHref(d) });
  }
  for (const r of RESOURCES) {
    items.push({ key: `res-${r.tab}`, kind: 'resource', label: r.label, context: 'Resource guide', href: `/sales-ops/resources?tab=${r.tab}` });
  }
  return items;
}

const INDEX = buildIndex();

export default function UniversalSearch() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return INDEX
      .filter(i => i.label.toLowerCase().includes(q) || i.context?.toLowerCase().includes(q))
      .slice(0, 10);
  }, [query]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => { setCursor(0); }, [query]);

  function go(r: Result) {
    router.push(r.href);
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => Math.min(c + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)); }
    else if (e.key === 'Enter' && results[cursor]) { e.preventDefault(); go(results[cursor]); }
    else if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur(); }
  }

  return (
    <div ref={containerRef} style={{ position: 'relative', flex: 1, maxWidth: 480 }}>
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search reps, teams, resources"
        style={{
          width: '100%',
          padding: '10px 42px 10px 38px',
          background: SURFACE,
          color: TEXT,
          border: `1px solid ${LINE_HI}`,
          borderRadius: 999,
          outline: 'none',
          fontFamily: SANS,
          fontSize: 13,
          boxSizing: 'border-box',
        }}
      />
      <svg
        aria-hidden
        width="15" height="15" viewBox="0 0 24 24" fill="none"
        style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
      >
        <circle cx="11" cy="11" r="7" stroke={MUTED} strokeWidth="2" />
        <path d="M21 21l-4.5-4.5" stroke={MUTED} strokeWidth="2" strokeLinecap="round" />
      </svg>
      {!query && (
        <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', fontFamily: MONO, fontSize: 10, color: MUTED, letterSpacing: '0.14em', pointerEvents: 'none' }}>
          {'\u2318K'}
        </span>
      )}

      {open && results.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            left: 0,
            right: 0,
            background: SURFACE,
            border: `1px solid ${LINE_HI}`,
            borderRadius: 10,
            boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
            zIndex: 60,
            overflow: 'hidden',
          }}
        >
          {results.map((r, i) => {
            const active = i === cursor;
            return (
              <button
                key={r.key}
                onMouseEnter={() => setCursor(i)}
                onClick={() => go(r)}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '80px 1fr auto',
                  gap: 14,
                  width: '100%',
                  padding: '12px 14px',
                  textAlign: 'left',
                  background: active ? SURFACE_HI : 'transparent',
                  color: TEXT,
                  border: 0,
                  borderTop: i === 0 ? 0 : `1px solid ${LINE}`,
                  cursor: 'pointer',
                  fontFamily: SANS,
                }}
              >
                <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.22em', color: SUN, textTransform: 'uppercase' }}>
                  {r.kind === 'region' ? 'division' : r.kind}
                </span>
                <span style={{ fontFamily: DISPLAY, fontSize: 14, color: TEXT, letterSpacing: '0.02em', textTransform: 'uppercase' }}>{r.label}</span>
                {r.context && (
                  <span style={{ fontFamily: MONO, fontSize: 11, color: MUTED, letterSpacing: '0.08em' }}>{r.context}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {open && query.trim() && results.length === 0 && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            left: 0,
            right: 0,
            background: SURFACE,
            border: `1px solid ${LINE_HI}`,
            borderRadius: 10,
            padding: '16px 18px',
            fontFamily: SANS,
            fontSize: 12,
            color: MUTED,
            zIndex: 60,
          }}
        >
          No matches for &ldquo;{query}&rdquo;.
        </div>
      )}
    </div>
  );
}
