'use client';

// Shared "book a visit" form used from the door (Canvass) and the phone (Dialer).
// Warns when the slot is already crowded for that campaign.

import { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import { FilterChip, Label, inputStyle } from './ui';
import { useField } from './FieldStore';
import { addDays, campaignById, closers, dayKey } from '../../../lib/sales-ops/field/mock-data';

const TIMES = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00'];

function label12(t: string) {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export interface BookResult { start: string; notes: string; closerId: string | null }

export default function BookVisitForm({
  campaignId, onBook, onCancel, submitLabel = 'Book visit',
}: {
  campaignId: string;
  onBook: (r: BookResult) => void;
  onCancel: () => void;
  submitLabel?: string;
}) {
  const { state, today } = useField();
  const [dayOff, setDayOff] = useState(1);
  const [time, setTime] = useState('17:00');
  const [notes, setNotes] = useState('');
  const [closerId, setCloserId] = useState('');

  const start = useMemo(() => {
    const d = addDays(today, dayOff);
    const [h, m] = time.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  }, [today, dayOff, time]);

  const cap = campaignById(campaignId)?.hourlyCap ?? 99;
  const sameHour = state.appointments.filter(a =>
    a.campaignId === campaignId && a.state !== 'canceled' &&
    dayKey(new Date(a.start)) === dayKey(start) && new Date(a.start).getHours() === start.getHours(),
  ).length;
  const full = sameHour >= cap;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <Label>Day</Label>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[0, 1, 2, 3].map(o => (
            <FilterChip key={o} active={dayOff === o} onClick={() => setDayOff(o)}>
              {o === 0 ? 'Today' : o === 1 ? 'Tomorrow' : addDays(today, o).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
            </FilterChip>
          ))}
        </div>
      </div>
      <div>
        <Label>Time</Label>
        <select aria-label="Time" value={time} onChange={e => setTime(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
          {TIMES.map(t => <option key={t} value={t} style={{ background: FIELD.surface }}>{label12(t)}</option>)}
        </select>
        <div style={{ fontSize: 12, marginTop: 5, color: full ? FIELD.bad : FIELD.inkSubtle }}>
          {full
            ? `This hour already has ${sameHour} visits for this campaign. The cap is ${cap}. Pick another time.`
            : `${sameHour} of ${cap} visits booked in this hour for this campaign.`}
        </div>
      </div>
      <div>
        <Label optional>Closer</Label>
        <select aria-label="Closer" value={closerId} onChange={e => setCloserId(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
          <option value="" style={{ background: FIELD.surface }}>Leave open for dispatch</option>
          {closers().map(c => <option key={c.id} value={c.id} style={{ background: FIELD.surface }}>{c.name}</option>)}
        </select>
      </div>
      <div>
        <Label optional>Notes for the closer</Label>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Who will be home, gate code, what they care about" />
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <FButton variant="ghost" onClick={onCancel}>Back</FButton>
        <FButton disabled={full} onClick={() => onBook({ start: start.toISOString(), notes, closerId: closerId || null })}>{submitLabel}</FButton>
      </div>
    </div>
  );
}
