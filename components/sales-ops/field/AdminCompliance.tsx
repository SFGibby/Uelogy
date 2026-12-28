'use client';

// Plot / Admin / Compliance. The consent and contact log (state.consent):
// every agreement, opt-out and contact, filtered and downloadable as CSV
// (built in the browser). Read only; the dialer and door screens write it.

import { useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard, FChip } from './primitives';
import { Empty, FilterChip, Hint, ListRow, Muted, Mono, SectionHeader, Select, inputStyle } from './ui';
import { useField } from './FieldStore';
import { dayLabel, timeOf } from '../../../lib/sales-ops/field/labels';
import { nameOf } from '../../../lib/sales-ops/field/mock-data';
import type { ConsentEvent } from '../../../lib/sales-ops/field/types';

const KIND: Record<ConsentEvent['kind'], { label: string; chip: 'good' | 'bad' | 'acc' | 'mute' | 'warn' }> = {
  agreed: { label: 'Agreed to contact', chip: 'good' },
  agreed_texts: { label: 'Agreed to texts', chip: 'good' },
  opted_out: { label: 'Opted out', chip: 'bad' },
  contact_allowed_again: { label: 'Allowed again', chip: 'warn' },
  called: { label: 'Called', chip: 'mute' },
  texted: { label: 'Texted', chip: 'mute' },
  result: { label: 'Result', chip: 'acc' },
};
const PAGE = 80;

function csvCell(v: string): string {
  // Quote everything; neutralize spreadsheet formulas.
  const safe = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function AdminCompliance() {
  const { state } = useField();
  const [kind, setKind] = useState<'' | ConsentEvent['kind']>('');
  const [source, setSource] = useState('');
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [shown, setShown] = useState(PAGE);

  const leadName = new Map(state.leads.map(l => [l.id, l.name]));
  const all = [...state.consent].sort((a, b) => b.at.localeCompare(a.at));
  const sources = Array.from(new Set(all.map(e => e.source))).filter(Boolean).sort();
  const needle = q.trim().toLowerCase();
  const digits = needle.replace(/\D/g, '');
  const rows = all.filter(e => {
    if (kind && e.kind !== kind) return false;
    if (source && e.source !== source) return false;
    const d = e.at.slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    if (!needle) return true;
    const hay = `${leadName.get(e.leadId) ?? ''} ${e.text} ${nameOf(e.by)}`.toLowerCase();
    return hay.includes(needle) || (digits.length >= 3 && e.phone.replace(/\D/g, '').includes(digits));
  });

  function download() {
    const head = ['When', 'Household', 'Phone', 'What', 'Wording or detail', 'Source', 'By'];
    const lines = rows.map(e => [e.at, leadName.get(e.leadId) ?? '', e.phone, KIND[e.kind]?.label ?? e.kind, e.text, e.source, nameOf(e.by)].map(csvCell).join(','));
    const blob = new Blob([[head.map(csvCell).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plot-consent-log-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div>
      <SectionHeader
        label="Compliance"
        sub={<>{rows.length} of {all.length} entries<Hint>Proof of consent and every contact, kept for audits and complaints. Entries are added by the door and phone screens and can not be edited.</Hint></>}
        right={<FButton small onClick={download} disabled={rows.length === 0}>Download CSV</FButton>}
      />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        <FilterChip active={!kind} onClick={() => { setKind(''); setShown(PAGE); }} count={all.length}>All</FilterChip>
        {(Object.keys(KIND) as ConsentEvent['kind'][]).map(k => {
          const n = all.filter(e => e.kind === k).length;
          return n ? <FilterChip key={k} active={kind === k} onClick={() => { setKind(k); setShown(PAGE); }} count={n}>{KIND[k].label}</FilterChip> : null;
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
        <input aria-label="Search by name, phone or wording" placeholder="Name, phone or wording" value={q} onChange={e => { setQ(e.target.value); setShown(PAGE); }} style={{ ...inputStyle, width: 240, padding: '7px 10px', fontSize: 14 }} />
        <Select ariaLabel="Source" value={source} onChange={setSource} options={[{ id: '', label: 'Any source' }, ...sources.map(s => ({ id: s, label: s }))]} />
        <input type="date" aria-label="From" value={from} onChange={e => setFrom(e.target.value)} style={{ ...inputStyle, width: 160, padding: '7px 10px', fontSize: 14 }} />
        <input type="date" aria-label="To" value={to} onChange={e => setTo(e.target.value)} style={{ ...inputStyle, width: 160, padding: '7px 10px', fontSize: 14 }} />
      </div>
      {rows.length === 0 ? <Empty>Nothing matches.</Empty> : (
        <FCard noPad>
          {rows.slice(0, shown).map(e => (
            <ListRow key={e.id} accent={e.kind === 'opted_out' ? FIELD.bad : undefined}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{leadName.get(e.leadId) ?? 'Unknown household'}</span>
                  <Mono style={{ fontSize: 13, color: FIELD.inkBody }}>{e.phone}</Mono>
                  <FChip variant={KIND[e.kind]?.chip ?? 'mute'}>{KIND[e.kind]?.label ?? e.kind}</FChip>
                </span>
                <Muted>{dayLabel(e.at)} {timeOf(e.at)}</Muted>
              </div>
              <div style={{ fontSize: 13, color: FIELD.inkBody, marginTop: 3 }}>{e.text}</div>
              <Muted>{e.source} · {nameOf(e.by)}</Muted>
            </ListRow>
          ))}
          {rows.length > shown && (
            <button type="button" onClick={() => setShown(n => n + PAGE)} style={{ width: '100%', padding: '9px 12px', border: 'none', background: FIELD.surfaceSub, color: FIELD.accent, fontFamily: FIELD.fontSans, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              Show more
            </button>
          )}
        </FCard>
      )}
    </div>
  );
}
