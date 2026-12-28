'use client';

// Plot / Visits: pieces shared by Calendar and My day.
// Blocking time off, the list of blocks, a visit's history, the setter's
// qualifying notes and a filed report with its reopen button.

import { useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FChip } from './primitives';
import { newId, useField } from './FieldStore';
import { useActor } from './Actor';
import { FilterChip, KV, Label, Muted, Mono, inputStyle } from './ui';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { addDays, closers, nameOf } from '../../../lib/sales-ops/field/mock-data';
import { money } from '../../../lib/sales-ops/field/labels';
import type { Appointment, CalendarBlock, FieldState, VisitReport } from '../../../lib/sales-ops/field/types';
import { METHOD_LABEL, blockSpan, blockWho, canDo, changeAppt, solarLine } from './VisitTools';

export const OUTCOME_LABEL: Record<VisitReport['outcome'], string> = {
  signed: 'Signed',
  no_sale: 'Sat, no sale',
  return_visit: 'Coming back',
  not_home: 'Nobody home',
  moved: 'They asked to move it',
};

// ---------------------------------------------------------------------------
// Block time

export function VisitBlockForm({ onlyUserId, startOffset = 0, onDone }: { onlyUserId?: string; startOffset?: number; onDone: (msg: string) => void }) {
  const { update, today } = useField();
  const [me] = useActor();
  const [who, setWho] = useState<string>(onlyUserId ?? '');
  const [dayOff, setDayOff] = useState(startOffset);
  const [from, setFrom] = useState('12:00');
  const [to, setTo] = useState('14:00');
  const [reason, setReason] = useState('');

  const at = (t: string) => {
    const d = addDays(today, dayOff);
    const [h, m] = t.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  };
  const start = at(from);
  const end = at(to);
  const ok = end > start && reason.trim().length > 0;

  function save() {
    if (!ok) return;
    const bl: CalendarBlock = { id: newId('bl'), userId: who || null, start: start.toISOString(), end: end.toISOString(), reason: reason.trim(), by: me };
    const whoName = bl.userId ? nameOf(bl.userId) : 'everyone';
    update(s => addAudit({ ...s, blocks: [...(s.blocks ?? []), bl] }, me, 'calendar.block', whoName, `${start.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}, ${blockSpan(bl)}: ${bl.reason}`));
    onDone(`Blocked ${blockSpan(bl)} for ${whoName}.`);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {!onlyUserId && (
        <div>
          <Label>Who is out</Label>
          <select aria-label="Who is out" value={who} onChange={e => setWho(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
            <option value="" style={{ background: FIELD.surface }}>Everyone (no visits at all)</option>
            {closers().map(c => <option key={c.id} value={c.id} style={{ background: FIELD.surface }}>{c.name}</option>)}
          </select>
        </div>
      )}
      <div>
        <Label>Day</Label>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[0, 1, 2, 3, 4, 5, 6].map(o => (
            <FilterChip key={o} active={dayOff === o} onClick={() => setDayOff(o)}>
              {o === 0 ? 'Today' : o === 1 ? 'Tomorrow' : addDays(today, o).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}
            </FilterChip>
          ))}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div><Label>From</Label><input aria-label="From" type="time" step={900} value={from} onChange={e => setFrom(e.target.value)} style={inputStyle} /></div>
        <div><Label>Until</Label><input aria-label="Until" type="time" step={900} value={to} onChange={e => setTo(e.target.value)} style={inputStyle} /></div>
      </div>
      {end <= start && <Muted style={{ color: FIELD.bad }}>The end has to be after the start.</Muted>}
      <div>
        <Label>Why</Label>
        <input aria-label="Reason" value={reason} onChange={e => setReason(e.target.value)} maxLength={120} placeholder="Doctor, training, car in the shop" style={inputStyle} />
      </div>
      <FButton disabled={!ok} onClick={save} style={{ minHeight: 44 }}>Block this time</FButton>
    </div>
  );
}

export function VisitBlockList({ blocks, emptyText = 'Nothing blocked.' }: { blocks: CalendarBlock[]; emptyText?: string }) {
  const { update } = useField();
  const [me] = useActor();
  if (blocks.length === 0) return <Muted>{emptyText}</Muted>;
  function remove(bl: CalendarBlock) {
    update(s => addAudit({ ...s, blocks: (s.blocks ?? []).filter(b => b.id !== bl.id) }, me, 'calendar.unblock', bl.userId ? nameOf(bl.userId) : 'everyone', `Removed ${blockSpan(bl)}: ${bl.reason}`));
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {blocks.map(bl => (
        <div key={bl.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 0', borderBottom: `1px solid ${FIELD.line}` }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{blockWho(bl, nameOf)} · <Mono style={{ fontWeight: 400 }}>{new Date(bl.start).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}, {blockSpan(bl)}</Mono></div>
            <Muted>{bl.reason}{bl.by ? ` · added by ${nameOf(bl.by)}` : ''}</Muted>
          </div>
          <FButton small variant="ghost" onClick={() => remove(bl)} aria-label={`Remove block: ${bl.reason}`}>Remove</FButton>
        </div>
      ))}
    </div>
  );
}

// A thin striped strip used inside a calendar column.
export function VisitBlockStrip({ bl }: { bl: CalendarBlock }) {
  return (
    <div
      title={bl.reason}
      style={{
        borderRadius: FIELD.radius, padding: '6px 10px', fontSize: 12, color: FIELD.inkBody,
        border: `1px dashed ${FIELD.lineHi}`,
        background: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.04) 0 6px, transparent 6px 12px)',
      }}
    >
      <Mono style={{ fontWeight: 700 }}>{blockSpan(bl)}</Mono>
      <div>{bl.userId ? '' : 'Everyone: '}{bl.reason}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Visit info

export function qualificationRows(a: Appointment): Array<[string, string]> {
  const q = a.qualification;
  return [
    ['Booked', a.bookingMethod ? METHOD_LABEL[a.bookingMethod] : a.source === 'door' ? 'At the door' : 'By phone'],
    ['Panels already', solarLine(a)],
    ['Roof age', q?.roofAge != null ? `${q.roofAge} years` : 'Not asked'],
    ['OK to text', q?.okToText === undefined ? 'Not asked' : q.okToText ? 'Yes' : 'No'],
  ];
}

export function VisitHistory({ appt }: { appt: Appointment }) {
  const rows = [...(appt.history ?? [])].reverse();
  return (
    <div>
      <Label>History</Label>
      {rows.length === 0 ? <Muted>Booked {new Date(appt.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}. No changes since.</Muted> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
          {rows.map((h, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '118px 1fr', gap: 10, padding: '6px 0', borderBottom: `1px solid ${FIELD.line}`, fontSize: 13 }}>
              <Mono style={{ fontSize: 12, color: FIELD.inkSubtle, whiteSpace: 'nowrap' }}>{new Date(h.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Mono>
              <div><span style={{ color: FIELD.ink }}>{h.what}</span> <Muted>· {nameOf(h.by)}</Muted></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Reopen a filed report so the closer can fix it. High risk, audited.
export function reopenReport(s: FieldState, a: Appointment, by: string): FieldState {
  const s1 = changeAppt(s, a.id, by, 'Reopened the report for changes', {
    state: 'report_due',
    report: a.report ? { ...a.report, reopenedBy: by } : a.report,
  });
  return addAudit(s1, by, 'report.reopen', a.homeowner, `Reopened the filed report (${a.report ? OUTCOME_LABEL[a.report.outcome] : 'no outcome'}) so ${nameOf(a.closerId)} can edit it.`, true);
}

export function VisitReportSummary({ appt, onReopened }: { appt: Appointment; onReopened?: () => void }) {
  const { state, update } = useField();
  const [me] = useActor();
  const r = appt.report;
  if (!r) return null;
  const allowed = canDo(state, me, 'close.report_edit');
  const filed = appt.state !== 'report_due';
  const qs = state.survey ?? [];
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <Label>In-home report</Label>
        {!filed ? <FChip variant="warn">Reopened</FChip> : r.reopenedBy ? <FChip variant="mute">Edited after reopen</FChip> : null}
      </div>
      <KV rows={[
        ['Result', OUTCOME_LABEL[r.outcome]],
        ['Got there', r.arrivedAt],
        ['Lead rating', `${r.rating} of 5`],
        ...(r.contractValue ? [['Contract', `${money(r.contractValue)}${r.kw ? `, ${r.kw} kW` : ''}${r.financier ? `, ${r.financier}` : ''}`] as [string, string]] : []),
        ...qs.filter(q => r.answers?.[q.id]).map(q => [q.label, r.answers![q.id]] as [string, string]),
        ['Photos', r.photos?.length ? r.photos.map(p => p.kind).join(', ') : 'None'],
        ['Notes', r.notes || 'None'],
        ['Filed', new Date(r.filedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })],
      ]} />
      {filed && allowed && (
        <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <FButton small variant="ghost" onClick={() => { update(s => reopenReport(s, appt, me)); onReopened?.(); }}>Reopen for changes</FButton>
          <Muted>Sends it back to {nameOf(appt.closerId)} to fix and file again. Logged.</Muted>
        </div>
      )}
    </div>
  );
}
