'use client';

// Field Desk / Deals
// Every deal with the money on it: contract value, size, price per watt, lender
// and the odds it reaches install. Status changes write back to Enerflo (simulated).

import { useMemo, useState } from 'react';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBButton, BBCard, BBChip, BBStatTile, BBTable } from '../reporting/primitives';
import { useField } from './FieldStore';
import { Drawer, Empty, FilterChip, KV, Label, ListRow, Muted, Mono, SectionHeader, Select, inputStyle } from './ui';
import { campaignById, nameOf } from '../../../lib/sales-ops/field/mock-data';
import { DEAL_STATUS, dateOf, money, moneyShort } from '../../../lib/sales-ops/field/labels';
import type { Deal, DealStatus } from '../../../lib/sales-ops/field/types';
import { useIsNarrow } from '../useBreakpoint';

type Filter = 'all' | 'open' | 'won' | 'lost' | DealStatus;

function matches(d: Deal, f: Filter) {
  if (f === 'all') return true;
  if (f === 'open' || f === 'won' || f === 'lost') return DEAL_STATUS[d.status].group === f;
  return d.status === f;
}

function ppw(d: Deal) {
  return d.kw ? d.contractValue / (d.kw * 1000) : 0;
}

function SyncTag({ d }: { d: Deal }) {
  if (d.sync === 'ok') return <Mono style={{ fontSize: 12, color: BIGBOARD.inkBody }}>{d.enerfloId}</Mono>;
  if (d.sync === 'sending') return <BBChip variant="acc">Sending</BBChip>;
  return <BBChip variant="bad">Not synced</BBChip>;
}

export default function DealsView() {
  const { state, update } = useField();
  const narrow = useIsNarrow();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  const deals = state.deals;

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return deals
      .filter(d => matches(d, filter))
      .filter(d => !needle || `${d.homeowner} ${d.address} ${d.city} ${d.enerfloId}`.toLowerCase().includes(needle))
      .sort((a, b) => b.lastVisit.localeCompare(a.lastVisit));
  }, [deals, q, filter]);

  const won = list.filter(d => DEAL_STATUS[d.status].group === 'won');
  const signedValue = won.reduce((s, d) => s + d.contractValue, 0);
  const signedKw = won.reduce((s, d) => s + d.kw, 0);
  const weighted = list.reduce((s, d) => s + d.contractValue * DEAL_STATUS[d.status].pull, 0);
  const avgPpw = signedKw ? signedValue / (signedKw * 1000) : 0;

  function setStatus(id: string, status: DealStatus) {
    update(s => ({ ...s, deals: s.deals.map(d => d.id === id ? { ...d, status, sync: 'sending' } : d) }));
    setTimeout(() => update(s => ({ ...s, deals: s.deals.map(d => d.id === id ? { ...d, sync: 'ok' } : d) })), 1000);
  }

  const chips: Array<{ id: Filter; label: string }> = [
    { id: 'all', label: 'All' }, { id: 'open', label: 'Open' }, { id: 'won', label: 'Signed and up' }, { id: 'lost', label: 'Lost' },
    ...(Object.keys(DEAL_STATUS) as DealStatus[]).map(s => ({ id: s as Filter, label: DEAL_STATUS[s].label })),
  ];

  const open = openId ? deals.find(d => d.id === openId) ?? null : null;

  return (
    <div>
      <SectionHeader label="Deals" sub={`${list.length} of ${deals.length} deals`} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10, marginBottom: 14 }}>
        <BBStatTile label="Signed value" value={moneyShort(signedValue)} accent />
        <BBStatTile label="Signed kW" value={signedKw.toFixed(1)} />
        <BBStatTile label="Avg price per watt" value={`$${avgPpw.toFixed(2)}`} />
        <BBStatTile label="Expected to install" value={moneyShort(weighted)} delta={<Muted>value times pull-through</Muted>} />
      </div>

      <input
        type="search"
        value={q}
        onChange={e => setQ(e.target.value)}
        placeholder="Search address, homeowner or Enerflo number"
        aria-label="Search deals"
        style={{ ...inputStyle, maxWidth: 460, marginBottom: 10 }}
      />
      <div style={{ display: 'flex', gap: 6, flexWrap: narrow ? 'nowrap' : 'wrap', overflowX: narrow ? 'auto' : undefined, paddingBottom: narrow ? 4 : 0, marginBottom: 12 }}>
        {chips.map(c => (
          <FilterChip key={c.id} active={filter === c.id} onClick={() => setFilter(c.id)} count={deals.filter(d => matches(d, c.id)).length}>{c.label}</FilterChip>
        ))}
      </div>

      {list.length === 0 ? <Empty>No deals match. Try a different search or filter.</Empty> : narrow ? (
        <BBCard noPad>
          {list.map(d => (
            <ListRow key={d.id} onClick={() => setOpenId(d.id)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>{d.homeowner}</div>
                  <Muted>{d.address}, {d.city}</Muted>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <Mono style={{ fontSize: 15, fontWeight: 700 }}>{money(d.contractValue)}</Mono>
                  <div><Muted>{d.kw.toFixed(1)} kW · {d.financier}</Muted></div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
                <BBChip variant={DEAL_STATUS[d.status].chip}>{DEAL_STATUS[d.status].label}</BBChip>
                <Muted>{nameOf(d.setterId).split(' ')[0]} set, {nameOf(d.closerId).split(' ')[0]} closed · {dateOf(d.lastVisit)}</Muted>
                <span style={{ marginLeft: 'auto' }}><SyncTag d={d} /></span>
              </div>
            </ListRow>
          ))}
        </BBCard>
      ) : (
        <BBCard noPad bodyStyle={{ overflowX: 'auto' }}>
          <BBTable
            headers={[
              { label: 'Homeowner', align: 'left' },
              { label: 'Status', align: 'left' },
              { label: 'Value', mono: true },
              { label: 'kW', mono: true },
              { label: '$/W', mono: true },
              { label: 'Lender', align: 'left' },
              { label: 'Pull-through', mono: true },
              { label: 'Setter', align: 'left' },
              { label: 'Closer', align: 'left' },
              { label: 'Last visit', align: 'left' },
              { label: 'Enerflo', align: 'left' },
            ]}
            rows={list.map(d => ({
              onClick: () => setOpenId(d.id),
              cells: [
                <div key="h"><div style={{ fontWeight: 600 }}>{d.homeowner}</div><Muted>{d.address}, {d.city}</Muted></div>,
                <BBChip key="s" variant={DEAL_STATUS[d.status].chip}>{DEAL_STATUS[d.status].label}</BBChip>,
                money(d.contractValue),
                d.kw.toFixed(1),
                `$${ppw(d).toFixed(2)}`,
                d.financier,
                `${Math.round(DEAL_STATUS[d.status].pull * 100)}%`,
                nameOf(d.setterId),
                nameOf(d.closerId),
                dateOf(d.lastVisit),
                <SyncTag key="e" d={d} />,
              ],
            }))}
          />
        </BBCard>
      )}

      {open && (
        <Drawer
          title={open.homeowner}
          sub={`${open.address}, ${open.city}`}
          onClose={() => setOpenId(null)}
          footer={open.sync === 'failed'
            ? <BBButton onClick={() => setStatus(open.id, open.status)}>Retry Enerflo sync</BBButton>
            : <Muted>Enerflo {open.enerfloId}{open.sync === 'sending' ? ', sending' : ', in sync'}</Muted>}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 16 }}>
            <BBStatTile label="Value" value={moneyShort(open.contractValue)} style={{ minWidth: 0, padding: '10px 12px' }} />
            <BBStatTile label="kW" value={open.kw.toFixed(1)} style={{ minWidth: 0, padding: '10px 12px' }} />
            <BBStatTile label="$/W" value={ppw(open).toFixed(2)} style={{ minWidth: 0, padding: '10px 12px' }} />
          </div>
          <div style={{ marginBottom: 16 }}>
            <Label>Status</Label>
            <Select
              ariaLabel="Deal status"
              value={open.status}
              onChange={v => setStatus(open.id, v)}
              options={(Object.keys(DEAL_STATUS) as DealStatus[]).map(s => ({ id: s, label: DEAL_STATUS[s].label }))}
              style={{ width: '100%' }}
            />
            <Muted>Changing this writes back to Enerflo.</Muted>
          </div>
          <KV rows={[
            ['Lender', open.financier],
            ['Pull-through', `${Math.round(DEAL_STATUS[open.status].pull * 100)}% likely to install, worth ${money(open.contractValue * DEAL_STATUS[open.status].pull)}`],
            ['Set by', `${nameOf(open.setterId)}, ${open.source === 'door' ? 'at the door' : 'by phone'}`],
            ['Closer', nameOf(open.closerId)],
            ['Campaign', campaignById(open.campaignId)?.name ?? 'Unknown'],
            ['Last visit', dateOf(open.lastVisit)],
            ['Next visit', open.nextVisit ? dateOf(open.nextVisit) : 'None booked'],
            ['Enerflo', <SyncTag key="e" d={open} />],
          ]} />
        </Drawer>
      )}
    </div>
  );
}
