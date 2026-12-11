'use client';

// Field Desk / My day (closer)
// A closer's visits for today, one at a time. The in-home report has to be
// filed before the next visit can start or a new one can be pulled.

import { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard, FChip, FStatTile } from './primitives';
import { newId, useField } from './FieldStore';
import { AddressLink, Empty, Hint, Label, Muted, Mono, RouteLinks, SectionHeader, Select, Toast, inputStyle, useToast } from './ui';
import { directionsUrl, routeUrls } from '../../../lib/sales-ops/field/directions';
import { closers, FINANCIERS, addDays, dayKey, nameOf } from '../../../lib/sales-ops/field/mock-data';
import { APPT_STATE, money, timeOf } from '../../../lib/sales-ops/field/labels';
import type { Appointment, ApptState, Deal, VisitReport } from '../../../lib/sales-ops/field/types';
import { useIsNarrow } from '../useBreakpoint';

const OUTCOMES: Array<{ id: VisitReport['outcome']; label: string }> = [
  { id: 'signed', label: 'Signed' },
  { id: 'no_sale', label: 'Sat, no sale' },
  { id: 'return_visit', label: 'Coming back' },
  { id: 'not_home', label: 'Nobody home' },
  { id: 'moved', label: 'They asked to move it' },
];

function hhmm(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function MyDayView() {
  const { state, update, stats, today } = useField();
  const narrow = useIsNarrow();
  const [me, setMe] = useState(() => closers()[0]?.id ?? '');
  const [toast, showToast] = useToast();

  const tKey = dayKey(today);
  const mine = state.appointments
    .filter(a => a.closerId === me && dayKey(new Date(a.start)) === tKey)
    .sort((a, b) => a.start.localeCompare(b.start));
  const active = mine.find(a => a.state === 'sitting' || a.state === 'report_due' || a.state === 'on_the_way');
  const needsReport = mine.find(a => a.state === 'sitting' || a.state === 'report_due');

  // Personal numbers, from shared entries (see lib/sales-ops/field/metrics.ts).
  const nums = useMemo(() => {
    const dow = (today.getDay() + 6) % 7;
    const weekStart = dayKey(addDays(today, -dow));
    const monthStart = dayKey(new Date(today.getFullYear(), today.getMonth(), 1));
    const acc = { weekSits: 0, weekSigned: 0, monthSits: 0, monthSigned: 0, monthKw: 0 };
    for (const s of stats) {
      if (s.repId !== me) continue;
      if (s.day >= weekStart) { acc.weekSits += s.sits; acc.weekSigned += s.signed; }
      if (s.day >= monthStart) { acc.monthSits += s.sits; acc.monthSigned += s.signed; acc.monthKw += s.kw; }
    }
    return acc;
  }, [stats, me, today]);
  const stops = mine.filter(a => !['canceled', 'moved', 'signed', 'no_sale', 'not_home'].includes(a.state)).map(a => ({ address: `${a.address}, ${a.city}, AZ` }));

  function patch(id: string, p: Partial<Appointment>) {
    update(s => ({ ...s, appointments: s.appointments.map(a => a.id === id ? { ...a, ...p } : a) }));
  }

  function getNext() {
    if (active) return;
    const soon = Date.now() - 30 * 60_000;
    const pool = state.appointments
      .filter(a => !a.closerId && a.state === 'open' && dayKey(new Date(a.start)) === tKey && new Date(a.start).getTime() >= soon)
      .sort((a, b) => a.start.localeCompare(b.start));
    const next = pool[0];
    if (!next) { showToast('No open visits left today that you can reach in time.'); return; }
    patch(next.id, { closerId: me, state: 'booked' });
    showToast(`${next.homeowner} at ${timeOf(next.start)} is yours.`);
  }

  function step(a: Appointment) {
    if (a.state === 'booked' || a.state === 'confirmed') patch(a.id, { state: 'on_the_way' });
    else if (a.state === 'on_the_way') patch(a.id, { state: 'sitting', arrivedAt: new Date().toISOString() });
    else if (a.state === 'sitting') patch(a.id, { state: 'report_due' });
  }

  const stepLabel: Partial<Record<ApptState, string>> = {
    booked: 'Head out', confirmed: 'Head out', on_the_way: "I'm here", sitting: 'Visit is over',
  };

  return (
    <div>
      <SectionHeader
        label="My day"
        sub={today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
        right={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Muted>Closer</Muted>
            <Select ariaLabel="Closer" value={me} onChange={setMe} options={closers().map(c => ({ id: c.id, label: c.name }))} />
          </div>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginBottom: 16 }}>
        <FStatTile label="Today" value={mine.filter(a => a.state !== 'canceled').length} accent />
        <FStatTile label="Sat this week" value={nums.weekSits} />
        <FStatTile label="Signed this week" value={nums.weekSigned} />
        <FStatTile label="Signed this month" value={nums.monthSigned} />
        <FStatTile label="kW this month" value={nums.monthKw.toFixed(1)} />
        <FStatTile label="Close rate" value={nums.monthSits ? `${Math.round((nums.monthSigned / nums.monthSits) * 100)}%` : '0%'} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <FCard
            title="Today's visits"
            titleRight={<span style={{ display: 'inline-flex', gap: 12, alignItems: 'center' }}><RouteLinks urls={routeUrls(stops)} /><FButton small onClick={getNext} disabled={!!active}>Get next visit</FButton></span>}
            noPad
          >
            {active && (
              <div style={{ padding: '8px 12px', background: FIELD.chipBg.warn, color: FIELD.chipText.warn, fontSize: 13 }}>
                {needsReport ? `Finish the report for ${active.homeowner} before taking another visit.` : `You are on the way to ${active.homeowner}.`}
              </div>
            )}
            {mine.length === 0 ? <div style={{ padding: 12 }}><Empty>No visits yet</Empty></div> : mine.map(a => {
              const blocked = !!active && active.id !== a.id;
              const lbl = stepLabel[a.state];
              return (
                <div key={a.id} style={{ padding: '11px 12px', borderBottom: `1px solid ${FIELD.line}`, borderLeft: active?.id === a.id ? `4px solid ${FIELD.accent}` : '4px solid transparent' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 0 }}>
                      <Mono style={{ fontSize: 13, fontWeight: 700 }}>{timeOf(a.start)}</Mono>
                      <div style={{ fontSize: 15, fontWeight: 600 }}>{a.homeowner}</div>
                      <Muted><AddressLink href={directionsUrl({ address: `${a.address}, ${a.city}, AZ` })}>{`${a.address}, ${a.city}`}</AddressLink></Muted>
                      {a.notes && <div style={{ fontSize: 12, color: FIELD.inkBody, marginTop: 4 }}>{a.notes}</div>}
                      <div style={{ fontSize: 12, color: FIELD.inkSubtle, marginTop: 4 }}>
                        {a.source === 'door' ? 'Door' : 'Phone'} set by {nameOf(a.setterId)}{a.monthlyBill ? ` · $${a.monthlyBill} ${a.utility} bill` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end', flexShrink: 0 }}>
                      <FChip variant={APPT_STATE[a.state].chip}>{APPT_STATE[a.state].label}</FChip>
                      {lbl && <FButton small variant={blocked ? 'ghost' : 'primary'} disabled={blocked} onClick={() => step(a)}>{lbl}</FButton>}
                    </div>
                  </div>
                </div>
              );
            })}
          </FCard>
        </div>

        <div>
          {needsReport ? (
            <ReportForm
              key={needsReport.id}
              appt={needsReport}
              onFiled={(report) => {
                const nextState: ApptState =
                  report.outcome === 'signed' ? 'signed'
                    : report.outcome === 'not_home' ? 'not_home'
                      : report.outcome === 'moved' ? 'moved'
                        : 'no_sale';
                update(s => {
                  const deals = [...s.deals];
                  if (report.outcome === 'signed' || report.outcome === 'return_visit') {
                    const deal: Deal = {
                      id: newId('dl'), homeowner: needsReport.homeowner, address: needsReport.address, city: needsReport.city,
                      status: report.outcome === 'signed' ? 'signed' : 'return_visit',
                      contractValue: report.contractValue ?? 0, kw: report.kw ?? 0, financier: report.financier ?? 'Not picked',
                      setterId: needsReport.setterId, closerId: me, source: needsReport.source, lastVisit: new Date().toISOString(),
                      nextVisit: null, enerfloId: '', sync: 'ok', campaignId: needsReport.campaignId,
                    };
                    deals.unshift(deal);
                  }
                  return {
                    ...s,
                    deals,
                    appointments: s.appointments.map(a => a.id === needsReport.id ? { ...a, state: nextState, report } : a),
                  };
                });
                showToast('Report filed. You can take your next visit.');
              }}
            />
          ) : (
            <FCard title="In-home report">
              <Muted>Opens at I&apos;m here<Hint>The report opens when you tap I&apos;m here at a visit. File it before taking the next one.</Hint></Muted>
              {mine.filter(a => a.report).length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <Label>Filed today</Label>
                  {mine.filter(a => a.report).map(a => (
                    <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '6px 0', borderBottom: `1px solid ${FIELD.lineLight}` }}>
                      <span>{a.homeowner}</span>
                      <span style={{ color: FIELD.inkSubtle }}>
                        {OUTCOMES.find(o => o.id === a.report!.outcome)?.label}{a.report!.contractValue ? ` · ${money(a.report!.contractValue)}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </FCard>
          )}
        </div>
      </div>
      <Toast text={toast} />
    </div>
  );
}

function ReportForm({ appt, onFiled }: { appt: Appointment; onFiled: (r: VisitReport) => void }) {
  const [arrived, setArrived] = useState(appt.arrivedAt ? hhmm(appt.arrivedAt) : hhmm(appt.start));
  const [outcome, setOutcome] = useState<VisitReport['outcome'] | ''>('');
  const [rating, setRating] = useState(0);
  const [notes, setNotes] = useState('');
  const [value, setValue] = useState('');
  const [kw, setKw] = useState('');
  const [fin, setFin] = useState(FINANCIERS[0]);

  const signed = outcome === 'signed';
  const ok = outcome !== '' && rating > 0 && (!signed || (Number(value) > 0 && Number(kw) > 0));

  return (
    <FCard title={`Report for ${appt.homeowner}`} titleRight={<Muted>{timeOf(appt.start)} visit</Muted>} accentTop={FIELD.warn}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <Label>Got there at</Label>
          <input type="time" value={arrived} onChange={e => setArrived(e.target.value)} style={{ ...inputStyle, width: 160 }} />
        </div>
        <div>
          <Label>How it went</Label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
            {OUTCOMES.map(o => (
              <button
                key={o.id}
                type="button"
                onClick={() => setOutcome(o.id)}
                style={{
                  padding: '10px 8px', minHeight: 44, borderRadius: FIELD.radius, cursor: 'pointer', fontFamily: FIELD.fontSans, fontSize: 14,
                  border: `1px solid ${outcome === o.id ? FIELD.accent : FIELD.lineHi}`,
                  background: outcome === o.id ? FIELD.accent : FIELD.surfaceSub,
                  color: outcome === o.id ? FIELD.accentInk : FIELD.ink,
                  fontWeight: outcome === o.id ? 700 : 400,
                }}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        {signed && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10 }}>
            <div><Label>Contract value</Label><input inputMode="numeric" value={value} onChange={e => setValue(e.target.value.replace(/[^0-9]/g, ''))} placeholder="34500" style={inputStyle} /></div>
            <div><Label>System kW</Label><input inputMode="decimal" value={kw} onChange={e => setKw(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="9.6" style={inputStyle} /></div>
            <div>
              <Label>Paid with</Label>
              <select value={fin} onChange={e => setFin(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
                {FINANCIERS.map(f => <option key={f} value={f} style={{ background: FIELD.surface }}>{f}</option>)}
              </select>
            </div>
          </div>
        )}
        <div>
          <Label>How good was the lead</Label>
          <div style={{ display: 'flex', gap: 6 }}>
            {[1, 2, 3, 4, 5].map(n => (
              <button
                key={n}
                type="button"
                aria-label={`${n} of 5`}
                onClick={() => setRating(n)}
                style={{
                  width: 44, height: 44, borderRadius: FIELD.radius, cursor: 'pointer', fontFamily: FIELD.fontMono, fontSize: 16, fontWeight: 700,
                  border: `1px solid ${n <= rating ? FIELD.accent : FIELD.lineHi}`,
                  background: n <= rating ? FIELD.accent : FIELD.surfaceSub,
                  color: n <= rating ? FIELD.accentInk : FIELD.inkBody,
                }}
              >
                {n}
              </button>
            ))}
          </div>
          <Muted>1 is a bad set, 5 is a great one. Goes back to the setter.</Muted>
        </div>
        <div>
          <Label optional>Notes</Label>
          <textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} style={{ ...inputStyle, resize: 'vertical' }} placeholder="What happened, what they need, when to come back" />
        </div>
        <FButton
          disabled={!ok}
          onClick={() => onFiled({
            arrivedAt: arrived, outcome: outcome as VisitReport['outcome'], rating, notes,
            contractValue: signed ? Number(value) : undefined, kw: signed ? Number(kw) : undefined, financier: signed ? fin : undefined,
            filedAt: new Date().toISOString(),
          })}
          style={{ minHeight: 44 }}
        >
          File report
        </FButton>
      </div>
    </FCard>
  );
}
