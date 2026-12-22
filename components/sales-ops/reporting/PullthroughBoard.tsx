'use client';

// Top box of the Pullthrough tab: KPIs, min-signed stepper, search and the closer
// table with click-to-sort headers. All in the browser so typing feels instant.
// Min signed is remembered on this computer (localStorage), like WIN's Lock.
// Inactive reps are hidden unless "Show inactive reps" is ticked.

import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { RepRow } from '../../../lib/sales-ops/closer-pullthrough';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { Tile, grid } from './page-bits';

type Key = 'rep' | 'team' | 'signed' | 'installed' | 'pt' | 'active' | 'cancelled' | 'last' | 'states';
const COLS: Array<{ k: Key; label: string; num?: boolean }> = [
  { k: 'rep', label: 'Rep' }, { k: 'team', label: 'Team' },
  { k: 'signed', label: 'Signed', num: true }, { k: 'installed', label: 'Installs', num: true },
  { k: 'pt', label: 'Pullthrough', num: true }, { k: 'active', label: 'Active', num: true },
  { k: 'cancelled', label: 'Cancelled', num: true }, { k: 'last', label: 'Last sold', num: true },
  { k: 'states', label: 'States' },
];
const TEXT_KEYS: Key[] = ['rep', 'team', 'states'];
const LS = 'pt26_min_v2'; // v2: default moved to 50, so old saved 0s don't stick
const DEFAULT_MIN = 50;
const n = (v: number) => v.toLocaleString('en-US');
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const md = (iso: string) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '–');

export default function PullthroughBoard({ reps, header }: { reps: RepRow[]; header: ReactNode }) {
  const [min, setMin] = useState(DEFAULT_MIN);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: 'signed', dir: -1 });
  const [all, setAll] = useState(false);
  const [inactive, setInactive] = useState(false);
  const inactiveCount = useMemo(() => reps.filter(r => !r.current && r.signed >= min).length, [reps, min]);

  useEffect(() => { const m = parseInt(localStorage.getItem(LS) ?? '', 10); if (m >= 0) setMin(m); }, []);
  const changeMin = (v: number) => {
    const m = Math.max(0, Math.floor(Number.isFinite(v) ? v : 0));
    setMin(m);
    try { m === DEFAULT_MIN ? localStorage.removeItem(LS) : localStorage.setItem(LS, String(m)); } catch { /* private mode */ }
  };

  const kept = useMemo(() => reps.filter(r => r.signed >= min && (inactive || r.current)), [reps, min, inactive]);
  const t = kept.reduce((a, r) => ({ s: a.s + r.signed, i: a.i + r.installed, a: a.a + r.active, c: a.c + r.cancelled }), { s: 0, i: 0, a: 0, c: 0 });

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const f = needle ? kept.filter(r => `${r.rep} ${r.team} ${r.states.join(' ')} ${r.moreStates.join(' ')}`.toLowerCase().includes(needle)) : kept;
    const val = (r: RepRow) => (sort.k === 'states' ? r.states.join(',') : r[sort.k]);
    return [...f].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === y) return a.rep.localeCompare(b.rep);
      if (x === '' ) return 1;
      if (y === '') return -1;
      return (x < y ? -1 : 1) * sort.dir;
    });
  }, [kept, q, sort]);
  const shown = all ? rows : rows.slice(0, 50);

  const clickSort = (k: Key) =>
    setSort(s => (s.k === k ? { k, dir: (s.dir * -1) as 1 | -1 } : { k, dir: TEXT_KEYS.includes(k) ? 1 : -1 }));

  const th = { padding: '10px 12px', fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase' as const, color: BIGBOARD.inkSubtle, borderBottom: `1px solid ${BIGBOARD.lineHi}`, cursor: 'pointer', userSelect: 'none' as const, whiteSpace: 'nowrap' as const, background: BIGBOARD.surface, position: 'sticky' as const, top: 0 };
  const td = { padding: '8px 12px', fontSize: 13, borderBottom: `1px solid ${BIGBOARD.line}`, whiteSpace: 'nowrap' as const };
  const input = { height: 30, border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: 6, padding: '0 8px', fontSize: 13, fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink, background: BIGBOARD.surface };

  return (
    <div style={{ background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: BIGBOARD.radiusCard, overflow: 'hidden' }}>
      <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 14, borderBottom: `1px solid ${BIGBOARD.line}` }}>
        {header}
        <div style={grid(140)}>
          <Tile
            label="Closers"
            value={n(kept.length)}
            sub={[!inactive && inactiveCount ? `${n(inactiveCount)} inactive hidden` : '', min ? `under ${min} signed hidden` : ''].filter(Boolean).join(', ') || undefined}
            help="Active = active in Enzy (knocked or sat an appointment in the last 30 days), or booked a deal in the last 60 days and not deactivated in Enzy. Tick Show inactive reps to see everyone."
          />
          <Tile label="Signed" value={n(t.s)} help="Deals with a contract signed in 2026. Cancels stay in." />
          <Tile label="Installs" value={n(t.i)} help="Install complete in 2026 with no cancel. Scheduled installs don't count." />
          <Tile label="Pullthrough" value={t.s ? pct(t.i / t.s) : '–'} help="Installs divided by signed." />
          <Tile label="Active, not installed" value={n(t.a)} help="Live deals with no install yet, scheduled ones included." />
          <Tile label="Cancelled" value={n(t.c)} sub={t.s ? `${pct(t.c / t.s)} of signed` : undefined} />
        </div>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, color: BIGBOARD.inkSubtle }}>
            Min signed
            <input type="number" min={0} step={1} value={min} onChange={e => changeMin(e.target.valueAsNumber)} style={{ ...input, width: 72 }} aria-label="Minimum signed deals" />
          </label>
          <input type="search" placeholder="Search rep, team or state" value={q} onChange={e => setQ(e.target.value)} style={{ ...input, width: 240 }} />
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, color: BIGBOARD.inkSubtle, cursor: 'pointer' }}>
            <input type="checkbox" checked={inactive} onChange={e => setInactive(e.target.checked)} style={{ accentColor: BIGBOARD.accent }} />
            Show inactive reps{inactiveCount ? ` (${n(inactiveCount)})` : ''}
          </label>
          <span style={{ fontSize: 12, color: BIGBOARD.inkSubtle, marginLeft: 'auto' }}>{n(rows.length)} closers. Click a column to sort.</span>
        </div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>
          <thead>
            <tr>
              {COLS.map(c => (
                <th key={c.k} onClick={() => clickSort(c.k)} style={{ ...th, textAlign: c.num ? 'right' : 'left', color: sort.k === c.k ? BIGBOARD.ink : th.color }} aria-sort={sort.k === c.k ? (sort.dir < 0 ? 'descending' : 'ascending') : undefined}>
                  {c.label}{sort.k === c.k ? (sort.dir < 0 ? ' ▾' : ' ▴') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.rep}>
                <td style={{ ...td, fontWeight: 600, color: r.current ? BIGBOARD.ink : BIGBOARD.inkSubtle }}>
                  {r.rep}
                  {!r.current && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', color: BIGBOARD.inkSubtle }}>INACTIVE</span>}
                </td>
                <td style={{ ...td, color: BIGBOARD.inkSubtle }}>{r.team || '–'}</td>
                <td style={{ ...td, textAlign: 'right' }}>{n(r.signed)}</td>
                <td style={{ ...td, textAlign: 'right' }}>{n(r.installed)}</td>
                <td style={{ ...td, textAlign: 'right' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    {pct(r.pt)}
                    <span style={{ width: 56, height: 6, background: BIGBOARD.line, borderRadius: 3, overflow: 'hidden', display: 'inline-block' }}>
                      <span style={{ display: 'block', height: '100%', width: `${Math.round(r.pt * 100)}%`, background: BIGBOARD.accent }} />
                    </span>
                  </span>
                </td>
                <td style={{ ...td, textAlign: 'right' }}>{n(r.active)}</td>
                <td style={{ ...td, textAlign: 'right' }}>{n(r.cancelled)}</td>
                <td style={{ ...td, textAlign: 'right' }}>{md(r.last)}</td>
                <td style={td} title={r.moreStates.length ? `Also sold in ${r.moreStates.join(', ')}` : undefined}>
                  {r.states.join(', ')}{r.moreStates.length ? <span style={{ color: BIGBOARD.inkSubtle }}> +{r.moreStates.length}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > shown.length && (
        <button onClick={() => setAll(true)} style={{ width: '100%', padding: 12, border: 'none', borderTop: `1px solid ${BIGBOARD.line}`, background: BIGBOARD.surface, color: BIGBOARD.accent, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: BIGBOARD.fontSans }}>
          Show all {n(rows.length)}
        </button>
      )}
    </div>
  );
}
