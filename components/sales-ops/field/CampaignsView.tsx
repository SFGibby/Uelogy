'use client';

// Field Desk / Campaigns
// A campaign is a territory, a pool of leads and the people working it.
// Each card shows where the leads stand and what a lead, visit and sale cost.

import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBChip, BBStatTile } from '../reporting/primitives';
import { useField } from './FieldStore';
import { Muted, Mono, SectionHeader } from './ui';
import { CAMPAIGNS, userById } from '../../../lib/sales-ops/field/mock-data';
import { ROLE_LABEL, money, moneyShort } from '../../../lib/sales-ops/field/labels';
import type { Campaign, LeadInventory } from '../../../lib/sales-ops/field/types';

const INV: Array<{ key: keyof LeadInventory; label: string; color: string }> = [
  { key: 'untouched',   label: 'Not worked yet',  color: '#0056B8' },
  { key: 'backInPool',  label: 'Back in the pool', color: '#2e9bd6' },
  { key: 'working',     label: 'Being worked',    color: '#00897B' },
  { key: 'paused',      label: 'Paused',          color: '#E8A317' },
  { key: 'visitBooked', label: 'Visit booked',    color: '#70ad47' },
  { key: 'won',         label: 'Signed',          color: '#2E7D32' },
  { key: 'exhausted',   label: 'Worked out',      color: '#8A94A6' },
  { key: 'blocked',     label: 'Do not contact',  color: '#C62828' },
];

function Shape({ c }: { c: Campaign }) {
  return (
    <svg viewBox="0 0 100 100" width={64} height={64} style={{ flexShrink: 0, background: '#EEF1EA', borderRadius: BIGBOARD.radius, border: `1px solid ${BIGBOARD.line}` }} aria-hidden>
      <path d="M0 33 H100 M0 66 H100 M33 0 V100 M66 0 V100" stroke="#fff" strokeWidth={3} />
      <polygon points={c.shape.map(p => p.join(',')).join(' ')} fill="rgba(0,86,184,0.18)" stroke={BIGBOARD.accent} strokeWidth={2} />
    </svg>
  );
}

export default function CampaignsView() {
  const { state } = useField();
  const totals = CAMPAIGNS.reduce(
    (t, c) => ({ spend: t.spend + c.spend, leads: t.leads + c.leads, appts: t.appts + c.appts, closes: t.closes + c.closes }),
    { spend: 0, leads: 0, appts: 0, closes: 0 },
  );

  return (
    <div>
      <SectionHeader label="Campaigns" sub={`${CAMPAIGNS.length} live territories`} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 18 }}>
        <BBStatTile label="Spent" value={moneyShort(totals.spend)} />
        <BBStatTile label="Per lead" value={money(totals.spend / totals.leads)} />
        <BBStatTile label="Per visit" value={money(totals.spend / totals.appts)} />
        <BBStatTile label="Per sale" value={money(totals.spend / totals.closes)} accent />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: 14 }}>
        {CAMPAIGNS.map(c => {
          const invTotal = Object.values(c.inventory).reduce((s, n) => s + n, 0);
          const live = state.appointments.filter(a => a.campaignId === c.id && ['open', 'booked', 'confirmed'].includes(a.state)).length;
          const team = c.teamIds.map(id => userById(id)).filter(Boolean);
          return (
            <BBCard key={c.id} noPad>
              <div style={{ padding: '14px 16px', display: 'flex', gap: 12, borderBottom: `1px solid ${BIGBOARD.line}` }}>
                <Shape c={c} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{c.name}</div>
                  <Muted>{c.territory} · ZIPs {c.zips.join(', ')}</Muted>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                    <BBChip variant="mute">{c.homes.toLocaleString()} homes</BBChip>
                    {c.addedByHand > 0 && <BBChip variant="mute">{c.addedByHand} added by hand</BBChip>}
                    {c.overlap > 0 && <BBChip variant="warn">{c.overlap} overlap another campaign</BBChip>}
                    <BBChip variant={c.refreshedDaysAgo > 7 ? 'warn' : 'good'}>List refreshed {c.refreshedDaysAgo}d ago</BBChip>
                  </div>
                </div>
              </div>

              <div style={{ padding: '12px 16px' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: BIGBOARD.inkBody, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                  Leads <Mono style={{ fontWeight: 400, color: BIGBOARD.inkSubtle }}>{invTotal.toLocaleString()}</Mono>
                </div>
                <div style={{ display: 'flex', height: 12, borderRadius: 3, overflow: 'hidden', background: BIGBOARD.surfaceSub }}>
                  {INV.map(i => (
                    <div key={i.key} title={`${i.label}: ${c.inventory[i.key]}`} style={{ width: `${(c.inventory[i.key] / invTotal) * 100}%`, background: i.color }} />
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 14, rowGap: 3, marginTop: 8 }}>
                  {INV.map(i => (
                    <div key={i.key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: BIGBOARD.inkBody }}>
                      <span style={{ width: 8, height: 8, borderRadius: 2, background: i.color, flexShrink: 0 }} />
                      <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{i.label}</span>
                      <Mono>{c.inventory[i.key].toLocaleString()}</Mono>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ padding: '10px 16px', borderTop: `1px solid ${BIGBOARD.line}`, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                {[
                  ['Spent', moneyShort(c.spend)],
                  ['Per lead', money(c.spend / c.leads)],
                  ['Per visit', money(c.spend / c.appts)],
                  ['Per sale', money(c.spend / c.closes)],
                ].map(([k, v]) => (
                  <div key={k}>
                    <div style={{ fontSize: 11, color: BIGBOARD.inkSubtle, textTransform: 'uppercase', letterSpacing: '0.03em' }}>{k}</div>
                    <Mono style={{ fontSize: 15, fontWeight: 700 }}>{v}</Mono>
                  </div>
                ))}
              </div>

              <div style={{ padding: '10px 16px', borderTop: `1px solid ${BIGBOARD.line}`, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                  <span style={{ fontWeight: 600 }}>Team</span>
                  <Muted>{live} visits on the books · cap {c.hourlyCap} per hour</Muted>
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {team.map(u => (
                    <span key={u!.id} title={ROLE_LABEL[u!.role]} style={{ fontSize: 12, padding: '2px 8px', borderRadius: 999, border: `1px solid ${BIGBOARD.line}`, background: BIGBOARD.surfaceSub, color: BIGBOARD.inkBody, whiteSpace: 'nowrap' }}>
                      {u!.name} <span style={{ color: BIGBOARD.inkMuted }}>{ROLE_LABEL[u!.role].toLowerCase()}</span>
                    </span>
                  ))}
                </div>
                <div style={{ marginTop: 8, color: BIGBOARD.inkSubtle, fontSize: 12 }}>{c.notes}</div>
              </div>
            </BBCard>
          );
        })}
      </div>
    </div>
  );
}
