'use client';

// Field Desk / Dialer
// Work the call queue one lead at a time. Log the result, schedule callbacks,
// book visits by phone. Do-not-contact households never show in the queue.
// No real calls or texts go out; the follow-up text is a preview.

import { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard, FChip, FStatTile } from './primitives';
import { newId, useField } from './FieldStore';
import BookVisitForm from './BookVisitForm';
import { Divider, Empty, Label, ListRow, Muted, Mono, SectionHeader, Segmented, Select, Toast, inputStyle, useToast } from './ui';
import { dialers, addDays, campaignById, dayKey, nameOf } from '../../../lib/sales-ops/field/mock-data';
import { APPT_STATE, CALL_OUTCOME, dayLabel, timeOf } from '../../../lib/sales-ops/field/labels';
import type { Appointment, CallLog, CallOutcome, Lead } from '../../../lib/sales-ops/field/types';
import { useIsNarrow } from '../useBreakpoint';

const FINAL: CallOutcome[] = ['booked', 'not_interested', 'bad_number', 'do_not_contact'];
type BookingTab = 'upcoming' | 'sat' | 'closed' | 'fell';

function fillTemplate(tpl: string, lead: Lead, rep: string): string {
  return tpl
    .replaceAll('{first}', lead.name.split(' ')[0])
    .replaceAll('{rep}', rep.split(' ')[0])
    .replaceAll('{utility}', lead.utility)
    .replaceAll('{city}', lead.city);
}

export default function DialerView() {
  const { state, update, today, now } = useField();
  const narrow = useIsNarrow();
  const active = dialers().filter(d => d.status === 'active');
  const [me, setMe] = useState(() => dialers().find(d => d.status === 'active')?.id ?? '');
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [mode, setMode] = useState<null | 'callback' | 'book' | 'dnc'>(null);
  const [followUp, setFollowUp] = useState<Lead | null>(null);
  const [tab, setTab] = useState<BookingTab>('upcoming');
  const [editTpl, setEditTpl] = useState(false);
  const [toast, showToast] = useToast();

  const tKey = dayKey(today);
  const dnc = useMemo(() => new Set(state.leads.filter(l => l.dnc).map(l => l.id)), [state.leads]);

  // Latest call per lead decides whether it is still workable.
  const lastCall = useMemo(() => {
    const m = new Map<string, CallLog>();
    for (const c of [...state.calls].sort((a, b) => a.at.localeCompare(b.at))) m.set(c.leadId, c);
    return m;
  }, [state.calls]);

  const queue = state.leads
    .filter(l => !dnc.has(l.id))
    .filter(l => {
      const c = lastCall.get(l.id);
      if (!c) return true;
      if (FINAL.includes(c.outcome)) return false;
      if (c.outcome === 'callback') return false; // lives in callbacks
      return true;
    })
    .sort((a, b) => a.attempts - b.attempts);

  const callbacks = state.leads
    .filter(l => !dnc.has(l.id))
    .map(l => ({ l, c: lastCall.get(l.id) }))
    .filter((x): x is { l: Lead; c: CallLog } => x.c?.outcome === 'callback' && !!x.c.callbackAt)
    .sort((a, b) => a.c.callbackAt!.localeCompare(b.c.callbackAt!));

  const current = currentId ? state.leads.find(l => l.id === currentId) ?? null : null;
  const myCallsToday = state.calls.filter(c => c.dialerId === me && dayKey(new Date(c.at)) === tKey);
  const mySetsToday = state.appointments.filter(a => a.setterId === me && dayKey(new Date(a.createdAt)) === tKey).length;
  const meName = nameOf(me);
  const template = state.personalTemplates[me] ?? state.companyTemplate;

  function nextLead() {
    const n = queue.find(l => l.id !== currentId);
    setCurrentId(n?.id ?? null);
    setMode(null);
    setFollowUp(null);
  }

  function logCall(outcome: CallOutcome, extra: Partial<CallLog> = {}) {
    if (!current) return;
    const call: CallLog = { id: newId('call'), leadId: current.id, dialerId: me, outcome, at: new Date().toISOString(), ...extra };
    update(s => ({
      ...s,
      calls: [...s.calls, call],
      leads: s.leads.map(l => l.id === current.id ? {
        ...l,
        attempts: l.attempts + 1,
        dnc: outcome === 'do_not_contact' ? { by: me, at: call.at, reason: 'Asked us to stop' } : l.dnc,
      } : l),
    }));
    showToast(`${CALL_OUTCOME[outcome].label} logged for ${current.name}`);
    setFollowUp(outcome === 'no_answer' || outcome === 'voicemail' ? current : null);
    setMode(null);
    const n = queue.find(l => l.id !== current.id);
    setCurrentId(n?.id ?? null);
  }

  // My bookings
  const mine = state.appointments.filter(a => a.setterId === me).sort((a, b) => b.start.localeCompare(a.start));
  const groups: Record<BookingTab, Appointment[]> = {
    upcoming: mine.filter(a => ['open', 'booked', 'confirmed', 'on_the_way'].includes(a.state)).reverse(),
    sat: mine.filter(a => ['sitting', 'report_due', 'no_sale'].includes(a.state)),
    closed: mine.filter(a => a.state === 'signed'),
    fell: mine.filter(a => ['not_home', 'canceled', 'moved'].includes(a.state)),
  };

  const callbackPresets = [
    { label: 'In 1 hour', at: () => new Date(Date.now() + 3600_000) },
    { label: 'In 3 hours', at: () => new Date(Date.now() + 3 * 3600_000) },
    { label: 'Tomorrow 10 AM', at: () => { const d = addDays(today, 1); d.setHours(10, 0, 0, 0); return d; } },
    { label: 'Tomorrow 6 PM', at: () => { const d = addDays(today, 1); d.setHours(18, 0, 0, 0); return d; } },
  ];

  const dncLeads = state.leads.filter(l => dnc.has(l.id));

  return (
    <div>
      <SectionHeader
        label="Dialer"
        sub="Calls and texts are simulated in this preview."
        right={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Muted>Calling as</Muted>
            <Select ariaLabel="Calling as" value={me} onChange={v => { setMe(v); setCurrentId(null); setFollowUp(null); }} options={active.map(u => ({ id: u.id, label: u.name }))} />
          </div>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 16 }}>
        <FStatTile label="My dials today" value={myCallsToday.length} />
        <FStatTile label="Callbacks waiting" value={callbacks.length} />
        <FStatTile label="My sets today" value={mySetsToday} />
        <FStatTile label="In the queue" value={queue.length} accent />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 3fr) minmax(0, 2fr)', gap: 16, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <FCard
            title="On the line"
            titleRight={<FButton small onClick={nextLead} disabled={queue.length === 0}>Next lead</FButton>}
            accentTop={current ? FIELD.accent : undefined}
          >
            {!current ? (
              <Empty>{queue.length ? 'Tap Next lead to pull the next household.' : 'The queue is empty. Nice work.'}</Empty>
            ) : (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: 20, fontWeight: 700 }}>{current.name}</div>
                    <div style={{ fontSize: 13, color: FIELD.inkBody }}>{current.address}, {current.city}</div>
                  </div>
                  <div style={{ textAlign: narrow ? 'left' : 'right' }}>
                    <Mono style={{ fontSize: 18, fontWeight: 700 }}>{current.phone}</Mono>
                    <div><Muted>Attempt {current.attempts + 1} · {campaignById(current.campaignId)?.name}</Muted></div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0 14px' }}>
                  <FChip variant="mute">{current.utility}</FChip>
                  <FChip variant="acc">${current.monthlyBill} a month</FChip>
                  {lastCall.get(current.id) && <FChip variant="mute">Last: {CALL_OUTCOME[lastCall.get(current.id)!.outcome].label}</FChip>}
                </div>

                {mode === null && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
                    {(['no_answer', 'voicemail', 'bad_number', 'not_interested'] as CallOutcome[]).map(o => (
                      <FButton key={o} variant="ghost" onClick={() => logCall(o)} style={{ minHeight: 44 }}>{CALL_OUTCOME[o].label}</FButton>
                    ))}
                    <FButton variant="ghost" onClick={() => setMode('callback')} style={{ minHeight: 44 }}>Call back later</FButton>
                    <FButton onClick={() => setMode('book')} style={{ minHeight: 44 }}>Book a visit</FButton>
                    <FButton variant="destructive" onClick={() => setMode('dnc')} style={{ minHeight: 44 }}>Do not contact</FButton>
                  </div>
                )}

                {mode === 'callback' && (
                  <div>
                    <Label>When should we call back</Label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                      {callbackPresets.map(p => (
                        <FButton key={p.label} variant="ghost" onClick={() => logCall('callback', { callbackAt: p.at().toISOString() })}>{p.label}</FButton>
                      ))}
                    </div>
                    <div style={{ marginTop: 8 }}><FButton small variant="ghost" onClick={() => setMode(null)}>Back</FButton></div>
                  </div>
                )}

                {mode === 'dnc' && (
                  <div>
                    <div style={{ fontSize: 14, marginBottom: 10 }}>
                      {current.name} asked us to stop. They come off every call list today and stay off until a call desk lead lifts it.
                    </div>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                      <FButton variant="ghost" onClick={() => setMode(null)}>Back</FButton>
                      <FButton variant="destructive" onClick={() => logCall('do_not_contact')}>Add to do not contact</FButton>
                    </div>
                  </div>
                )}

                {mode === 'book' && (
                  <BookVisitForm
                    campaignId={current.campaignId}
                    onCancel={() => setMode(null)}
                    onBook={({ start, notes, closerId }) => {
                      update(s => ({
                        ...s,
                        appointments: [...s.appointments, {
                          id: newId('apn'), homeowner: current.name, phone: current.phone, address: current.address, city: current.city,
                          zone: current.zone, campaignId: current.campaignId, setterId: me, source: 'phone', closerId, start,
                          createdAt: new Date().toISOString(), state: closerId ? 'booked' : 'open', utility: current.utility, monthlyBill: current.monthlyBill,
                          hasBattery: false, notes,
                        }],
                      }));
                      logCall('booked');
                    }}
                  />
                )}
              </div>
            )}
          </FCard>

          {followUp && (
            <FCard title="Follow-up text" titleRight={<Muted>preview, not sent</Muted>}>
              <div style={{ fontSize: 13, color: FIELD.inkSubtle, marginBottom: 8 }}>
                Goes to {followUp.name} at <Mono>{followUp.phone}</Mono> after a missed call.
              </div>
              <div style={{ background: FIELD.chipBg.acc, color: FIELD.ink, padding: '10px 12px', borderRadius: 12, fontSize: 14, lineHeight: 1.45, maxWidth: 420 }}>
                {fillTemplate(template, followUp, meName)}
              </div>
            </FCard>
          )}

          <FCard title="Text template" titleRight={<FButton small variant="ghost" onClick={() => setEditTpl(e => !e)}>{editTpl ? 'Done' : 'Edit'}</FButton>}>
            {!editTpl ? (
              <div style={{ fontSize: 13, color: FIELD.inkBody, lineHeight: 1.5 }}>
                {state.personalTemplates[me] ? 'Using your own text.' : 'Using the company text.'} Fill-ins: <Mono>{'{first}'}</Mono> <Mono>{'{rep}'}</Mono> <Mono>{'{utility}'}</Mono> <Mono>{'{city}'}</Mono>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <Label>Company text</Label>
                  <textarea rows={3} value={state.companyTemplate} onChange={e => update(s => ({ ...s, companyTemplate: e.target.value }))} style={{ ...inputStyle, fontSize: 14, resize: 'vertical' }} />
                </div>
                <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={state.personalTemplates[me] != null}
                    onChange={e => update(s => {
                      const p = { ...s.personalTemplates };
                      if (e.target.checked) p[me] = s.companyTemplate; else delete p[me];
                      return { ...s, personalTemplates: p };
                    })}
                  />
                  Use my own text instead
                </label>
                {state.personalTemplates[me] != null && (
                  <textarea rows={3} value={state.personalTemplates[me]} onChange={e => update(s => ({ ...s, personalTemplates: { ...s.personalTemplates, [me]: e.target.value } }))} style={{ ...inputStyle, fontSize: 14, resize: 'vertical' }} />
                )}
              </div>
            )}
          </FCard>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <FCard title="Callbacks" titleRight={<Mono style={{ fontSize: 13 }}>{callbacks.length}</Mono>} noPad>
            {callbacks.length === 0 ? <div style={{ padding: 12 }}><Empty>No callbacks waiting.</Empty></div> : callbacks.map(({ l, c }) => {
              const due = new Date(c.callbackAt!).getTime() <= now;
              return (
                <ListRow key={l.id} accent={due ? FIELD.warn : undefined}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{l.name}</div>
                      <Muted>{due ? 'Due now' : `${dayKey(new Date(c.callbackAt!)) === tKey ? 'Today' : dayLabel(c.callbackAt!)} ${timeOf(c.callbackAt!)}`} · set by {nameOf(c.dialerId).split(' ')[0]}</Muted>
                    </div>
                    <FButton small variant={due ? 'primary' : 'ghost'} onClick={() => { setCurrentId(l.id); setMode(null); setFollowUp(null); }}>Call</FButton>
                  </div>
                </ListRow>
              );
            })}
          </FCard>

          <FCard title="Do not contact" titleRight={<Mono style={{ fontSize: 13 }}>{dncLeads.length}</Mono>} noPad>
            {dncLeads.length === 0 ? <div style={{ padding: 12 }}><Empty>Nobody on the list.</Empty></div> : dncLeads.map(l => (
              <ListRow key={l.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 14 }}>{l.name}</span>
                  <Mono style={{ fontSize: 12, color: FIELD.inkSubtle }}>{l.phone}</Mono>
                </div>
              </ListRow>
            ))}
            <div style={{ padding: '8px 12px', fontSize: 12, color: FIELD.inkSubtle }}>These households never show up in anyone&apos;s queue.</div>
          </FCard>
        </div>
      </div>

      <Divider />

      <SectionHeader label="My bookings" sub={`Visits ${meName.split(' ')[0]} set by phone or door`} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10, marginBottom: 12 }}>
        <FStatTile label="Sets" value={mine.length} />
        <FStatTile label="Upcoming" value={groups.upcoming.length} />
        <FStatTile label="Sat" value={groups.sat.length + groups.closed.length} />
        <FStatTile label="Signed" value={groups.closed.length} />
        <FStatTile label="Fell through" value={groups.fell.length} />
      </div>
      <Segmented<BookingTab>
        options={[
          { id: 'upcoming', label: `Upcoming ${groups.upcoming.length}` },
          { id: 'sat', label: `Sat ${groups.sat.length}` },
          { id: 'closed', label: `Signed ${groups.closed.length}` },
          { id: 'fell', label: `Fell through ${groups.fell.length}` },
        ]}
        value={tab}
        onChange={setTab}
        style={{ marginBottom: 10 }}
      />
      <FCard noPad>
        {groups[tab].length === 0 ? <div style={{ padding: 12 }}><Empty>Nothing in this list.</Empty></div> : groups[tab].slice(0, 25).map(a => (
          <ListRow key={a.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{a.homeowner}</div>
                <Muted>{a.address}, {a.city}</Muted>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <Muted>{dayLabel(a.start)} {timeOf(a.start)}</Muted>
                <FChip variant={APPT_STATE[a.state].chip}>{APPT_STATE[a.state].label}</FChip>
              </div>
            </div>
          </ListRow>
        ))}
      </FCard>
      <Toast text={toast} />
    </div>
  );
}
