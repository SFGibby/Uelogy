'use client';

// Field Desk / Campaigns
// A campaign is a territory, a pool of leads and the people working it.
// Each card shows where the leads stand and what a lead, visit and sale cost.

import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FCard, FChip, FStatTile } from './primitives';
import { useField } from './FieldStore';
import { Muted, Mono, SectionHeader } from './ui';
import { userById } from '../../../lib/sales-ops/field/mock-data';
import { ROLE_LABEL, money, moneyShort } from '../../../lib/sales-ops/field/labels';
import type { Campaign, LeadInventory } from '../../../lib/sales-ops/field/types';

const INV: Array<{ key: keyof LeadInventory; label: string; color: string }> = [
  { key: 'untouched',   label: 'Not worked yet',  color: '#7F9CFF' },
  { key: 'backInPool',  label: 'Back in the pool', color: '#5AB8FF' },
  { key: 'working',     label: 'Being worked',    color: '#2DD4BF' },
  { key: 'paused',      label: 'Paused',          color: '#FFD54F' },
  { key: 'visitBooked', label: 'Visit booked',    color: '#B39DFF' },
  { key: 'won',         label: 'Signed',          color: '#5EE493' },
  { key: 'exhausted',   label: 'Worked out',      color: '#5C628A' },
  { key: 'blocked',     label: 'Do not contact',  color: '#FF5E7A' },
];

function Shape({ c }: { c: Campaign }) {
  return (
    <svg viewBox="0 0 100 100" width={64} height={64} style={{ flexShrink: 0, background: '#11152D', borderRadius: FIELD.radius, border: `1px solid ${FIELD.line}` }} aria-hidden>
      <path d="M0 33 H100 M0 66 H100 M33 0 V100 M66 0 V100" stroke="#262C5A" strokeWidth={3} />
      <polygon points={c.shape.map(p => p.join(',')).join(' ')} fill="rgba(250,214,70,0.16)" stroke={FIELD.accent} strokeWidth={2} />
    </svg>
  );
}

export default function CampaignsView() {
  const { state } = useField();
  const CAMPAIGNS = state.campaigns;
  const totals = CAMPAIGNS.reduce(
    (t, c) => ({ spend: t.spend + c.spend, leads: t.leads + c.leads, appts: t.appts + c.appts, closes: t.closes + c.closes }),
    { spend: 0, leads: 0, appts: 0, closes: 0 },
  );

  return (
    <div>
      <SectionHeader label="Campaigns" sub={`${CAMPAIGNS.length} live territories`} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 18 }}>
        <FStatTile label="Spent" value={moneyShort(totals.spend)} />
        <FStatTile label="Per lead" value={money(totals.spend / totals.leads)} />
        <FStatTile label="Per visit" value={money(totals.spend / totals.appts)} />
        <FStatTile label="Per sale" value={money(totals.spend / totals.closes)} accent />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))', gap: 14 }}>
        {CAMPAIGNS.map(c => {
          const invTotal = Object.values(c.inventory).reduce((s, n) => s + n, 0);
          const live = state.appointments.filter(a => a.campaignId === c.id && ['open', 'booked', 'confirmed'].includes(a.state)).length;
          const team = c.teamIds.map(id => userById(id)).filter(Boolean);
          return (
            <FCard key={c.id} noPad>
              <div style={{ padding: '14px 16px', display: 'flex', gap: 12, borderBottom: `1px solid ${FIELD.line}` }}>
                <Shape c={c} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{c.name}</div>
                  <Muted>{c.territory} · ZIPs {c.zips.join(', ')}</Muted>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                    <FChip variant="mute">{c.homes.toLocaleString()} homes</FChip>
                    {c.addedByHand > 0 && <FChip variant="mute">{c.addedByHand} added by hand</FChip>}
                    {c.overlap > 0 && <FChip variant="warn">{c.overlap} overlap another campaign</FChip>}
                    <FChip variant={c.refreshedDaysAgo > 7 ? 'warn' : 'good'}>List refreshed {c.refreshedDaysAgo}d ago</FChip>
                  </div>
                </div>
              </div>

              <div style={{ padding: '12px 16px' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: FIELD.inkBody, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                  Leads <Mono style={{ fontWeight: 400, color: FIELD.inkSubtle }}>{invTotal.toLocaleString()}</Mono>
                </div>
                <div style={{ display: 'flex', height: 12, borderRadius: 3, overflow: 'hidden', background: FIELD.surfaceSub }}>
                  {INV.map(i => (
                    <div key={i.key} title={`${i.label}: ${c.inventory[i.key]}`} style={{ width: `${(c.inventory[i.key] / invTotal) * 100}%`, background: i.color }} />
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', columnGap: 14, rowGap: 3, marginTop: 8 }}>
                  {INV.map(i => (
                    <div key={i.key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: FIELD.inkBody }}>
                      <span style={{ width: 8, height: 8, borderRadius: 2, background: i.color, flexShrink: 0 }} />
                      <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{i.label}</span>
                      <Mono>{c.inventory[i.key].toLocaleString()}</Mono>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ padding: '10px 16px', borderTop: `1px solid ${FIELD.line}`, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                {[
                  ['Spent', moneyShort(c.spend)],
                  ['Per lead', money(c.spend / c.leads)],
                  ['Per visit', money(c.spend / c.appts)],
                  ['Per sale', money(c.spend / c.closes)],
                ].map(([k, v]) => (
                  <div key={k}>
                    <div style={{ fontSize: 11, color: FIELD.inkSubtle, textTransform: 'uppercase', letterSpacing: '0.03em' }}>{k}</div>
                    <Mono style={{ fontSize: 15, fontWeight: 700 }}>{v}</Mono>
                  </div>
                ))}
              </div>

              <div style={{ padding: '10px 16px', borderTop: `1px solid ${FIELD.line}`, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                  <span style={{ fontWeight: 600 }}>Team</span>
                  <Muted>{live} visits on the books · cap {c.hourlyCap} per hour</Muted>
                </div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {team.map(u => (
                    <span key={u!.id} title={ROLE_LABEL[u!.role]} style={{ fontSize: 12, padding: '2px 8px', borderRadius: 999, border: `1px solid ${FIELD.line}`, background: FIELD.surfaceSub, color: FIELD.inkBody, whiteSpace: 'nowrap' }}>
                      {u!.name} <span style={{ color: FIELD.inkMuted }}>{ROLE_LABEL[u!.role].toLowerCase()}</span>
                    </span>
                  ))}
                </div>
                <div style={{ marginTop: 8, color: FIELD.inkSubtle, fontSize: 12 }}>{c.notes}</div>
              </div>
            </FCard>
          );
        })}
      </div>
    </div>
  );
}
