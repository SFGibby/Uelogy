'use client';

// Plot / Campaign leads
// Every lead tagged to the campaign (state.leads by campaignId). Search by
// name, address or phone, filter by pool bucket, see the first 50 and load
// more. A row opens a small panel with a link to the dialer, where visits are
// booked from a call today. Several leads can be picked and moved to another
// campaign, a lead can be added by hand, and a CSV can be brought in. Moves,
// hand adds and imports are written to the change log.

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import { newId, useField } from './FieldStore';
import { useActor } from './Actor';
import { Drawer, Empty, FilterChip, KV, Label, Mono, Muted, Select, Toast, inputStyle, useToast } from './ui';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { nameOf } from '../../../lib/sales-ops/field/mock-data';
import { dateOf } from '../../../lib/sales-ops/field/labels';
import { homeAddress } from '../../../lib/sales-ops/field/directions';
import type { Campaign, Lead } from '../../../lib/sales-ops/field/types';
import CampaignImport, { ImportHistory } from './CampaignImport';
import { POOLS, POOL_LABEL, normAddress, normPhone10, originOf, poolOf, type CampaignLead, type Pool } from './CampaignRules';
import { useIsNarrow } from '../useBreakpoint';

const PAGE = 50;

const TH: React.CSSProperties = { textAlign: 'left', padding: '0 10px 8px 0', fontSize: 11, fontWeight: 500, color: FIELD.inkSubtle, letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', borderBottom: `1px solid ${FIELD.lineHi}` };
const TD: React.CSSProperties = { padding: '9px 10px 9px 0', fontSize: 13, color: FIELD.ink, borderBottom: `1px solid ${FIELD.line}`, whiteSpace: 'nowrap', verticalAlign: 'middle' };

export default function CampaignLeads({ c }: { c: Campaign }) {
  const { state, update } = useField();
  const [me] = useActor();
  const narrow = useIsNarrow();
  const [q, setQ] = useState('');
  const [pool, setPool] = useState<Pool | ''>('');
  const [shown, setShown] = useState(PAGE);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [moveTo, setMoveTo] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useToast();

  const all = useMemo(() => state.leads.filter(l => l.campaignId === c.id) as CampaignLead[], [state.leads, c.id]);
  const homeAddrs = useMemo(() => new Set(state.homes.map(h => normAddress(homeAddress(h)))), [state.homes]);
  const counts = useMemo(() => {
    const m = new Map<Pool, number>();
    for (const l of all) m.set(poolOf(l), (m.get(poolOf(l)) ?? 0) + 1);
    return m;
  }, [all]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const td = t.replace(/\D/g, '');
    return all.filter(l => {
      if (pool && poolOf(l) !== pool) return false;
      if (!t) return true;
      return l.name.toLowerCase().includes(t) || `${l.address} ${l.city}`.toLowerCase().includes(t) || (td.length >= 3 && l.phone.replace(/\D/g, '').includes(td));
    });
  }, [all, q, pool]);

  const visible = list.slice(0, shown);
  const open = openId ? all.find(l => l.id === openId) : undefined;
  const others = state.campaigns.filter(x => x.id !== c.id && x.status !== 'done');
  const pickedHere = [...picked].filter(id => all.some(l => l.id === id));
  const allVisiblePicked = visible.length > 0 && visible.every(l => picked.has(l.id));

  function toggle(id: string) {
    setPicked(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }
  function toggleAll() {
    setPicked(p => {
      const n = new Set(p);
      if (allVisiblePicked) visible.forEach(l => n.delete(l.id)); else visible.forEach(l => n.add(l.id));
      return n;
    });
  }
  function move() {
    const target = state.campaigns.find(x => x.id === moveTo);
    if (!target || !pickedHere.length) return;
    const ids = new Set(pickedHere);
    update(s => addAudit(
      { ...s, leads: s.leads.map(l => (ids.has(l.id) ? { ...l, campaignId: target.id } : l)) },
      me, 'leads.move', c.name || 'Untitled', `Moved ${ids.size} lead${ids.size === 1 ? '' : 's'} to ${target.name}`,
    ));
    setToast(`Moved ${ids.size} to ${target.name}`);
    setPicked(new Set());
    setMoveTo('');
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <input aria-label="Search leads" value={q} onChange={e => { setQ(e.target.value); setShown(PAGE); }} placeholder="Search name, address or phone" maxLength={80} style={{ ...inputStyle, borderRadius: 2, fontSize: 14, padding: '6px 10px', flex: '1 1 220px', width: 'auto' }} />
        <FButton small variant="ghost" onClick={() => setAdding(true)} style={{ borderRadius: 2 }}>Add a lead</FButton>
        <FButton small onClick={() => setImporting(true)} style={{ borderRadius: 2 }}>Import CSV</FButton>
      </div>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, marginBottom: 12 }}>
        <FilterChip active={pool === ''} onClick={() => { setPool(''); setShown(PAGE); }} count={all.length}>All</FilterChip>
        {POOLS.map(p => (
          <FilterChip key={p.key} active={pool === p.key} onClick={() => { setPool(pool === p.key ? '' : p.key); setShown(PAGE); }} count={counts.get(p.key) ?? 0}>
            <span style={{ width: 7, height: 7, background: p.color, display: 'inline-block' }} />{p.label}
          </FilterChip>
        ))}
      </div>

      {pickedHere.length > 0 && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '8px 12px', background: FIELD.surface, borderLeft: `2px solid ${FIELD.accent}`, marginBottom: 10, fontSize: 13 }}>
          <span><Mono>{pickedHere.length}</Mono> picked</span>
          <Select ariaLabel="Move to campaign" value={moveTo} onChange={setMoveTo} options={[{ id: '', label: 'Move to...' }, ...others.map(x => ({ id: x.id, label: x.name || 'Untitled' }))]} style={{ fontSize: 13, padding: '4px 8px', borderRadius: 2 }} />
          <FButton small onClick={move} disabled={!moveTo} style={{ borderRadius: 2 }}>Move</FButton>
          <FButton small variant="ghost" onClick={() => setPicked(new Set())} style={{ borderRadius: 2 }}>Clear</FButton>
        </div>
      )}

      {list.length === 0 ? (
        <Empty>{all.length ? 'No leads match.' : 'No leads yet. Add one by hand or bring in a CSV.'}</Empty>
      ) : narrow ? (
        <div style={{ borderTop: `1px solid ${FIELD.line}` }}>
          {visible.map(l => (
            <div key={l.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 0', borderBottom: `1px solid ${FIELD.line}` }}>
              <input type="checkbox" aria-label={`Pick ${l.name}`} checked={picked.has(l.id)} onChange={() => toggle(l.id)} style={{ marginTop: 4, width: 18, height: 18 }} />
              <button type="button" onClick={() => setOpenId(l.id)} style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 0, color: FIELD.ink, padding: 0, cursor: 'pointer', fontFamily: FIELD.fontSans }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{l.address || 'No address'}{l.city ? `, ${l.city}` : ''}</div>
                <Muted>{l.name} · {l.phone || 'no phone'} · <PoolTag p={poolOf(l)} /> · {l.attempts} {l.attempts === 1 ? 'try' : 'tries'}</Muted>
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ ...TH, width: 26 }}><input type="checkbox" aria-label="Pick all shown" checked={allVisiblePicked} onChange={toggleAll} /></th>
                <th style={TH}>Address</th>
                <th style={TH}>Name</th>
                <th style={TH}>Phone</th>
                <th style={{ ...TH, textAlign: 'right' }}>Tries</th>
                <th style={TH}>Bucket</th>
                <th style={TH}>Came from</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(l => (
                <tr key={l.id} onClick={() => setOpenId(l.id)} style={{ cursor: 'pointer', background: picked.has(l.id) ? FIELD.surface : undefined }}>
                  <td style={TD} onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={`Pick ${l.name}`} checked={picked.has(l.id)} onChange={() => toggle(l.id)} /></td>
                  <td style={{ ...TD, whiteSpace: 'normal' }}>{l.address || <Muted>No address</Muted>}{l.city && <Muted>, {l.city}</Muted>}</td>
                  <td style={TD}>{l.name}</td>
                  <td style={{ ...TD, fontFamily: FIELD.fontMono }}>{l.phone || <Muted>–</Muted>}</td>
                  <td style={{ ...TD, textAlign: 'right', fontFamily: FIELD.fontMono }}>{l.attempts}</td>
                  <td style={TD}><PoolTag p={poolOf(l)} /></td>
                  <td style={{ ...TD, color: FIELD.inkBody }}>{originOf(l, state, homeAddrs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.length > shown && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 12 }}>
          <FButton small variant="ghost" onClick={() => setShown(n => n + PAGE)} style={{ borderRadius: 2 }}>Show {Math.min(PAGE, list.length - shown)} more</FButton>
          <Muted>Showing <Mono>{shown}</Mono> of <Mono>{list.length}</Mono></Muted>
        </div>
      )}

      <ImportHistory c={c} onToast={setToast} />

      {open && <LeadPanel l={open} c={c} origin={originOf(open, state, homeAddrs)} onClose={() => setOpenId(null)} />}
      {adding && <AddLead c={c} onClose={() => setAdding(false)} onDone={t => { setAdding(false); setToast(t); }} />}
      {importing && <CampaignImport c={c} onClose={() => setImporting(false)} onDone={t => { setImporting(false); setToast(t); }} />}
      <Toast text={toast} />
    </div>
  );
}

function PoolTag({ p }: { p: Pool }) {
  const color = POOLS.find(x => x.key === p)?.color ?? FIELD.inkMuted;
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 7, height: 7, background: color }} />{POOL_LABEL[p]}</span>;
}

function LeadPanel({ l, c, origin, onClose }: { l: CampaignLead; c: Campaign; origin: string; onClose: () => void }) {
  return (
    <Drawer
      title={l.name || 'Homeowner'}
      sub={[l.address, l.city].filter(Boolean).join(', ') || 'No address'}
      onClose={onClose}
      footer={
        <Link
          href={`/sales-ops/plot/dialer?lead=${encodeURIComponent(l.id)}`}
          style={{ textDecoration: 'none', padding: '10px 18px', borderRadius: 2, background: FIELD.accent, border: `1px solid ${FIELD.accent}`, color: FIELD.accentInk, fontFamily: FIELD.fontSans, fontSize: 14, fontWeight: 600 }}
        >
          Book visit
        </Link>
      }
    >
      <KV rows={[
        ['Phone', l.phone || '–'],
        ['Email', l.email || '–'],
        ['Bucket', <PoolTag key="p" p={poolOf(l)} />],
        ['Tries', String(l.attempts)],
        ['Came from', origin],
        ...(l.addedBy ? [['Added by', `${nameOf(l.addedBy)}${l.addedAt ? `, ${dateOf(l.addedAt)}` : ''}`] as [string, string]] : []),
        ...(l.assignedTo ? [['With caller', nameOf(l.assignedTo)] as [string, string]] : []),
        ...(l.history ? [['History', l.history] as [string, string]] : []),
        ...(l.poolNote ? [['Note', l.poolNote] as [string, string]] : []),
        ['Campaign', c.name || 'Untitled'],
      ]} />
      <Muted style={{ display: 'block', marginTop: 16, fontSize: 12 }}>Visits are booked from a call in the dialer. Book visit takes you there.</Muted>
    </Drawer>
  );
}

function AddLead({ c, onClose, onDone }: { c: Campaign; onClose: () => void; onDone: (t: string) => void }) {
  const { state, update } = useField();
  const [me] = useActor();
  const [f, setF] = useState({ name: '', phone: '', email: '', address: '', city: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF(x => ({ ...x, [k]: e.target.value }));

  const p = normPhone10(f.phone);
  const a = normAddress(f.address);
  const dupe = state.leads.find(l => (p.length === 10 && normPhone10(l.phone) === p) || (a && normAddress(l.address) === a));
  const ok = f.name.trim() && (p.length === 10 || a);

  function save() {
    if (!ok) return;
    const zone = state.leads.find(l => l.campaignId === c.id)?.zone ?? 'east';
    const lead: CampaignLead = {
      id: newId('ld'), name: f.name.trim(), phone: f.phone.trim(), address: f.address.trim(), city: f.city.trim(), zone,
      campaignId: c.id, attempts: 0, monthlyBill: 0, utility: '', pool: 'untouched',
      origin: 'hand', addedBy: me, addedAt: new Date().toISOString(),
    };
    if (f.email.trim()) lead.email = f.email.trim();
    update(s => addAudit({ ...s, leads: [...s.leads, lead as Lead] }, me, 'leads.add', c.name || 'Untitled', `Added ${lead.name} by hand`));
    onDone(`Added ${lead.name}`);
  }

  const field = (k: keyof typeof f, label: string, extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label style={{ display: 'block' }}>
      <Label optional={k === 'email' || k === 'city'}>{label}</Label>
      <input aria-label={label} value={f[k]} onChange={set(k)} style={inputStyle} maxLength={120} {...extra} />
    </label>
  );

  return (
    <Drawer
      title="Add a lead"
      sub={`To ${c.name || 'this campaign'}`}
      onClose={onClose}
      footer={<><FButton variant="ghost" onClick={onClose} style={{ borderRadius: 2 }}>Cancel</FButton><FButton onClick={save} disabled={!ok} style={{ borderRadius: 2 }}>Add lead</FButton></>}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {field('name', 'Name')}
        {field('phone', 'Phone', { inputMode: 'tel' })}
        {field('email', 'Email', { inputMode: 'email' })}
        {field('address', 'Street address')}
        {field('city', 'City')}
        <Muted>A phone or a street address is needed.</Muted>
        {dupe && (
          <div role="alert" style={{ fontSize: 13, color: FIELD.warn }}>
            Plot already has {dupe.name} at this {p.length === 10 && normPhone10(dupe.phone) === p ? 'number' : 'address'}
            {dupe.campaignId === c.id ? ' in this campaign.' : `, in ${state.campaigns.find(x => x.id === dupe.campaignId)?.name ?? 'another campaign'}.`}
          </div>
        )}
      </div>
    </Drawer>
  );
}
