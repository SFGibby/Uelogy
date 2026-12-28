'use client';

// Plot / Campaigns
// A campaign is a territory, a pool of leads and the people working it.
// Every count here is computed from shared entries: homes on the map inside
// its shapes, leads tagged to it, visits booked for it, calls to its leads.
// Layout: one table row per campaign (status, results and cost per result),
// with the lead pipeline (lead pool buckets) as a thin bar. Clicking a row
// opens its settings underneath; "Open" goes to the campaign page (Area,
// People, Leads, Settings; CampaignDetail.tsx). Finished campaigns hide behind
// "Show finished". New campaigns are named and drawn in CampaignNew.tsx.
// The page and section live in the URL (?c=<id>&s=<section>, ?new=1) so the
// back button works.

import React, { useEffect, useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import { useField } from './FieldStore';
import { FilterChip, Hint, Mono, SectionHeader, inputStyle } from './ui';
import { moneyShort } from '../../../lib/sales-ops/field/labels';
import type { Campaign } from '../../../lib/sales-ops/field/types';
import { useIsNarrow } from '../useBreakpoint';
import CampaignDetail, { type Section } from './CampaignDetail';
import CampaignNew from './CampaignNew';
import { Num, Outline, PipelineBar, Settings, StatusPick, per, ratio } from './CampaignParts';
import { STATUS_LABEL, STATUS_ORDER, callsByLeadMap, campaignNumbers, shapesOf, statusOf, type Numbers } from './CampaignRules';

const TH: React.CSSProperties = {
  textAlign: 'right', padding: '0 12px 8px', fontSize: 11, fontWeight: 500, color: FIELD.inkSubtle,
  letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', borderBottom: `1px solid ${FIELD.lineHi}`,
};
const TD: React.CSSProperties = {
  textAlign: 'right', padding: '12px 12px', fontFamily: FIELD.fontMono, fontSize: 14, color: FIELD.ink,
  whiteSpace: 'nowrap', borderBottom: `1px solid ${FIELD.line}`, fontVariantNumeric: 'tabular-nums', verticalAlign: 'middle',
};

type View = { kind: 'list' } | { kind: 'detail'; id: string; section: Section } | { kind: 'new'; name: string };
const SECTIONS: Section[] = ['area', 'people', 'leads', 'settings'];

function viewFromUrl(): View {
  if (typeof window === 'undefined') return { kind: 'list' };
  const q = new URLSearchParams(window.location.search);
  const id = q.get('c');
  if (id) {
    const s = q.get('s') as Section | null;
    return { kind: 'detail', id, section: s && SECTIONS.includes(s) ? s : 'area' };
  }
  if (q.get('new') != null) return { kind: 'new', name: q.get('name') ?? '' };
  return { kind: 'list' };
}

function urlFor(v: View): string {
  const base = window.location.pathname;
  if (v.kind === 'detail') return `${base}?c=${encodeURIComponent(v.id)}${v.section !== 'area' ? `&s=${v.section}` : ''}`;
  if (v.kind === 'new') return `${base}?new=1${v.name ? `&name=${encodeURIComponent(v.name)}` : ''}`;
  return base;
}

export default function CampaignsView() {
  const { state, update } = useField();
  const narrow = useIsNarrow();
  const [newName, setNewName] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [view, setView] = useState<View>(viewFromUrl);

  useEffect(() => {
    const onPop = () => setView(viewFromUrl());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  function go(v: View, replace = false) {
    setView(v);
    if (replace) window.history.replaceState(null, '', urlFor(v));
    else window.history.pushState(null, '', urlFor(v));
    window.scrollTo(0, 0);
  }

  const byLead = useMemo(() => callsByLeadMap(state.calls), [state.calls]);
  const knocked = useMemo(() => new Set(state.knocks.filter(k => !k.undoneAt).map(k => k.homeId)), [state.knocks]);

  if (view.kind === 'detail') {
    return <CampaignDetail id={view.id} section={view.section} setSection={s => go({ ...view, section: s }, true)} onBack={() => go({ kind: 'list' })} />;
  }
  if (view.kind === 'new') {
    return <CampaignNew initialName={view.name} onCancel={() => go({ kind: 'list' })} onCreated={id => go({ kind: 'detail', id, section: 'people' }, true)} />;
  }

  const finished = state.campaigns.filter(c => statusOf(c) === 'done').length;
  const rows = state.campaigns
    .filter(c => showDone || statusOf(c) !== 'done')
    .map(c => ({ c, n: campaignNumbers(c, state, knocked, byLead) }));
  const tot = rows.reduce((t, r) => ({
    spend: t.spend + (r.c.spend || 0), leads: t.leads + r.n.leads, visits: t.visits + r.n.visits,
    sat: t.sat + r.n.sat, signed: t.signed + r.n.signed, upcoming: t.upcoming + r.n.upcoming,
    calls: t.calls + r.n.calls, phoneSets: t.phoneSets + r.n.phoneSets, callers: t.callers + r.n.callers,
  }), { spend: 0, leads: 0, visits: 0, sat: 0, signed: 0, upcoming: 0, calls: 0, phoneSets: 0, callers: 0 });
  const byStatus = STATUS_ORDER.map(s => ({ s, n: state.campaigns.filter(c => statusOf(c) === s).length })).filter(x => x.n);

  function patch(id: string, p: Partial<Campaign>) {
    update(s => ({ ...s, campaigns: s.campaigns.map(c => c.id === id ? { ...c, ...p } : c) }));
  }
  function add() {
    const name = newName.trim();
    setNewName('');
    go({ kind: 'new', name });
  }
  const openPage = (c: Campaign) => go({ kind: 'detail', id: c.id, section: 'area' });

  const where = (c: Campaign, n: Numbers) =>
    shapesOf(c).length ? `${n.homes} homes · ${n.knocked} knocked${n.addedByReps ? ` · ${n.addedByReps} added` : ''}` : 'No territory drawn';
  const rate = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '–');

  return (
    <div>
      <SectionHeader
        label="Campaigns"
        sub={<>{byStatus.map((x, i) => <span key={x.s}>{i ? ' · ' : ''}<Mono>{x.n}</Mono> {STATUS_LABEL[x.s].label.toLowerCase()}</span>)}<Hint>Counts come from PLOT itself: homes on the map inside the campaign&apos;s shapes, leads tagged to it, visits booked for it and calls to its leads. Click a row for quick settings, or Open for the full page.</Hint></>}
        right={
          <div style={{ display: 'flex', gap: 6 }}>
            <input aria-label="New campaign name" value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} placeholder="New campaign name" maxLength={80} style={{ ...inputStyle, borderRadius: 2, width: narrow ? 160 : 220, fontSize: 14, padding: '6px 10px' }} />
            <FButton small onClick={add} style={{ borderRadius: 2 }}>New campaign</FButton>
          </div>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(3, 1fr)' : 'repeat(8, auto)', justifyContent: 'start', gap: narrow ? '14px 18px' : '0 40px', padding: '6px 0 22px' }}>
        <Num v={moneyShort(tot.spend)} label="Spent" />
        <Num v={tot.leads} label="Leads" />
        <Num v={tot.visits} label="Visits" />
        <Num v={tot.signed} label="Signed" />
        <Num v={per(tot.spend, tot.leads)} label="Per lead" />
        <Num v={per(tot.spend, tot.visits)} label="Per visit" />
        <Num v={per(tot.spend, tot.signed)} label="Per sale" />
        <Num v={ratio(tot.calls, tot.phoneSets)} label="Calls per set" />
      </div>
      {finished > 0 && (
        <div style={{ margin: '-8px 0 14px' }}>
          <FilterChip active={showDone} onClick={() => setShowDone(v => !v)} count={finished}>Show finished</FilterChip>
        </div>
      )}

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
                      <div style={{ fontSize: 12, color: FIELD.inkSubtle, marginTop: 2 }}>{STATUS_LABEL[statusOf(c)].label} · {where(c, n)}</div>
                    </div>
                    <span style={{ color: FIELD.inkMuted, transform: on ? 'rotate(90deg)' : undefined }}>›</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, margin: '14px 0 10px' }}>
                    <Num v={n.leads} label="Leads" /><Num v={n.visits} label="Visits" /><Num v={n.signed} label="Signed" /><Num v={per(c.spend, n.signed)} label="Per sale" />
                  </div>
                  <PipelineBar n={n} />
                </button>
                {on && (
                  <div style={{ padding: '0 14px 14px' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                      <StatusPick c={c} />
                      <FButton small onClick={() => openPage(c)} style={{ borderRadius: 2 }}>Open campaign</FButton>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 12 }}>
                      <Num v={ratio(n.calls, n.phoneSets)} label="Calls per set" /><Num v={ratio(n.phoneSets, n.callers)} label="Sets per caller" />
                    </div>
                    <Settings c={c} n={n} patch={p => patch(c.id, p)} />
                  </div>
                )}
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
                <th style={{ ...TH, textAlign: 'left' }}>Status</th>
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
                <th style={{ ...TH, whiteSpace: 'normal', width: 64 }}>Calls per set</th>
                <th style={{ ...TH, whiteSpace: 'normal', width: 64, paddingRight: 0 }}>Sets per caller</th>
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
                          <button type="button" onClick={e => { e.stopPropagation(); openPage(c); }} style={{ marginLeft: 'auto', background: 'none', border: `1px solid ${FIELD.lineHi}`, color: FIELD.inkBody, fontFamily: FIELD.fontSans, fontSize: 12, padding: '3px 9px', cursor: 'pointer' }}>
                            Open
                          </button>
                        </div>
                      </td>
                      <td style={{ ...TD, textAlign: 'left' }}><StatusPick c={c} compact /></td>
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
                      <td style={{ ...TD, color: FIELD.inkBody }}>{ratio(n.calls, n.phoneSets)}</td>
                      <td style={{ ...TD, color: FIELD.inkBody, paddingRight: 0 }}>{ratio(n.phoneSets, n.callers)}</td>
                      <td style={{ ...TD, color: FIELD.inkMuted, fontFamily: FIELD.fontSans, paddingRight: 0 }}>
                        <span style={{ display: 'inline-block', transform: on ? 'rotate(90deg)' : undefined, transition: 'transform 150ms' }}>›</span>
                      </td>
                    </tr>
                    {on && (
                      <tr style={{ background: FIELD.surface }}>
                        <td colSpan={15} style={{ padding: '0 16px 16px', borderBottom: `1px solid ${FIELD.lineHi}` }}>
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
                <td style={{ ...TD, borderBottom: 'none', borderTop: `1px solid ${FIELD.lineHi}` }} />
                {[tot.leads, tot.visits, tot.sat, tot.signed, rate(tot.signed, tot.sat), tot.upcoming, tot.spend ? moneyShort(tot.spend) : '–', per(tot.spend, tot.leads), per(tot.spend, tot.signed), ratio(tot.calls, tot.phoneSets), ratio(tot.phoneSets, tot.callers)].map((v, i) => (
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
