'use client';

// Plot / Campaigns
// A campaign is a territory, a pool of leads and the people working it.
// Every count here is computed from shared entries: homes on the map inside
// its territory, leads tagged to it, visits booked for it. Spend, hourly cap,
// team and notes are edited in place.

import { useMemo, useState } from 'react';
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
function Outline({ c, s }: { c: Campaign; s: FieldState }) {
  const size = 72;
  const ring = c.area ?? [];
  const b = bounds(ring);
  if (!b) return <div style={{ width: size, height: size, border: `1px dashed ${FIELD.lineHi}`, display: 'grid', placeItems: 'center', fontSize: 10, color: FIELD.inkMuted, flexShrink: 0 }}>no area</div>;
  const [[w, so], [e, n]] = b;
  const span = Math.max(e - w, (n - so) * 1.2) || 1;
  const x = (lng: number) => 6 + ((lng - w) / span) * (size - 12);
  const y = (lat: number) => size - 6 - ((lat - so) / span) * (size - 12) * 1.2;
  const homes = s.homes.filter(h => inRing([h.lng, h.lat], ring));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden style={{ flexShrink: 0, background: '#11152D' }}>
      <polygon points={ring.map(([lng, lat]) => `${x(lng)},${y(lat)}`).join(' ')} fill="rgba(250,214,70,0.14)" stroke={FIELD.accent} strokeWidth={1.5} />
      {homes.map(h => <circle key={h.id} cx={x(h.lng)} cy={y(h.lat)} r={1.3} fill={FIELD.inkBody} />)}
    </svg>
  );
}

function Num({ v, label }: { v: string | number; label: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: FIELD.fontMono, fontSize: 18, fontWeight: 700, lineHeight: 1.1 }}>{v}</div>
      <div style={{ fontSize: 11, color: FIELD.inkSubtle, whiteSpace: 'nowrap' }}>{label}</div>
    </div>
  );
}

export default function CampaignsView() {
  const { state, update } = useField();
  const narrow = useIsNarrow();
  const [newName, setNewName] = useState('');

  const latest = useMemo(() => {
    const m = new Map<string, CallLog>();
    for (const c of [...state.calls].sort((a, b) => a.at.localeCompare(b.at))) m.set(c.leadId, c);
    return m;
  }, [state.calls]);
  const knocked = useMemo(() => new Set(state.knocks.map(k => k.homeId)), [state.knocks]);

  const rows = state.campaigns.map(c => ({ c, n: campaignNumbers(c, state, latest, knocked) }));
  const tot = rows.reduce((t, r) => ({ spend: t.spend + (r.c.spend || 0), leads: t.leads + r.n.leads, visits: t.visits + r.n.visits, signed: t.signed + r.n.signed }), { spend: 0, leads: 0, visits: 0, signed: 0 });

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
  }

  return (
    <div>
      <SectionHeader
        label="Campaigns"
        sub={<><Mono>{state.campaigns.length}</Mono> live<Hint>Counts come from Plot itself: homes on the map inside the territory, leads tagged to the campaign and visits booked for it. Draw a territory on the Canvass map. Spend is typed in here.</Hint></>}
        right={
          <div style={{ display: 'flex', gap: 6 }}>
            <input value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} placeholder="New campaign" maxLength={80} style={{ ...inputStyle, borderRadius: 2, width: 200, fontSize: 14, padding: '6px 10px' }} />
            <FButton small onClick={add} disabled={!newName.trim()} style={{ borderRadius: 2 }}>Add</FButton>
          </div>
        }
      />

      <div style={{ display: 'flex', gap: narrow ? 18 : 36, flexWrap: 'wrap', padding: '6px 0 18px', borderBottom: `1px solid ${FIELD.line}` }}>
        <Num v={moneyShort(tot.spend)} label="Spent" />
        <Num v={tot.leads} label="Leads" />
        <Num v={tot.visits} label="Visits" />
        <Num v={tot.signed} label="Signed" />
        <Num v={per(tot.spend, tot.leads)} label="Per lead" />
        <Num v={per(tot.spend, tot.visits)} label="Per visit" />
        <Num v={per(tot.spend, tot.signed)} label="Per sale" />
      </div>

      {rows.map(({ c, n }) => {
        const invTotal = Object.values(n.inv).reduce((a, b) => a + b, 0);
        const team = c.teamIds.map(id => allUsers().find(u => u.id === id)).filter(Boolean);
        const others = allUsers().filter(u => !c.teamIds.includes(u.id));
        return (
          <section key={c.id} style={{ padding: '18px 0', borderBottom: `1px solid ${FIELD.line}`, display: 'grid', gridTemplateColumns: narrow ? '1fr' : '72px minmax(0, 1fr) minmax(0, 1.2fr)', gap: narrow ? 12 : 24, alignItems: 'start' }}>
            {!narrow && <Outline c={c} s={state} />}
            <div style={{ minWidth: 0 }}>
              <input
                aria-label="Campaign name"
                value={c.name}
                maxLength={80}
                onChange={e => patch(c.id, { name: e.target.value })}
                style={{ background: 'transparent', border: 'none', color: FIELD.ink, fontSize: 17, fontWeight: 700, padding: 0, width: '100%', fontFamily: FIELD.fontSans }}
              />
              <div style={{ fontSize: 12, color: FIELD.inkSubtle, margin: '2px 0 12px' }}>
                {c.area ? `${n.homes} homes in territory · ${n.knocked} knocked${n.addedByReps ? ` · ${n.addedByReps} added by reps` : ''}` : 'No territory drawn'}
              </div>
              <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
                <Num v={n.leads} label="Leads" />
                <Num v={n.visits} label="Visits" />
                <Num v={n.sat} label="Sat" />
                <Num v={n.signed} label="Signed" />
                <Num v={n.upcoming} label="Upcoming" />
              </div>
              {invTotal > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div style={{ display: 'flex', height: 6, overflow: 'hidden', background: FIELD.surfaceSub }}>
                    {BUCKETS.map(b => <div key={b.key} title={`${b.label}: ${n.inv[b.key]}`} style={{ width: `${(n.inv[b.key] / invTotal) * 100}%`, background: b.color }} />)}
                  </div>
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
                    {BUCKETS.filter(b => n.inv[b.key] > 0).map(b => (
                      <span key={b.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: FIELD.inkBody }}>
                        <span style={{ width: 7, height: 7, background: b.color }} /><Mono>{n.inv[b.key]}</Mono> {b.label.toLowerCase()}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <label style={{ fontSize: 11, color: FIELD.inkSubtle }}>
                  Spend
                  <input inputMode="numeric" value={c.spend ? String(c.spend) : ''} placeholder="0" onChange={e => patch(c.id, { spend: Number(e.target.value.replace(/[^0-9]/g, '')) || 0 })} style={{ ...inputStyle, borderRadius: 2, width: 110, fontSize: 14, padding: '5px 8px', display: 'block', marginTop: 3 }} />
                </label>
                <label style={{ fontSize: 11, color: FIELD.inkSubtle }}>
                  Visits per hour
                  <input inputMode="numeric" value={String(c.hourlyCap)} onChange={e => patch(c.id, { hourlyCap: Math.min(50, Number(e.target.value.replace(/[^0-9]/g, '')) || 1) })} style={{ ...inputStyle, borderRadius: 2, width: 70, fontSize: 14, padding: '5px 8px', display: 'block', marginTop: 3 }} />
                </label>
                <Num v={per(c.spend, n.leads)} label="Per lead" />
                <Num v={per(c.spend, n.visits)} label="Per visit" />
                <Num v={per(c.spend, n.signed)} label="Per sale" />
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {team.map(u => (
                  <span key={u!.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, padding: '3px 4px 3px 8px', border: `1px solid ${FIELD.line}`, color: FIELD.inkBody }}>
                    {u!.name}
                    <button type="button" aria-label={`Remove ${u!.name}`} onClick={() => patch(c.id, { teamIds: c.teamIds.filter(x => x !== u!.id) })} style={{ background: 'none', border: 'none', color: FIELD.inkMuted, cursor: 'pointer', fontSize: 14, lineHeight: 1, padding: '0 4px' }}>×</button>
                  </span>
                ))}
                <Select
                  ariaLabel="Add to team"
                  value=""
                  onChange={v => { if (v) patch(c.id, { teamIds: [...c.teamIds, v] }); }}
                  options={[{ id: '', label: '+ Person' }, ...others.map(u => ({ id: u.id, label: u.name }))]}
                  style={{ fontSize: 12, padding: '3px 6px', borderRadius: 2 }}
                />
              </div>
              <input aria-label="Notes" value={c.notes} maxLength={300} placeholder="Notes" onChange={e => patch(c.id, { notes: e.target.value })} style={{ ...inputStyle, borderRadius: 2, fontSize: 13, padding: '6px 8px' }} />
            </div>
          </section>
        );
      })}
    </div>
  );
}
