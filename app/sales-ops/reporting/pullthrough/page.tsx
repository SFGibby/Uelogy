// /sales-ops/reporting/pullthrough -- closer pullthrough on 2026 signed deals.
// Data: lib/sales-ops/closer-pullthrough.json (WIN export, rep-level counts only).
// Server-rendered from the URL like the other Reporting tabs.

import Link from 'next/link';
import { BBCard, BBTable } from '../../../../components/sales-ops/reporting/primitives';
import { Head, Tile, grid } from '../../../../components/sales-ops/reporting/page-bits';
import { FilterRow, ParamButton } from '../../../../components/sales-ops/reporting/WindowBar';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';
import { PT_ASOF, PT_CHANNELS, repRows, monthRows } from '../../../../lib/sales-ops/closer-pullthrough';
import type { Channel, RepRow } from '../../../../lib/sales-ops/closer-pullthrough';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ ch?: string; min?: string; sort?: string; rows?: string; q?: string }>;
}

const MINS = [0, 5, 10, 25];
const SORTS: Record<string, { label: string; key: (r: RepRow) => number | string }> = {
  signed: { label: 'Signed', key: r => r.signed },
  pt: { label: 'Pullthrough', key: r => r.pt },
  installed: { label: 'Installs', key: r => r.installed },
  active: { label: 'Active', key: r => r.active },
  last: { label: 'Last sold', key: r => r.last },
};
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const n = (v: number) => v.toLocaleString('en-US');
const md = (iso: string) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '–');
const monthName = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC', ...(ym.startsWith('2026') ? {} : { year: 'numeric' }) });
const chName = (c: string) => (c === 'SolRite' ? 'Solrite' : c);

function PtBar({ v }: { v: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
      {pct(v)}
      <span style={{ width: 56, height: 6, background: BIGBOARD.line, borderRadius: 3, overflow: 'hidden', display: 'inline-block' }}>
        <span style={{ display: 'block', height: '100%', width: `${Math.round(v * 100)}%`, background: BIGBOARD.accent }} />
      </span>
    </span>
  );
}

export default async function PullthroughPage({ searchParams }: PageProps) {
  const p = await searchParams;
  const ch: Channel | 'all' = (PT_CHANNELS as string[]).includes(p.ch ?? '') ? (p.ch as Channel) : 'all';
  const min = MINS.includes(Number(p.min)) ? Number(p.min) : 0;
  const sort = p.sort && SORTS[p.sort] ? p.sort : 'signed';
  const showAll = p.rows === 'all';

  const all = repRows(ch);
  const reps = all.filter(r => r.signed >= min);
  const t = reps.reduce((a, r) => ({ s: a.s + r.signed, i: a.i + r.installed, a: a.a + r.active, c: a.c + r.cancelled }), { s: 0, i: 0, a: 0, c: 0 });
  const key = SORTS[sort].key;
  const sorted = [...reps].sort((a, b) => (key(a) === key(b) ? a.rep.localeCompare(b.rep) : key(a) < key(b) ? 1 : -1));
  const shown = showAll ? sorted : sorted.slice(0, 50);
  const months = monthRows(ch);

  const href = (over: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const merged: Record<string, string | undefined> = { ch: ch === 'all' ? undefined : ch, min: min ? String(min) : undefined, sort: sort === 'signed' ? undefined : sort, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, v);
    const s = q.toString();
    return `/sales-ops/reporting/pullthrough${s ? `?${s}` : ''}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontFamily: BIGBOARD.fontSans }}>
      <div style={{ background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: BIGBOARD.radiusCard, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <FilterRow title="Channel">
          <ParamButton param="ch" value={null} active={ch === 'all'}>All</ParamButton>
          {PT_CHANNELS.map(c => <ParamButton key={c} param="ch" value={c} active={ch === c}>{chName(c)}</ParamButton>)}
        </FilterRow>
        <FilterRow title="Min signed">
          {MINS.map(m => <ParamButton key={m} param="min" value={m ? String(m) : null} active={min === m}>{m ? `${m}+` : 'Any'}</ParamButton>)}
        </FilterRow>
      </div>

      <div>
        <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>Closer pullthrough</div>
        <div style={{ fontSize: 13, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
          Contracts signed in 2026{ch !== 'all' ? `, ${chName(ch)}` : ''}. Pullthrough is installed in 2026 divided by signed in 2026. Data as of {md(PT_ASOF)}.
        </div>
      </div>

      <div style={grid(150)}>
        <Tile label="Closers" value={n(reps.length)} sub={min ? `${n(all.length - reps.length)} under ${min} signed hidden` : undefined} />
        <Tile label="Signed" value={n(t.s)} help="Deals with a contract signed in 2026. Cancels stay in." />
        <Tile label="Installs" value={n(t.i)} help="Install complete in 2026 with no cancel. Scheduled installs don't count." />
        <Tile label="Pullthrough" value={t.s ? pct(t.i / t.s) : '–'} help="Installs divided by signed." />
        <Tile label="Active, not installed" value={n(t.a)} help="Live deals with no install yet, scheduled ones included." />
        <Tile label="Cancelled" value={n(t.c)} sub={t.s ? `${pct(t.c / t.s)} of signed` : undefined} />
      </div>

      <BBCard title={<Head label="By month signed" help="Each month's deals and where they are now. Recent months are low because those deals haven't had time to install." />} noPad>
        <BBTable
          compact
          headers={[{ label: 'Signed in' }, { label: 'Signed' }, { label: 'Installed' }, { label: 'Active' }, { label: 'Cancelled' }, { label: 'Pullthrough' }]}
          rows={months.map(m => ({ cells: [monthName(m.month), n(m.signed), n(m.installed), n(m.active), n(m.cancelled), <PtBar key="p" v={m.pt} />] }))}
        />
      </BBCard>

      <BBCard
        title={<Head label="Closers" help="Reps are grouped by name across Direct, 3rd Party and Solrite. States are the two each rep sold in most recently." />}
        titleRight={
          <span style={{ display: 'inline-flex', gap: 10, fontSize: 12 }}>
            {Object.entries(SORTS).map(([k, s]) => (
              <Link key={k} href={href({ sort: k === 'signed' ? undefined : k })} style={{ color: sort === k ? BIGBOARD.ink : BIGBOARD.inkSubtle, fontWeight: sort === k ? 700 : 500, textDecoration: 'none' }}>{s.label}</Link>
            ))}
          </span>
        }
        noPad
      >
        <BBTable
          compact
          headers={[{ label: 'Rep' }, { label: 'Team', align: 'left' }, { label: 'Signed' }, { label: 'Installs' }, { label: 'Pullthrough' }, { label: 'Active' }, { label: 'Cancelled' }, { label: 'Last sold' }, { label: 'States', align: 'left' }]}
          rows={shown.map(r => ({
            cells: [
              <span key="r" style={{ fontWeight: 600 }}>{r.rep}</span>,
              r.team || '–', n(r.signed), n(r.installed), <PtBar key="p" v={r.pt} />, n(r.active), n(r.cancelled), md(r.last),
              <span key="s" title={r.moreStates.length ? `Also sold in ${r.moreStates.join(', ')}` : undefined}>
                {r.states.join(', ')}{r.moreStates.length ? <span style={{ color: BIGBOARD.inkSubtle }}> +{r.moreStates.length}</span> : null}
              </span>,
            ],
          }))}
        />
        {!showAll && sorted.length > shown.length && (
          <div style={{ padding: '12px 16px', borderTop: `1px solid ${BIGBOARD.line}` }}>
            <Link href={href({ rows: 'all' })} style={{ fontSize: 12, fontWeight: 700, color: BIGBOARD.accent, textDecoration: 'none' }}>Show all {n(sorted.length)}</Link>
          </div>
        )}
      </BBCard>

      <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>
        Source: WIN bookings (Direct, 3rd Party, Solrite) as of {md(PT_ASOF)}. Solrite deals are dated by entry date. HVAC and deals with no rep are left out.
      </div>
    </div>
  );
}
