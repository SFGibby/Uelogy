'use client';

// Field Desk / My day (closer)
// A closer's visits for today, one at a time. The in-home report has to be
// filed before the next visit can start or a new one can be pulled.
// The report asks the company survey and, when the setting is on, the
// required photos (only the file name is kept). A manager can reopen a filed
// report; it comes back here for the closer to fix and file again.
// Closers can block their own time from here too.

import { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard, FChip, FStatTile } from './primitives';
import { newId, useField } from './FieldStore';
import { useActor } from './Actor';
import { AddressLink, Drawer, Empty, Hint, Label, Muted, Mono, RouteLinks, SectionHeader, Select, Toast, inputStyle, useToast } from './ui';
import { directionsUrl, placeOf, routeUrls } from '../../../lib/sales-ops/field/directions';
import { closers, FINANCIERS, addDays, dayKey, nameOf } from '../../../lib/sales-ops/field/mock-data';
import { APPT_STATE, DONE_APPT, money, timeOf } from '../../../lib/sales-ops/field/labels';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { REQUIRED_PHOTOS } from '../../../lib/sales-ops/field/seed-extra';
import type { Appointment, ApptState, Deal, FieldState, SurveyQuestion, VisitReport } from '../../../lib/sales-ops/field/types';
import { useIsPlotNarrow } from '../useBreakpoint';
import { HOLDS_SLOT, READY_TO_GO, blocksOnDay, canDo, changeAppt, photosRequired, solarLine } from './VisitTools';
import { OUTCOME_LABEL, VisitBlockForm, VisitBlockList, reopenReport } from './VisitParts';

const OUTCOMES = (Object.keys(OUTCOME_LABEL) as Array<VisitReport['outcome']>).map(id => ({ id, label: OUTCOME_LABEL[id] }));

function hhmm(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function MyDayView() {
  const { state, update, stats, today, now } = useField();
  const [actor] = useActor();
  const narrow = useIsPlotNarrow();
  const [pickedMe, setMe] = useState('');
  // Default to whoever picked their name in the header, when they close.
  const me = pickedMe || (closers().some(c => c.id === actor) ? actor : closers()[0]?.id ?? '');
  const [toast, showToast] = useToast();
  const [blocking, setBlocking] = useState(false);
  const by = actor || me;

  const tKey = dayKey(today);
  const mine = state.appointments
    .filter(a => a.closerId === me && dayKey(new Date(a.start)) === tKey)
    .sort((a, b) => a.start.localeCompare(b.start));
  const active = mine.find(a => a.state === 'sitting' || a.state === 'report_due' || a.state === 'on_the_way');
  const needsReport = mine.find(a => a.state === 'sitting' || a.state === 'report_due')
    ?? state.appointments.find(a => a.closerId === me && a.state === 'report_due'); // a reopened report from another day
  const myBlocks = (state.blocks ?? []).filter(b => (b.userId === me || b.userId === null) && Date.parse(b.end) > now).sort((a, b) => a.start.localeCompare(b.start));
  const todayBlocks = blocksOnDay(myBlocks, tKey);
  const canReopen = canDo(state, actor, 'close.report_edit');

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
  const stops = mine.filter(a => !DONE_APPT.includes(a.state) || a.state === 'moved').map(placeOf);

  function act(id: string, what: string, p: Partial<Appointment>) {
    update(s => changeAppt(s, id, by, what, p));
  }

  function getNext() {
    if (active) return;
    const soon = Date.now() - 30 * 60_000;
    const pool = state.appointments
      .filter(a => !a.closerId && a.state === 'open' && dayKey(new Date(a.start)) === tKey && new Date(a.start).getTime() >= soon)
      .sort((a, b) => a.start.localeCompare(b.start));
    const next = pool[0];
    if (!next) { showToast('No open visits left today that you can reach in time.'); return; }
    act(next.id, `${nameOf(me)} took it from the open list`, { closerId: me, state: 'booked' });
    showToast(`${next.homeowner} at ${timeOf(next.start)} is yours.`);
  }

  function step(a: Appointment) {
    if (READY_TO_GO.includes(a.state)) act(a.id, 'Closer headed out', { state: 'on_the_way' });
    else if (a.state === 'on_the_way') act(a.id, 'Closer got there', { state: 'sitting', arrivedAt: new Date().toISOString() });
    else if (a.state === 'sitting') act(a.id, 'Visit ended, report due', { state: 'report_due' });
  }

  const stepLabel: Partial<Record<ApptState, string>> = {
    booked: 'Head out', confirmed: 'Head out', moved: 'Head out', on_the_way: "I'm here", sitting: 'Visit is over',
  };

  function file(appt: Appointment, report: VisitReport) {
    const nextState: ApptState =
      report.outcome === 'signed' ? 'signed'
        : report.outcome === 'not_home' ? 'not_home'
          : report.outcome === 'moved' ? 'moved'
            : 'no_sale';
    const refile = !!appt.report;
    update(s0 => {
      let deals = s0.deals;
      const wantsDeal = report.outcome === 'signed' || report.outcome === 'return_visit';
      const existing = refile ? s0.deals.find(d => d.homeowner === appt.homeowner && d.address === appt.address && d.closerId === (appt.closerId ?? me)) : undefined;
      if (wantsDeal && existing) {
        deals = s0.deals.map(d => d === existing ? {
          ...d, status: report.outcome === 'signed' ? 'signed' : 'return_visit',
          contractValue: report.contractValue ?? 0, kw: report.kw ?? 0, financier: report.financier ?? d.financier,
        } : d);
      } else if (wantsDeal) {
        const deal: Deal = {
          id: newId('dl'), homeowner: appt.homeowner, address: appt.address, city: appt.city,
          status: report.outcome === 'signed' ? 'signed' : 'return_visit',
          contractValue: report.contractValue ?? 0, kw: report.kw ?? 0, financier: report.financier ?? 'Not picked',
          setterId: appt.setterId, closerId: appt.closerId ?? me, source: appt.source, lastVisit: new Date().toISOString(),
          nextVisit: null, enerfloId: '', sync: 'ok', campaignId: appt.campaignId,
        };
        deals = [deal, ...s0.deals];
      }
      let s: FieldState = changeAppt({ ...s0, deals }, appt.id, by, refile ? `Filed the report again: ${OUTCOME_LABEL[report.outcome]}` : `Filed report: ${OUTCOME_LABEL[report.outcome]}`, { state: nextState, report });
      if (refile) s = addAudit(s, by, 'report.edit', appt.homeowner, `Changed a filed report. Was ${OUTCOME_LABEL[appt.report!.outcome]}, now ${OUTCOME_LABEL[report.outcome]}.`, true);
      return s;
    });
    showToast(refile ? 'Report filed again.' : 'Report filed. You can take your next visit.');
  }

  return (
    <div>
      <SectionHeader
        label="My day"
        sub={today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
        right={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Muted>Closer</Muted>
            <Select ariaLabel="Closer" value={me} onChange={setMe} options={closers().map(c => ({ id: c.id, label: c.name }))} />
            <FButton small variant="ghost" onClick={() => setBlocking(true)}>Block my time</FButton>
          </div>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(3, minmax(0, 1fr))' : 'repeat(auto-fit, minmax(120px, 1fr))', gap: narrow ? 8 : 10, marginBottom: 16 }}>
        <FStatTile label="Today" value={mine.filter(HOLDS_SLOT).length} accent />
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
                {needsReport ? `Finish the report for ${needsReport.homeowner} before taking another visit.` : `You are on the way to ${active.homeowner}.`}
              </div>
            )}
            {todayBlocks.map(bl => (
              <div key={bl.id} style={{ padding: '8px 12px', borderBottom: `1px solid ${FIELD.line}`, fontSize: 13, color: FIELD.inkBody, background: 'repeating-linear-gradient(135deg, rgba(255,255,255,0.03) 0 6px, transparent 6px 12px)' }}>
                <Mono style={{ fontWeight: 700 }}>{timeOf(bl.start)} to {timeOf(bl.end)}</Mono> · Blocked: {bl.reason}
              </div>
            ))}
            {mine.length === 0 ? <div style={{ padding: 12 }}><Empty>No visits yet</Empty></div> : mine.map(a => {
              const blocked = !!active && active.id !== a.id;
              const lbl = stepLabel[a.state];
              const q = a.qualification;
              const facts = [
                a.monthlyBill ? `$${a.monthlyBill} ${a.utility} bill` : '',
                a.hasBattery ? 'Has a battery' : '',
                q?.existingSolar !== undefined ? (q.existingSolar ? `Panels: ${solarLine(a)}` : 'No panels yet') : '',
                q?.roofAge != null ? `Roof ${q.roofAge} yrs` : '',
                q?.okToText === true ? 'OK to text' : q?.okToText === false ? 'Call, do not text' : '',
              ].filter(Boolean);
              const last = a.history?.[a.history.length - 1];
              return (
                <div key={a.id} style={{ padding: '11px 12px', borderBottom: `1px solid ${FIELD.line}`, borderLeft: active?.id === a.id ? `4px solid ${FIELD.accent}` : '4px solid transparent', opacity: HOLDS_SLOT(a) ? 1 : 0.55 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 0 }}>
                      <Mono style={{ fontSize: 13, fontWeight: 700 }}>{timeOf(a.start)}</Mono>
                      <div style={{ fontSize: 15, fontWeight: 600 }}>{a.homeowner}</div>
                      <Muted><AddressLink href={directionsUrl(placeOf(a))}>{`${a.address}, ${a.city}`}</AddressLink></Muted>
                      {a.phone && <div style={{ fontSize: 13, marginTop: 2 }}><a href={`tel:${a.phone.replace(/[^0-9+]/g, '')}`} style={{ color: FIELD.accent, textDecoration: 'none' }}><Mono>{a.phone}</Mono></a></div>}
                      {a.notes && <div style={{ fontSize: 12, color: FIELD.inkBody, marginTop: 4 }}>{a.notes}</div>}
                      <div style={{ fontSize: 12, color: FIELD.inkSubtle, marginTop: 4 }}>
                        {a.source === 'door' ? 'Door' : 'Phone'} set by {nameOf(a.setterId)}
                      </div>
                      {facts.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                          {facts.map(f => <span key={f} style={{ fontSize: 11, padding: '2px 7px', borderRadius: FIELD.radius, background: FIELD.surfaceSub, color: FIELD.inkBody }}>{f}</span>)}
                        </div>
                      )}
                      {last && <div style={{ fontSize: 11, color: FIELD.inkSubtle, marginTop: 6 }}>Last change: {last.what}</div>}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end', flexShrink: 0 }}>
                      <FChip variant={APPT_STATE[a.state].chip}>{APPT_STATE[a.state].label}</FChip>
                      {lbl && <FButton variant={blocked ? 'ghost' : 'primary'} disabled={blocked} onClick={() => step(a)} style={{ minHeight: 44 }}>{lbl}</FButton>}
                    </div>
                  </div>
                </div>
              );
            })}
          </FCard>
          {myBlocks.length > 0 && (
            <FCard title="My blocked time">
              <VisitBlockList blocks={myBlocks} />
            </FCard>
          )}
        </div>

        <div style={{ order: narrow && needsReport ? -1 : 0 }}>
          {needsReport ? (
            <ReportForm key={`${needsReport.id}-${needsReport.report?.filedAt ?? 'new'}`} appt={needsReport} survey={state.survey ?? []} photosOn={photosRequired(state)} onFiled={r => file(needsReport, r)} />
          ) : (
            <FCard title="In-home report">
              <Muted>Opens at I&apos;m here<Hint>The report opens when you tap I&apos;m here at a visit. File it before taking the next one.</Hint></Muted>
              {mine.filter(a => a.report).length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <Label>Filed today</Label>
                  {mine.filter(a => a.report).map(a => (
                    <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 13, padding: '6px 0', borderBottom: `1px solid ${FIELD.lineLight}` }}>
                      <span style={{ flex: 1 }}>{a.homeowner}</span>
                      <span style={{ color: FIELD.inkSubtle }}>
                        {OUTCOME_LABEL[a.report!.outcome]}{a.report!.contractValue ? ` · ${money(a.report!.contractValue)}` : ''}
                      </span>
                      {canReopen && <FButton small variant="ghost" onClick={() => { update(s => reopenReport(s, a, actor)); showToast(`Report for ${a.homeowner} is open again.`); }}>Reopen</FButton>}
                    </div>
                  ))}
                  {!canReopen && <Muted style={{ display: 'block', marginTop: 8 }}>Need to fix one? Ask a manager to reopen it.</Muted>}
                </div>
              )}
            </FCard>
          )}
        </div>
      </div>
      {blocking && (
        <Drawer title="Block my time" sub={`${nameOf(me)} will not get visits in these hours.`} onClose={() => setBlocking(false)}>
          <VisitBlockForm onlyUserId={me} onDone={msg => { setBlocking(false); showToast(msg); }} />
        </Drawer>
      )}
      <Toast text={toast} />
    </div>
  );
}

const pillStyle = (on: boolean) => ({
  padding: '10px 8px', minHeight: 44, borderRadius: FIELD.radius, cursor: 'pointer', fontFamily: FIELD.fontSans, fontSize: 14,
  border: `1px solid ${on ? FIELD.accent : FIELD.lineHi}`,
  background: on ? FIELD.accent : FIELD.surfaceSub,
  color: on ? FIELD.accentInk : FIELD.ink,
  fontWeight: on ? 700 : 400,
});

function SurveyField({ q, value, onChange }: { q: SurveyQuestion; value: string; onChange: (v: string) => void }) {
  if (q.kind === 'yesno' || q.kind === 'choice') {
    const opts = q.kind === 'yesno' ? ['Yes', 'No'] : q.options ?? [];
    return (
      <div role="radiogroup" aria-label={q.label} style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(opts.length, 3)}, minmax(0, 1fr))`, gap: 6 }}>
        {opts.map(o => <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(value === o ? '' : o)} style={pillStyle(value === o)}>{o}</button>)}
      </div>
    );
  }
  if (q.kind === 'number') {
    return <input aria-label={q.label} inputMode="decimal" value={value} onChange={e => onChange(e.target.value.replace(/[^0-9.]/g, ''))} style={inputStyle} />;
  }
  return <textarea aria-label={q.label} rows={2} value={value} onChange={e => onChange(e.target.value)} style={{ ...inputStyle, resize: 'vertical' }} />;
}

type Photo = NonNullable<VisitReport['photos']>[number];

function PhotoRow({ kind, photo, onPick, onClear }: { kind: string; photo?: Photo; onPick: (name: string) => void; onClear: () => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: `1px solid ${FIELD.line}` }}>
      <span aria-hidden style={{ width: 18, height: 18, borderRadius: 9, flexShrink: 0, border: `2px solid ${photo ? FIELD.good : FIELD.lineHi}`, background: photo ? FIELD.good : 'transparent' }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14 }}>{kind}</div>
        {photo && <Muted style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{photo.name}</Muted>}
      </div>
      {photo && <FButton small variant="ghost" onClick={onClear}>Redo</FButton>}
      {!photo && (
        <label style={{ ...pillStyle(false), padding: '8px 14px', minHeight: 0, fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center' }}>
          Take photo
          <input
            type="file"
            accept="image/*"
            capture="environment"
            aria-label={`Photo: ${kind}`}
            style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
            onChange={e => { const f = e.target.files?.[0]; if (f) onPick(f.name); e.target.value = ''; }}
          />
        </label>
      )}
    </div>
  );
}

function ReportForm({ appt, survey, photosOn, onFiled }: { appt: Appointment; survey: SurveyQuestion[]; photosOn: boolean; onFiled: (r: VisitReport) => void }) {
  const prev = appt.report;
  const [arrived, setArrived] = useState(prev?.arrivedAt ?? (appt.arrivedAt ? hhmm(appt.arrivedAt) : hhmm(appt.start)));
  const [outcome, setOutcome] = useState<VisitReport['outcome'] | ''>(prev?.outcome ?? '');
  const [rating, setRating] = useState(prev?.rating ?? 0);
  const [notes, setNotes] = useState(prev?.notes ?? '');
  const [value, setValue] = useState(prev?.contractValue ? String(prev.contractValue) : '');
  const [kw, setKw] = useState(prev?.kw ? String(prev.kw) : '');
  const [fin, setFin] = useState(prev?.financier ?? FINANCIERS[0]);
  const [answers, setAnswers] = useState<Record<string, string>>(prev?.answers ?? {});
  const [photos, setPhotos] = useState<Photo[]>(prev?.photos ?? []);

  const signed = outcome === 'signed';
  const sat = outcome !== 'not_home' && outcome !== '';
  // Nobody home means no survey and no inside photos, just the front of the home.
  const missingQs = sat ? survey.filter(q => q.required && !(answers[q.id] ?? '').trim()) : [];
  const neededPhotos = photosOn ? (sat ? REQUIRED_PHOTOS : REQUIRED_PHOTOS.slice(0, 1)) : [];
  const missingPhotos = neededPhotos.filter(k => !photos.some(p => p.kind === k));
  const basicsOk = outcome !== '' && rating > 0 && (!signed || (Number(value) > 0 && Number(kw) > 0));
  const ok = basicsOk && missingQs.length === 0 && missingPhotos.length === 0;

  const why = !outcome ? 'Pick how it went.'
    : rating === 0 ? 'Rate the lead.'
      : signed && !(Number(value) > 0 && Number(kw) > 0) ? 'Add the contract value and size.'
        : missingQs.length ? `Answer: ${missingQs.map(q => q.label).join(', ')}.`
          : missingPhotos.length ? `Photos still needed: ${missingPhotos.join(', ')}.` : '';

  const addPhoto = (kind: string, name: string) => setPhotos(ps => [...ps.filter(p => p.kind !== kind), { kind, name, at: new Date().toISOString() }]);

  return (
    <FCard title={`Report for ${appt.homeowner}`} titleRight={<Muted>{timeOf(appt.start)} visit</Muted>} accentTop={FIELD.warn}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {prev && (
          <div style={{ padding: '8px 10px', borderRadius: FIELD.radius, background: FIELD.chipBg.warn, color: FIELD.chipText.warn, fontSize: 13 }}>
            {prev.reopenedBy ? `${nameOf(prev.reopenedBy)} reopened this report.` : 'This report was reopened.'} Fix what is needed and file it again.
          </div>
        )}
        <div>
          <Label>Got there at</Label>
          <input type="time" aria-label="Got there at" value={arrived} onChange={e => setArrived(e.target.value)} style={{ ...inputStyle, width: 160 }} />
        </div>
        <div>
          <Label>How it went</Label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
            {OUTCOMES.map(o => (
              <button key={o.id} type="button" onClick={() => setOutcome(o.id)} style={pillStyle(outcome === o.id)}>{o.label}</button>
            ))}
          </div>
        </div>
        {signed && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10 }}>
            <div><Label>Contract value</Label><input aria-label="Contract value" inputMode="numeric" value={value} onChange={e => setValue(e.target.value.replace(/[^0-9]/g, ''))} placeholder="34500" style={inputStyle} /></div>
            <div><Label>System kW</Label><input aria-label="System kW" inputMode="decimal" value={kw} onChange={e => setKw(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="9.6" style={inputStyle} /></div>
            <div>
              <Label>Paid with</Label>
              <select aria-label="Paid with" value={fin} onChange={e => setFin(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
                {FINANCIERS.map(f => <option key={f} value={f} style={{ background: FIELD.surface }}>{f}</option>)}
              </select>
            </div>
          </div>
        )}
        {sat && survey.map(q => (
          <div key={q.id}>
            <Label optional={!q.required}>{q.label}</Label>
            <SurveyField q={q} value={answers[q.id] ?? ''} onChange={v => setAnswers(a => ({ ...a, [q.id]: v }))} />
          </div>
        ))}
        {outcome !== '' && (photosOn || photos.length > 0) && (
          <div>
            <Label optional={!photosOn}>Photos</Label>
            {(photosOn ? neededPhotos : REQUIRED_PHOTOS).map(k => (
              <PhotoRow key={k} kind={k} photo={photos.find(p => p.kind === k)} onPick={n => addPhoto(k, n)} onClear={() => setPhotos(ps => ps.filter(p => p.kind !== k))} />
            ))}
            <Muted style={{ display: 'block', marginTop: 6 }}>Only the file name and time are saved with the report.</Muted>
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
          <textarea aria-label="Notes" rows={3} value={notes} onChange={e => setNotes(e.target.value)} style={{ ...inputStyle, resize: 'vertical' }} placeholder="What happened, what they need, when to come back" />
        </div>
        {!ok && why && <Muted style={{ color: FIELD.warn }}>{why}</Muted>}
        <FButton
          disabled={!ok}
          onClick={() => onFiled({
            arrivedAt: arrived, outcome: outcome as VisitReport['outcome'], rating, notes,
            contractValue: signed ? Number(value) : undefined, kw: signed ? Number(kw) : undefined, financier: signed ? fin : undefined,
            filedAt: new Date().toISOString(),
            answers: sat ? Object.fromEntries(Object.entries(answers).filter(([id, v]) => v.trim() && survey.some(q => q.id === id))) : {},
            photos,
            ...(prev?.reopenedBy ? { reopenedBy: prev.reopenedBy } : {}),
          })}
          style={{ minHeight: 48 }}
        >
          {prev ? 'File it again' : 'File report'}
        </FButton>
      </div>
    </FCard>
  );
}
