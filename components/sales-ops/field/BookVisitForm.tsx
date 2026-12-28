'use client';

// Shared "book a visit" form used from the door (Canvass) and the phone (Dialer).
// Times follow the company booking hours. Stops a slot that is already at the
// campaign's hourly cap, and warns about blocked time or a closer already booked.
// Also asks a few qualifying questions (panels already, roof age, OK to text).
//
// The caller builds the appointment in onBook and spreads `qualification` and
// `history` from the result onto it.

import { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import { FilterChip, Label, inputStyle } from './ui';
import { useField } from './FieldStore';
import { useActor } from './Actor';
import { addDays, closers, nameOf } from '../../../lib/sales-ops/field/mock-data';
import type { Appointment, Qualification } from '../../../lib/sales-ops/field/types';
import { blockSpan, checkSlot, hourOptions, label12 } from './VisitTools';

export interface BookResult {
  start: string;
  notes: string;
  closerId: string | null;
  qualification: Qualification;
  bookingMethod?: Appointment['bookingMethod'];
  history: NonNullable<Appointment['history']>; // the "Booked for..." line
}

export default function BookVisitForm({
  campaignId, onBook, onCancel, submitLabel = 'Book visit', method,
}: {
  campaignId: string;
  onBook: (r: BookResult) => void;
  onCancel: () => void;
  submitLabel?: string;
  method?: Appointment['bookingMethod']; // defaults from the visit's source
}) {
  const { state, today, now } = useField();
  const [me] = useActor();
  const times = hourOptions(state);
  const [dayOff, setDayOff] = useState(1);
  const [time, setTime] = useState(() => times.includes('17:00') ? '17:00' : times[times.length - 1] ?? '17:00');
  const [notes, setNotes] = useState('');
  const [closerId, setCloserId] = useState('');
  const [solar, setSolar] = useState<'' | 'none' | 'yes'>('');
  const [solarCo, setSolarCo] = useState('');
  const [solarYear, setSolarYear] = useState('');
  const [roofAge, setRoofAge] = useState('');
  const [okToText, setOkToText] = useState<boolean | null>(null);

  const start = useMemo(() => {
    const d = addDays(today, dayOff);
    const [h, m] = time.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  }, [today, dayOff, time]);

  const slot = checkSlot(state, campaignId, start, closerId || null);
  const { cap, count: sameHour, full } = slot;
  const past = start.getTime() < now - 15 * 60_000;

  function qualification(): Qualification {
    const q: Qualification = {};
    if (solar === 'none') q.existingSolar = null;
    if (solar === 'yes') q.existingSolar = { company: solarCo.trim(), year: solarYear ? Number(solarYear) : null };
    if (roofAge) q.roofAge = Number(roofAge);
    if (okToText !== null) q.okToText = okToText;
    return q;
  }

  function submit() {
    const startIso = start.toISOString();
    const what = `Booked for ${start.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} at ${label12(time)}${closerId ? ` with ${nameOf(closerId)}` : ''}`;
    onBook({ start: startIso, notes, closerId: closerId || null, qualification: qualification(), bookingMethod: method, history: [{ at: new Date().toISOString(), by: me, what }] });
  }

  const pill = (on: boolean) => ({
    flex: 1, minHeight: 40, borderRadius: FIELD.radius, cursor: 'pointer', fontFamily: FIELD.fontSans, fontSize: 14,
    border: `1px solid ${on ? FIELD.accent : FIELD.lineHi}`, background: on ? FIELD.accent : FIELD.surfaceSub,
    color: on ? FIELD.accentInk : FIELD.ink, fontWeight: on ? 700 : 400,
  });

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
          {times.map(t => <option key={t} value={t} style={{ background: FIELD.surface }}>{label12(t)}</option>)}
        </select>
        <div style={{ fontSize: 12, marginTop: 5, color: full ? FIELD.bad : FIELD.inkSubtle }}>
          {full
            ? `This hour already has ${sameHour} visits for this campaign. The cap is ${cap}. Pick another time.`
            : `${sameHour} of ${cap} visits booked in this hour for this campaign.`}
        </div>
        {past && <div style={{ fontSize: 12, marginTop: 4, color: FIELD.bad }}>That time has already passed today.</div>}
        {slot.blocks.map(bl => (
          <div key={bl.id} style={{ fontSize: 12, marginTop: 4, color: FIELD.warn }}>
            Heads up: {bl.userId ? nameOf(bl.userId) : 'nobody'} can take visits {blockSpan(bl)} ({bl.reason}).{bl.userId ? '' : ' It can still be booked but will need a closer later.'}
          </div>
        ))}
        {slot.closerBusy && <div style={{ fontSize: 12, marginTop: 4, color: FIELD.warn }}>{nameOf(closerId)} already has {slot.closerBusy.homeowner} close to this time.</div>}
      </div>
      <div>
        <Label optional>Closer</Label>
        <select aria-label="Closer" value={closerId} onChange={e => setCloserId(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
          <option value="" style={{ background: FIELD.surface }}>Leave open for dispatch</option>
          {closers().map(c => <option key={c.id} value={c.id} style={{ background: FIELD.surface }}>{c.name}</option>)}
        </select>
      </div>

      <div>
        <Label optional>Panels already on the roof?</Label>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" style={pill(solar === 'none')} onClick={() => setSolar(solar === 'none' ? '' : 'none')}>No panels</button>
          <button type="button" style={pill(solar === 'yes')} onClick={() => setSolar(solar === 'yes' ? '' : 'yes')}>Has panels</button>
        </div>
        {solar === 'yes' && (
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8, marginTop: 8 }}>
            <input aria-label="Solar company" value={solarCo} onChange={e => setSolarCo(e.target.value)} placeholder="Who put them in" maxLength={60} style={inputStyle} />
            <input aria-label="Year installed" inputMode="numeric" value={solarYear} onChange={e => setSolarYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))} placeholder="Year" style={inputStyle} />
          </div>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, alignItems: 'end' }}>
        <div>
          <Label optional>Roof age (years)</Label>
          <input aria-label="Roof age" inputMode="numeric" value={roofAge} onChange={e => setRoofAge(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))} placeholder="12" style={inputStyle} />
        </div>
        <div>
          <Label optional>OK to text?</Label>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" style={pill(okToText === true)} onClick={() => setOkToText(okToText === true ? null : true)}>Yes</button>
            <button type="button" style={pill(okToText === false)} onClick={() => setOkToText(okToText === false ? null : false)}>No</button>
          </div>
        </div>
      </div>

      <div>
        <Label optional>Notes for the closer</Label>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Who will be home, gate code, what they care about" />
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <FButton variant="ghost" onClick={onCancel}>Back</FButton>
        <FButton disabled={full || past} onClick={submit}>{submitLabel}</FButton>
      </div>
    </div>
  );
}
