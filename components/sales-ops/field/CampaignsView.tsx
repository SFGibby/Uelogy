'use client';

// Plot / Campaigns
// A campaign is a territory, a pool of leads and the people working it.
// Every count here is computed from shared entries: homes on the map inside
// its territory, leads tagged to it, visits booked for it.
// Layout: one table row per campaign (results and cost per result), with the
// lead pipeline as a thin bar. Clicking a row opens its settings underneath:
// name, spend, visits per hour, team and notes. Phones get one card each.

import React, { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import { newId, useField } from './FieldStore';
import { Hint, Mono, SectionHeader, Select, inputStyle } from './ui';
import { allUsers } from '../../../lib/sales-ops/field/mock-data';
import { money, moneyShort } from '../../../lib/sales-ops/field/labels';
import { bounds, inRing } from '../../../lib/sales-ops/field/geo';
import type { Campaign, CallLog, FieldState } from '../../../lib/sales-ops/field/types';
import { useIsNarrow } from '../useBreakpoint';

const BUCKETS = [
  { key: 'fresh', label: 'Not called', color: '#7F9CFF' },
  { key: 'working', label: 'Working', color: '#2DD4BF' },
  { key: 'callback', label: 'Callback', color: '#FFD54F' },
  { key: 'booked', label: 'Booked', color: '#B39DFF' },
  { key: 'out', label: 'Out', color: '#5C628A' },
  { key: 'dnc', label: 'Do not call', color: '#FF5E7A' },
] as const;
type Bucket = (typeof BUCKETS)[number]['key'];

const SAT = ['sitting', 'report_due', 'signed', 'no_sale'];

function campaignNumbers(c: Campaign, s: FieldState, latest: Map<string, CallLog>, knocked: Set<string>) {
  const homes = s.homes.filter(h => h.campaignId === c.id || (c.area && inRing([h.lng, h.lat], c.area)));
  const leads = s.leads.filter(l => l.campaignId === c.id);
  const inv: Record<Bucket, number> = { fresh: 0, working: 0, callback: 0, booked: 0, out: 0, dnc: 0 };
  for (const l of leads) {
    const o = latest.get(l.id)?.outcome;
    if (l.dnc) inv.dnc++;
    else if (!o) inv.fresh++;
    else if (o === 'booked') inv.booked++;
    else if (o === 'callback') inv.callback++;
    else if (o === 'not_interested' || o === 'bad_number' || o === 'do_not_contact') inv.out++;
    else inv.working++;
  }
  const visits = s.appointments.filter(a => a.campaignId === c.id && a.state !== 'canceled');
  return {
    homes: homes.length,
    knocked: homes.filter(h => knocked.has(h.id)).length,
    addedByReps: homes.filter(h => h.addedBy).length,
    leads: leads.length,
    inv,
    visits: visits.length,
    upcoming: visits.filter(a => ['open', 'booked', 'confirmed'].includes(a.state)).length,
    sat: visits.filter(a => SAT.includes(a.state)).length,
    signed: visits.filter(a => a.state === 'signed').length,
  };
}

const per = (spend: number, n: number) => (spend > 0 && n > 0 ? money(spend / n) : '–');

// Territory outline drawn to scale, with homes as dots.
function Outline({ c, s, size = 40 }: { c: Campaign; s: FieldState; size?: number }) {
  const ring = c.area ?? [];
  const b = bounds(ring);
  if (!b) return <div title="No territory drawn" style={{ width: size, height: size, border: `1px dashed ${FIELD.lineHi}`, flexShrink: 0 }} />;
  const [[w, so], [e, n]] = b;
  const span = Math.max(e - w, (n - so) * 1.2) || 1;
  const pad = 4;
  const x = (lng: number) => pad + ((lng - w) / span) * (size - pad * 2);
  const y = (lat: number) => size - pad - ((lat - so) / span) * (size - pad * 2) * 1.2;
  const homes = s.homes.filter(h => inRing([h.lng, h.lat], ring));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden style={{ flexShrink: 0, background: '#11152D' }}>
      <polygon points={ring.map(([lng, lat]) => `${x(lng)},${y(lat)}`).join(' ')} fill="rgba(250,214,70,0.14)" stroke={FIELD.accent} strokeWidth={1.2} />
      {homes.map(h => <circle key={h.id} cx={x(h.lng)} cy={y(h.lat)} r={0.9} fill={FIELD.inkBody} />)}
    </svg>
  );
}

function Num({ v, label }: { v: string | number; label: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: FIELD.fontMono, fontSize: 20, fontWeight: 700, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{v}</div>
      <div style={{ fontSize: 11, color: FIELD.inkSubtle, whiteSpace: 'nowrap', marginTop: 2 }}>{label}</div>
    </div>
  );
}

type Numbers = ReturnType<typeof campaignNumbers>;

// Lead pipeline as one thin stacked bar; the legend shows on hover (title).
function PipelineBar({ n, width = '100%' }: { n: Numbers; width?: number | string }) {
  const total = Object.values(n.inv).reduce((a, b) => a + b, 0);
  if (!total) return <div style={{ width, height: 4, background: FIELD.surfaceSub }} />;
  return (
    <div style={{ display: 'flex', width, height: 4, overflow: 'hidden', background: FIELD.surfaceSub }}>
      {BUCKETS.map(b => n.inv[b.key] > 0 && (
        <div key={b.key} title={`${b.label}: ${n.inv[b.key]}`} style={{ width: `${(n.inv[b.key] / total) * 100}%`, background: b.color }} />
      ))}
    </div>
  );
}

function PipelineLegend({ n }: { n: Numbers }) {
  return (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      {BUCKETS.map(b => (
        <span key={b.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: n.inv[b.key] ? FIELD.inkBody : FIELD.inkMuted }}>
          <span style={{ width: 7, height: 7, background: b.color, opacity: n.inv[b.key] ? 1 : 0.35 }} /><Mono>{n.inv[b.key]}</Mono> {b.label.toLowerCase()}
        </span>
      ))}
    </div>
  );
}

const TH: React.CSSProperties = {
  textAlign: 'right', padding: '0 12px 8px', fontSize: 11, fontWeight: 500, color: FIELD.inkSubtle,
  letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', borderBottom: `1px solid ${FIELD.lineHi}`,
};
const TD: React.CSSProperties = {
  textAlign: 'right', padding: '12px 12px', fontFamily: FIELD.fontMono, fontSize: 14, color: FIELD.ink,
  whiteSpace: 'nowrap', borderBottom: `1px solid ${FIELD.line}`, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle',
};
const fieldLabel: React.CSSProperties = { fontSize: 11, color: FIELD.inkSubtle, display: 'block', marginBottom: 4, letterSpacing: '0.02em' };

function Settings({ c, n, patch }: { c: Campaign; n: Numbers; patch: (p: Partial<Campaign>) => void }) {
  const team = c.teamIds.map(id => allUsers().find(u => u.id === id)).filter(Boolean);
  const others = allUsers().filter(u => !c.teamIds.includes(u.id));
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '18px 28px', padding: '16px 0 4px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label>
          <span style={fieldLabel}>Name</span>
          <input value={c.name} maxLength={80} onChange={e => patch({ name: e.target.value })} style={{ ...inputStyle, borderRadius: 2, fontSize: 14, padding: '6px 10px', width: '100%' }} />
        </label>
        <div style={{ display: 'flex', gap: 14 }}>
          <label style={{ flex: 1 }}>
            <span style={fieldLabel}>Spend ($)</span>
            <input inputMode="numeric" value={c.spend ? String(c.spend) : ''} placeholder="0" onChange={e => patch({ spend: Number(e.target.value.replace(/[^0-9]/g, '')) || 0 })} style={{ ...inputStyle, borderRadius: 2, fontSize: 14, padding: '6px 10px', width: '100%', fontFamily: FIELD.fontMono }} />
          </label>
          <label style={{ width: 120 }}>
            <span style={fieldLabel}>Visits per hour</span>
            <input inputMode="numeric" value={String(c.hourlyCap)} onChange={e => patch({ hourlyCap: Math.min(50, Number(e.target.value.replace(/[^0-9]/g, '')) || 1) })} style={{ ...inputStyle, borderRadius: 2, fontSize: 14, padding: '6px 10px', width: '100%', fontFamily: FIELD.fontMono }} />
          </label>
        </div>
      </div>
      <div>
        <span style={fieldLabel}>Team ({team.length})</span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {team.map(u => (
            <span key={u!.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 12, padding: '3px 2px 3px 8px', background: FIELD.surfaceSub, color: FIELD.inkBody }}>
              {u!.name}
              <button type="button" aria-label={`Remove ${u!.name}`} onClick={() => patch({ teamIds: c.teamIds.filter(x => x !== u!.id) })} style={{ background: 'none', border: 'none', color: FIELD.inkMuted, cursor: 'pointer', fontSize: 14, lineHeight: 1, padding: '0 5px' }}>×</button>
            </span>
          ))}
          <Select
            ariaLabel="Add to team"
            value=""
            onChange={v => { if (v) patch({ teamIds: [...c.teamIds, v] }); }}
            options={[{ id: '', label: '+ Add person' }, ...others.map(u => ({ id: u.id, label: u.name }))]}
            style={{ fontSize: 12, padding: '3px 6px', borderRadius: 2 }}
          />
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label>
          <span style={fieldLabel}>Notes</span>
          <textarea value={c.notes} maxLength={300} rows={2} placeholder="Who it targets, what to say" onChange={e => patch({ notes: e.target.value })} style={{ ...inputStyle, borderRadius: 2, fontSize: 13, padding: '6px 10px', width: '100%', resize: 'vertical', fontFamily: FIELD.fontSans }} />
        </label>
        <div>
          <span style={fieldLabel}>Leads ({n.leads})</span>
          <PipelineLegend n={n} />
        </div>
      </div>
    </div>
  );
}

export default function CampaignsView() {
  const { state, update } = useField();
  const narrow = useIsNarrow();
  const [newName, setNewName] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const latest = useMemo(() => {
    const m = new Map<string, CallLog>();
    for (const c of [...state.calls].sort((a, b) => a.at.localeCompare(b.at))) m.set(c.leadId, c);
    return m;
  }, [state.calls]);
  const knocked = useMemo(() => new Set(state.knocks.map(k => k.homeId)), [state.knocks]);

  const rows = state.campaigns.map(c => ({ c, n: campaignNumbers(c, state, latest, knocked) }));
  const tot = rows.reduce((t, r) => ({
    spend: t.spend + (r.c.spend || 0), leads: t.leads + r.n.leads, visits: t.visits + r.n.visits,
    sat: t.sat + r.n.sat, signed: t.signed + r.n.signed, upcoming: t.upcoming + r.n.upcoming,
  }), { spend: 0, leads: 0, visits: 0, sat: 0, signed: 0, upcoming: 0 });

  function patch(id: string, p: Partial<Campaign>) {
    update(s => ({ ...s, campaigns: s.campaigns.map(c => c.id === id ? { ...c, ...p } : c) }));
  }
  function add() {
    const name = newName.trim();
    if (!name) return;
    const c: Campaign = {
      id: newId('cp'), name, territory: '', zips: [], homes: 0, addedByHand: 0, overlap: 0,
      inventory: { untouched: 0, backInPool: 0, working: 0, paused: 0, visitBooked: 0, exhausted: 0, blocked: 0, won: 0 },
      teamIds: [], spend: 0, appts: 0, closes: 0, leads: 0, hourlyCap: 4, refreshedDaysAgo: 0, notes: '', shape: [],
    };
    update(s => ({ ...s, campaigns: [...s.campaigns, c] }));
    setNewName('');
    setOpen(c.id);
  }

  const where = (c: Campaign, n: Numbers) =>
    c.area ? `${n.homes} homes · ${n.knocked} knocked${n.addedByReps ? ` · ${n.addedByReps} added` : ''}` : 'No territory drawn';
  const rate = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '–');

  return (
    <div>
      <SectionHeader
        label="Campaigns"
        sub={<><Mono>{state.campaigns.length}</Mono> live<Hint>Counts come from Plot itself: homes on the map inside the territory, leads tagged to the campaign and visits booked for it. Draw a territory on the Canvass map. Click a campaign to change its spend, team and notes.</Hint></>}
        right={
          <div style={{ display: 'flex', gap: 6 }}>
            <input value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} placeholder="New campaign name" maxLength={80} style={{ ...inputStyle, borderRadius: 2, width: narrow ? 160 : 220, fontSize: 14, padding: '6px 10px' }} />
            <FButton small onClick={add} disabled={!newName.trim()} style={{ borderRadius: 2 }}>Add</FButton>
          </div>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(3, 1fr)' : 'repeat(7, auto)', justifyContent: 'start', gap: narrow ? '14px 18px' : '0 40px', padding: '6px 0 22px' }}>
        <Num v={moneyShort(tot.spend)} label="Spent" />
        <Num v={tot.leads} label="Leads" />
        <Num v={tot.visits} label="Visits" />
        <Num v={tot.signed} label="Signed" />
        <Num v={per(tot.spend, tot.leads)} label="Per lead" />
        <Num v={per(tot.spend, tot.visits)} label="Per visit" />
        <Num v={per(tot.spend, tot.signed)} label="Per sale" />
      </div>

      {narrow ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {rows.map(({ c, n }) => {
            const on = open === c.id;
            return (
              <div key={c.id} style={{ background: FIELD.surface, border: `1px solid ${on ? FIELD.lineHi : FIELD.line}` }}>
                <button type="button" onClick={() => setOpen(on ? null : c.id)} aria-expanded={on} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 0, padding: 14, color: FIELD.ink, fontFamily: FIELD.fontSans, cursor: 'pointer' }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <Outline c={c} s={state} size={36} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 16, fontWeight: 600 }}>{c.name || 'Untitled'}</div>
                      <div style={{ fontSize: 12, color: FIELD.inkSubtle, marginTop: 2 }}>{where(c, n)}</div>
                    </div>
                    <span style={{ color: FIELD.inkMuted, transform: on ? 'rotate(90deg)' : undefined }}>›</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, margin: '14px 0 10px' }}>
                    <Num v={n.leads} label="Leads" /><Num v={n.visits} label="Visits" /><Num v={n.signed} label="Signed" /><Num v={per(c.spend, n.signed)} label="Per sale" />
                  </div>
                  <PipelineBar n={n} />
                </button>
                {on && <div style={{ padding: '0 14px 14px' }}><Settings c={c} n={n} patch={p => patch(c.id, p)} /></div>}
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ ...TH, textAlign: 'left', paddingLeft: 0, minWidth: 280 }}>Campaign</th>
                <th style={{ ...TH, textAlign: 'left', width: 120 }}>Leads pipeline</th>
                <th style={TH}>Leads</th>
                <th style={TH}>Visits</th>
                <th style={TH}>Sat</th>
                <th style={TH}>Signed</th>
                <th style={TH}>Close rate</th>
                <th style={TH}>Upcoming</th>
                <th style={TH}>Spend</th>
                <th style={TH}>Per lead</th>
                <th style={TH}>Per sale</th>
                <th style={{ ...TH, width: 24 }} aria-hidden />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ c, n }) => {
                const on = open === c.id;
                return (
                  <React.Fragment key={c.id}>
                    <tr onClick={() => setOpen(on ? null : c.id)} style={{ cursor: 'pointer', background: on ? FIELD.surface : undefined }}>
                      <td style={{ ...TD, textAlign: 'left', fontFamily: FIELD.fontSans, paddingLeft: 0, whiteSpace: 'normal' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <Outline c={c} s={state} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 15, fontWeight: 600, whiteSpace: 'nowrap' }}>{c.name || 'Untitled'}</div>
                            <div style={{ fontSize: 12, color: FIELD.inkSubtle, marginTop: 2, whiteSpace: 'nowrap' }}>
                              {where(c, n)} · {c.teamIds.length} on team
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ ...TD, textAlign: 'left' }}><PipelineBar n={n} width={100} /></td>
                      <td style={TD}>{n.leads}</td>
                      <td style={TD}>{n.visits}</td>
                      <td style={TD}>{n.sat}</td>
                      <td style={{ ...TD, fontWeight: 700, color: n.signed ? FIELD.good : FIELD.ink }}>{n.signed}</td>
                      <td style={TD}>{rate(n.signed, n.sat)}</td>
                      <td style={TD}>{n.upcoming}</td>
                      <td style={TD}>{c.spend ? moneyShort(c.spend) : '–'}</td>
                      <td style={{ ...TD, color: FIELD.inkBody }}>{per(c.spend, n.leads)}</td>
                      <td style={{ ...TD, color: FIELD.inkBody }}>{per(c.spend, n.signed)}</td>
                      <td style={{ ...TD, color: FIELD.inkMuted, fontFamily: FIELD.fontSans, paddingRight: 0 }}>
                        <span style={{ display: 'inline-block', transform: on ? 'rotate(90deg)' : undefined, transition: 'transform 150ms' }}>›</span>
                      </td>
                    </tr>
                    {on && (
                      <tr style={{ background: FIELD.surface }}>
                        <td colSpan={12} style={{ padding: '0 16px 16px', borderBottom: `1px solid ${FIELD.lineHi}` }}>
                          <Settings c={c} n={n} patch={p => patch(c.id, p)} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td style={{ ...TD, textAlign: 'left', fontFamily: FIELD.fontSans, fontWeight: 600, paddingLeft: 0, borderBottom: 'none', borderTop: `1px solid ${FIELD.lineHi}` }}>All campaigns</td>
                <td style={{ ...TD, borderBottom: 'none', borderTop: `1px solid ${FIELD.lineHi}` }} />
                {[tot.leads, tot.visits, tot.sat, tot.signed, rate(tot.signed, tot.sat), tot.upcoming, tot.spend ? moneyShort(tot.spend) : '–', per(tot.spend, tot.leads), per(tot.spend, tot.signed)].map((v, i) => (
                  <td key={i} style={{ ...TD, fontWeight: 700, borderBottom: 'none', borderTop: `1px solid ${FIELD.lineHi}` }}>{v}</td>
                ))}
                <td style={{ ...TD, borderBottom: 'none', borderTop: `1px solid ${FIELD.lineHi}` }} />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
