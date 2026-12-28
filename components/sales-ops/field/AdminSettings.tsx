'use client';

// Plot / Admin / Settings. Company-wide values (visit hours, call hours,
// retry limits...). Every change needs a short reason; it is kept in
// settings.history and the change log. History is capped at the newest 200.

import { useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard } from './primitives';
import { Empty, Hint, Label, ListRow, Muted, Mono, SectionHeader, inputStyle, Toast, useToast } from './ui';
import { useField } from './FieldStore';
import { useActor } from './Actor';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { SETTING_LABELS } from '../../../lib/sales-ops/field/seed-extra';
import { dayLabel, timeOf } from '../../../lib/sales-ops/field/labels';
import { nameOf } from '../../../lib/sales-ops/field/mock-data';

type Val = string | number | boolean;
const show = (v: Val | undefined) => v === true ? 'Yes' : v === false ? 'No' : v === undefined ? '' : String(v);

export default function AdminSettings() {
  const { state, update } = useField();
  const [me] = useActor();
  const [toast, say] = useToast();
  const [editKey, setEditKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<Val>('');
  const [why, setWhy] = useState('');
  const values = state.settings.values;
  const keys = Array.from(new Set([...Object.keys(SETTING_LABELS), ...Object.keys(values)]));
  const label = (k: string) => SETTING_LABELS[k] ?? k;

  function start(k: string) { setEditKey(k); setDraft(values[k] ?? ''); setWhy(''); }

  function save() {
    if (!editKey || !why.trim()) return;
    const from = values[editKey];
    const to = typeof from === 'number' ? Number(draft) : draft;
    if (typeof to === 'number' && !Number.isFinite(to)) return;
    if (to === from) { setEditKey(null); return; }
    const k = editKey;
    update(s => {
      const entry = { key: k, from: show(from), to: show(to), by: me, at: new Date().toISOString(), why: why.trim() };
      const settings = { values: { ...s.settings.values, [k]: to }, history: [entry, ...s.settings.history].slice(0, 200) };
      return addAudit({ ...s, settings }, me, 'settings.update', label(k), `${show(from)} to ${show(to)}. Why: ${why.trim()}`);
    });
    say('Setting saved');
    setEditKey(null);
  }

  return (
    <div>
      <SectionHeader label="Settings" sub={<>Company-wide<Hint>Each change asks why, so the next person knows what happened.</Hint></>} />
      <FCard noPad>
        {keys.map(k => {
          const v = values[k];
          const editing = editKey === k;
          return (
            <ListRow key={k}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 14 }}>{label(k)}</span>
                {!editing && (
                  <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <Mono style={{ fontSize: 15, color: FIELD.accent }}>{show(v)}</Mono>
                    <FButton small variant="ghost" onClick={() => start(k)}>Change</FButton>
                  </span>
                )}
              </div>
              {editing && (
                <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                  {typeof v === 'boolean' ? (
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
                      <input type="checkbox" checked={draft === true} onChange={e => setDraft(e.target.checked)} /> {draft ? 'Yes' : 'No'}
                    </label>
                  ) : (
                    <input aria-label={label(k)} value={String(draft)} inputMode={typeof v === 'number' ? 'numeric' : undefined} maxLength={60}
                      onChange={e => setDraft(typeof v === 'number' ? e.target.value.replace(/[^0-9.-]/g, '') : e.target.value)} style={{ ...inputStyle, maxWidth: 220 }} />
                  )}
                  <div>
                    <Label>Why the change</Label>
                    <input aria-label="Why the change" value={why} maxLength={200} placeholder="For example: summer heat, earlier start" onChange={e => setWhy(e.target.value)} style={inputStyle} />
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <FButton small disabled={!why.trim() || (typeof v === 'number' && String(draft).trim() === '')} onClick={save}>Save</FButton>
                    <FButton small variant="ghost" onClick={() => setEditKey(null)}>Cancel</FButton>
                  </div>
                </div>
              )}
            </ListRow>
          );
        })}
      </FCard>

      <div style={{ marginTop: 22 }}>
        <SectionHeader label="History" sub={`${state.settings.history.length} changes`} />
        {state.settings.history.length === 0 ? <Empty>No changes yet.</Empty> : (
          <FCard noPad>
            {state.settings.history.map((h, i) => (
              <ListRow key={`${h.at}-${i}`}>
                <div style={{ fontSize: 14 }}><b>{label(h.key)}</b>: <Mono>{h.from}</Mono> to <Mono style={{ color: FIELD.accent }}>{h.to}</Mono></div>
                <div style={{ fontSize: 13, color: FIELD.inkBody, marginTop: 2 }}>{h.why}</div>
                <Muted>{nameOf(h.by)} · {dayLabel(h.at)} {timeOf(h.at)}</Muted>
              </ListRow>
            ))}
          </FCard>
        )}
      </div>
      <Toast text={toast} />
    </div>
  );
}
