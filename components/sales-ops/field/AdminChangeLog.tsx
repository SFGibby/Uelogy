'use client';

// Plot / Admin / Change log. Every logged change (state.audit, newest first),
// filtered by person, kind of change and high risk, with a text search.
// Read only.

import { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FCard } from './primitives';
import { Empty, FilterChip, ListRow, Muted, SectionHeader, Select, inputStyle } from './ui';
import { useField } from './FieldStore';
import { dayLabel, timeOf } from '../../../lib/sales-ops/field/labels';
import { nameOf } from '../../../lib/sales-ops/field/mock-data';

const PAGE = 60;

export default function AdminChangeLog() {
  const { state } = useField();
  const [by, setBy] = useState('');
  const [action, setAction] = useState('');
  const [risky, setRisky] = useState(false);
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);

  const all = useMemo(() => [...state.audit].sort((a, b) => b.at.localeCompare(a.at)), [state.audit]);
  const people = Array.from(new Set(all.map(a => a.by))).map(id => ({ id, label: nameOf(id) })).sort((a, b) => a.label.localeCompare(b.label));
  const actions = Array.from(new Set(all.map(a => a.action))).sort();
  const needle = q.trim().toLowerCase();
  const rows = all.filter(a =>
    (!by || a.by === by) && (!action || a.action === action) && (!risky || a.highRisk)
    && (!needle || `${a.target} ${a.detail} ${a.action} ${nameOf(a.by)}`.toLowerCase().includes(needle)));

  return (
    <div>
      <SectionHeader label="Change log" sub={`${rows.length} of ${all.length} changes`} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
        <input aria-label="Search the log" placeholder="Search" value={q} onChange={e => { setQ(e.target.value); setShown(PAGE); }} style={{ ...inputStyle, width: 220, padding: '7px 10px', fontSize: 14 }} />
        <Select ariaLabel="Person" value={by} onChange={v => { setBy(v); setShown(PAGE); }} options={[{ id: '', label: 'Anyone' }, ...people]} />
        <Select ariaLabel="Kind of change" value={action} onChange={v => { setAction(v); setShown(PAGE); }} options={[{ id: '', label: 'Any change' }, ...actions.map(a => ({ id: a, label: a }))]} />
        <FilterChip active={risky} onClick={() => setRisky(r => !r)} count={all.filter(a => a.highRisk).length}>High risk only</FilterChip>
      </div>
      {rows.length === 0 ? <Empty>Nothing matches.</Empty> : (
        <FCard noPad>
          {rows.slice(0, shown).map(a => (
            <ListRow key={a.id} accent={a.highRisk ? FIELD.bad : undefined}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 14 }}><b>{nameOf(a.by)}</b> <span style={{ color: FIELD.inkMuted, fontFamily: FIELD.fontMono, fontSize: 12 }}>{a.action}</span> {a.target}</span>
                <Muted>{dayLabel(a.at)} {timeOf(a.at)}</Muted>
              </div>
              {a.detail && <div style={{ fontSize: 13, color: FIELD.inkBody, marginTop: 2 }}>{a.detail}</div>}
              {a.highRisk && <div style={{ fontSize: 11, fontWeight: 700, color: FIELD.bad, textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: 4 }}>High risk</div>}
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
