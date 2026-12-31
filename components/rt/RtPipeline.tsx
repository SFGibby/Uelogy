'use client';

// RT Management pipeline: every project in Peak's portal sorted into four buckets,
// counted and summed by kW, for all projects or just the December blitz.

import { useMemo, useState } from 'react';
import type { Bucket, PipelineProject, PipelineSnapshot } from '../../lib/rt/pipeline';
import { RT } from './theme';

const BUCKETS: { id: Bucket; label: string; color: string; tint: string; blurb: string }[] = [
  { id: 'funded', label: 'Funded', color: RT.signed, tint: '#E7F0E9', blurb: 'Installed, install funding approved' },
  { id: 'installed', label: 'Installed, not funded', color: '#5B7F3A', tint: '#EEF3E6', blurb: 'On the roof, funding not approved yet' },
  { id: 'scheduled', label: 'Install date set', color: RT.pen, tint: RT.penSoft, blurb: 'Peak has a crew date' },
  { id: 'stuck', label: 'Stuck', color: RT.waiting, tint: '#FBF4E6', blurb: 'In progress, no install date' },
  { id: 'cancelled', label: 'Cancelled', color: RT.declined, tint: '#F7E9E9', blurb: 'Dead in Peak' },
];
const BY_ID = Object.fromEntries(BUCKETS.map(b => [b.id, b])) as Record<Bucket, (typeof BUCKETS)[number]>;

type Scope = 'all' | 'blitz';

const kw = (n: number) => `${n.toLocaleString('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} kW`;
const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
function day(iso: string | null): string {
  if (!iso) return '';
  return new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function keyDate(p: PipelineProject): { label: string; iso: string | null } {
  if (p.bucket === 'funded') return p.ptoFunded ? { label: 'PTO funded', iso: p.ptoFunded } : { label: 'Install funded', iso: p.installFunded ?? p.installDone };
  if (p.bucket === 'installed') return p.fundingRejected ? { label: 'Funding rejected', iso: p.fundingRejected } : { label: 'Installed', iso: p.installDone };
  if (p.bucket === 'scheduled') return { label: 'Install', iso: p.installSched };
  if (p.bucket === 'cancelled') return { label: 'Cancelled', iso: p.cancelled };
  return { label: 'Signed', iso: p.signed };
}

function sum(ps: PipelineProject[]) {
  return ps.reduce((a, p) => a + p.kw, 0);
}

const TH: React.CSSProperties = { textAlign: 'left', fontSize: 12, fontWeight: 600, color: RT.body, padding: '8px 10px', borderBottom: `1px solid ${RT.ink}`, whiteSpace: 'nowrap' };
const TD: React.CSSProperties = { fontSize: 13.5, padding: '10px', borderBottom: `1px solid ${RT.rule}`, color: RT.ink, verticalAlign: 'top' };

export default function RtPipeline({ snap }: { snap: PipelineSnapshot }) {
  const [scope, setScope] = useState<Scope>('all');
  const [open, setOpen] = useState<Bucket>('stuck');

  const projects = useMemo(() => snap.projects.filter(p => scope === 'all' || p.blitz), [snap, scope]);
  const total = projects.length;
  const totalKw = sum(projects);
  const groups = useMemo(() => {
    const g: Record<Bucket, PipelineProject[]> = { funded: [], installed: [], scheduled: [], stuck: [], cancelled: [] };
    for (const p of projects) g[p.bucket].push(p);
    return g;
  }, [projects]);
  const alive = total - groups.cancelled.length;
  const aliveKw = totalKw - sum(groups.cancelled);
  const rate = snap.ratePerKw ?? 0;
  const pay = (k: number) => usd(k * rate);
  const fundedKw = sum(groups.funded);
  const heldKw = sum(groups.installed);
  const inPlayKw = sum(groups.scheduled) + sum(groups.stuck);

  const byPe = useMemo(() => new Map(snap.projects.map(p => [p.pe, p])), [snap]);
  const moves = snap.moves.filter(m => scope === 'all' || byPe.get(m.pe)?.blitz);

  const rows = [...groups[open]].sort((a, b) => {
    const da = keyDate(a).iso ?? '', db = keyDate(b).iso ?? '';
    return open === 'scheduled' ? da.localeCompare(db) : db.localeCompare(da);
  });

  return (
    <section style={{ marginTop: 36 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontFamily: RT.serif, fontSize: 24, fontWeight: 600, margin: 0, color: RT.ink }}>Pipeline</h2>
          <p style={{ fontSize: 14, color: RT.body, margin: '4px 0 0' }}>
            {total} projects, {kw(totalKw)}. {alive} still alive ({kw(aliveKw)}). From {snap.source}, as of {day(snap.asOf)}.
          </p>
          {rate > 0 && (
            <p style={{ fontSize: 14, color: RT.body, margin: '6px 0 0' }}>
              At ${rate}/kW: <b style={{ color: RT.signed }}>{pay(fundedKw)}</b> funded
              {heldKw > 0 && <>{' + '}<b style={{ color: BY_ID.installed.color }}>{pay(heldKw)}</b> installed, waiting on funding</>}
              {' + '}<b style={{ color: RT.pen }}>{pay(inPlayKw)}</b> not installed yet
              {' = '}<b style={{ color: RT.ink }}>{pay(aliveKw)}</b>.
              {' '}<span style={{ color: RT.declined }}>{pay(sum(groups.cancelled))} lost to cancels.</span>
            </p>
          )}
        </div>
        <div role="radiogroup" aria-label="Which projects" style={{ display: 'inline-flex', border: `1px solid ${RT.rule}`, borderRadius: 6, background: RT.sheet, padding: 3 }}>
          {([['all', 'All projects'], ['blitz', 'December blitz']] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={scope === id}
              onClick={() => setScope(id)}
              style={{ fontSize: 13.5, fontWeight: 600, padding: '7px 14px', border: 'none', borderRadius: 4, cursor: 'pointer', background: scope === id ? RT.ink : 'transparent', color: scope === id ? '#fff' : RT.body, transition: 'background 160ms, color 160ms' }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* kW split: one bar, each bucket's share of the kW */}
      <div aria-hidden style={{ display: 'flex', height: 10, borderRadius: 5, overflow: 'hidden', margin: '20px 0 14px', background: RT.rule }}>
        {BUCKETS.map(b => {
          const share = totalKw ? sum(groups[b.id]) / totalKw : 0;
          return <div key={b.id} style={{ width: `${share * 100}%`, background: b.color, opacity: b.id === 'cancelled' ? 0.45 : 1, transition: 'width 420ms cubic-bezier(.2,.8,.2,1)' }} />;
        })}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        {BUCKETS.map(b => {
          const ps = groups[b.id];
          const subs = new Map<string, { n: number; kw: number }>();
          for (const p of ps) {
            const s = subs.get(p.why) ?? { n: 0, kw: 0 };
            s.n += 1; s.kw += p.kw;
            subs.set(p.why, s);
          }
          const active = open === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setOpen(b.id)}
              aria-pressed={active}
              style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', textAlign: 'left', cursor: 'pointer', background: RT.sheet, border: `1px solid ${active ? b.color : RT.rule}`, boxShadow: active ? `inset 0 3px 0 ${b.color}` : 'none', borderRadius: 6, padding: '14px 16px 12px', font: 'inherit', color: RT.ink, transition: 'border-color 160ms, box-shadow 160ms' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span aria-hidden style={{ width: 8, height: 8, borderRadius: 4, background: b.color }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: b.color }}>{b.label}</span>
                <span style={{ marginLeft: 'auto', fontSize: 12, color: RT.muted, fontVariantNumeric: 'tabular-nums' }}>{total ? Math.round((ps.length / total) * 100) : 0}%</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, margin: '6px 0 2px' }}>
                <span style={{ fontFamily: RT.serif, fontSize: 34, fontWeight: 600, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{ps.length}</span>
                <span style={{ fontSize: 15, fontWeight: 600, color: RT.body, fontVariantNumeric: 'tabular-nums' }}>{kw(sum(ps))}</span>
              </div>
              {rate > 0 && (
                <div style={{ fontSize: 15, fontWeight: 600, color: b.id === 'cancelled' ? RT.muted : b.color, fontVariantNumeric: 'tabular-nums', textDecoration: b.id === 'cancelled' ? 'line-through' : 'none' }}>{pay(sum(ps))}</div>
              )}
              <div style={{ fontSize: 12, color: RT.muted, marginBottom: 8 }}>{b.blurb}</div>
              <ul style={{ listStyle: 'none', margin: 0, padding: '8px 0 0', width: '100%', borderTop: `1px solid ${RT.rule}` }}>
                {[...subs.entries()].sort((x, y) => y[1].n - x[1].n).map(([why, s]) => (
                  <li key={why} style={{ display: 'flex', gap: 8, fontSize: 12.5, color: RT.body, padding: '2px 0' }}>
                    <span style={{ flex: 1 }}>{why}</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums', color: RT.ink }}>{s.n}</span>
                    <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 58, textAlign: 'right' }}>{kw(s.kw)}</span>
                  </li>
                ))}
                {ps.length === 0 && <li style={{ fontSize: 12.5, color: RT.muted }}>None</li>}
              </ul>
            </button>
          );
        })}
      </div>

      {snap.prevAsOf && moves.length > 0 && (
        <div style={{ marginTop: 14, background: RT.sheet, border: `1px solid ${RT.rule}`, borderRadius: 6, padding: '12px 16px' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: RT.ink, marginBottom: 6 }}>Moved since {day(snap.prevAsOf)}</div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '4px 20px' }}>
            {moves.map(m => {
              const p = byPe.get(m.pe);
              if (!p) return null;
              return (
                <li key={m.pe} style={{ fontSize: 13, color: RT.body }}>
                  <span style={{ color: RT.ink, fontWeight: 500 }}>{p.name}</span>{' '}
                  <span style={{ color: m.from ? BY_ID[m.from].color : RT.muted }}>{m.from ? BY_ID[m.from].label : 'New'}</span>
                  {' → '}
                  <span style={{ color: BY_ID[m.to].color, fontWeight: 600 }}>{BY_ID[m.to].label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div style={{ marginTop: 18, background: RT.sheet, border: `1px solid ${RT.rule}`, borderRadius: 6, overflowX: 'auto' }}>
        <div style={{ padding: '12px 14px 4px', fontSize: 14, fontWeight: 600, color: BY_ID[open].color }}>
          {BY_ID[open].label}: {rows.length} {rows.length === 1 ? 'account' : 'accounts'}, {kw(sum(rows))}{rate > 0 ? `, ${pay(sum(rows))}` : ''}
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
          <thead>
            <tr>
              <th style={TH}>Homeowner</th>
              <th style={TH}>Rep</th>
              <th style={{ ...TH, textAlign: 'right' }}>kW</th>
              {rate > 0 && <th style={{ ...TH, textAlign: 'right' }}>Pay</th>}
              <th style={{ ...TH, textAlign: 'right' }}>Batt.</th>
              <th style={TH}>Date</th>
              <th style={TH}>Where it stands</th>
              <th style={TH}>Latest note</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(p => {
              const k = keyDate(p);
              return (
                <tr key={p.pe}>
                  <td style={{ ...TD, fontWeight: 500, whiteSpace: 'nowrap' }}>
                    {p.name}
                    {p.blitz && scope === 'all' && <span style={{ marginLeft: 6, fontSize: 10.5, fontWeight: 600, color: RT.pen, background: RT.penSoft, borderRadius: 3, padding: '1px 5px', verticalAlign: 1 }}>Blitz</span>}
                    <div style={{ fontSize: 11.5, color: RT.muted, fontWeight: 400 }}>{p.pe} · {p.source}</div>
                  </td>
                  <td style={{ ...TD, color: RT.body }}>{p.rep}</td>
                  <td style={{ ...TD, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{p.kw ? p.kw.toFixed(2) : '—'}</td>
                  {rate > 0 && <td style={{ ...TD, textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: p.bucket === 'cancelled' ? RT.muted : RT.ink }}>{p.kw ? pay(p.kw) : '—'}</td>}
                  <td style={{ ...TD, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: RT.body }}>{p.batteries || '—'}</td>
                  <td style={{ ...TD, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                    {k.iso ? <>{day(k.iso)}<div style={{ fontSize: 11.5, color: RT.muted }}>{k.label}</div></> : '—'}
                  </td>
                  <td style={{ ...TD, color: RT.body }}>
                    <span style={{ color: RT.ink }}>{p.why}</span>
                    {p.status && p.status !== p.why && <div style={{ fontSize: 11.5, color: RT.muted }}>{p.status}</div>}
                  </td>
                  <td style={{ ...TD, fontSize: 12.5, color: RT.body, maxWidth: 300 }}>{p.note || ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
