'use client';

// Plot / Dialer
// Work the call list one lead at a time through whichever phone system is
// switched on (lib/sales-ops/field/dialer). Every call ends with a result,
// optional notes, a callback time or a do-not-contact request, and lands in the
// shared call log. Power list mode pulls the next lead as soon as you log.
// Web leads (InboundLeads.tsx) is a second mode on the same screen.
// Rules live in lib/sales-ops/field/phones.ts: do not contact goes in as a
// request that a call desk lead or owner reviews (PhonesDncReview.tsx), every
// call, text and result is written to the contact record, lead.pool follows
// what the dialer does, leads past the max tries setting leave the list, and
// dialing outside call hours asks first.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useActor } from './Actor';
import InboundLeads from './InboundLeads';
import PhonesContactLog from './PhonesContactLog';
import PhonesDncReview from './PhonesDncReview';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FChip, FStatTile } from './primitives';
import { newId, useField } from './FieldStore';
import BookVisitForm from './BookVisitForm';
import { AddressLink, Divider, Empty, Hint, Label, Muted, Mono, SectionHeader, Segmented, Select, Toast, inputStyle, useToast } from './ui';
import { addDays, campaignById, dayKey, firstName, nameOf, userById } from '../../../lib/sales-ops/field/mock-data';
import { APPT_STATE, CALL_OUTCOME, dayLabel, timeOf } from '../../../lib/sales-ops/field/labels';
import { DIALER_PROVIDERS, activeProvider, smsHref, telHref, type CallHandle, type CallState } from '../../../lib/sales-ops/field/dialer';
import { directionsUrl, homeAddress, placeOf } from '../../../lib/sales-ops/field/directions';
import { callsForLead, finishCall, leadForCall, startCall as logDial } from '../../../lib/sales-ops/field/calls';
import type { Appointment, CallLog, CallOutcome, Lead } from '../../../lib/sales-ops/field/types';
import { useIsPlotNarrow } from '../useBreakpoint';
import { addConsent, callHours, claimLead, hourLabel, isHeld, isOutOfTries, maxAttempts, okToDialNow, outsideCallHours, pendingDnc, poolAfterResult, releaseLead } from '../../../lib/sales-ops/field/phones';

// Results that take a lead off the list for good.
const FINAL: CallOutcome[] = ['booked', 'not_interested', 'bad_number', 'do_not_contact'];
const RESULTS: CallOutcome[] = ['connected', 'no_answer', 'voicemail', 'not_interested', 'bad_number'];
type BookingTab = 'upcoming' | 'sat' | 'closed' | 'fell';
type Step = null | 'callback' | 'book' | 'dnc';

const STATE_LABEL: Record<CallState, string> = {
  idle: 'Ready', dialing: 'Dialing', ringing: 'Ringing', connected: 'Connected', ended: 'Call ended', failed: 'Call failed',
};

function fillTemplate(tpl: string, lead: Lead, repId: string): string {
  return tpl
    .replaceAll('{first}', lead.name.split(' ')[0])
    .replaceAll('{rep}', firstName(repId))
    .replaceAll('{utility}', lead.utility || 'power')
    .replaceAll('{city}', lead.city);
}

function clock(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

// Flat section: a label row and a rule, no rounded box.
function Panel({ title, right, children, accent }: { title: string; right?: React.ReactNode; children: React.ReactNode; accent?: string }) {
  return (
    <section style={{ borderTop: `2px solid ${accent ?? FIELD.lineHi}`, paddingTop: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <div style={{ fontFamily: FIELD.fontMono, fontSize: 11, letterSpacing: '0.18em', textTransform: 'uppercase', color: FIELD.inkBody }}>{title}</div>
        {right}
      </div>
      {children}
    </section>
  );
}

const rowStyle: React.CSSProperties = { padding: '10px 0', borderBottom: `1px solid ${FIELD.line}` };
const squareBtn: React.CSSProperties = { borderRadius: 2, minHeight: 44 };

export default function DialerView() {
  const { state, update, today, now } = useField();
  const narrow = useIsPlotNarrow();
  // Anyone on the team can call (closers work their own leads too). Phone setters first.
  const active = [...state.users]
    .filter(u => u.status === 'active')
    .sort((a, b) => Number(b.role === 'phone_setter') - Number(a.role === 'phone_setter'));
  const [actor] = useActor();
  const [picked, setMe] = useState('');
  // Calling as: the person picked, else whoever is using Plot if they are a caller, else the first caller.
  const me = picked || (active.some(d => d.id === actor) ? actor : active[0]?.id ?? '');
  const [mode, setMode] = useState<'list' | 'web'>('list');
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [step, setStep] = useState<Step>(null);
  const [notes, setNotes] = useState('');
  const [cbAt, setCbAt] = useState('');
  const [power, setPower] = useState(true);
  const [autoDial, setAutoDial] = useState(false);
  const [tab, setTab] = useState<BookingTab>('upcoming');
  const [cbScope, setCbScope] = useState<'mine' | 'all'>('mine');
  const [editTpl, setEditTpl] = useState(false);
  const [toast, showToast] = useToast();

  // Live call
  const [callState, setCallState] = useState<CallState>('idle');
  const [callInfo, setCallInfo] = useState<{ providerCallId?: string; recordingUrl?: string; durationSec?: number; connectedAt?: number; error?: string }>({});
  const [started, setStarted] = useState(false); // a call was placed for the current lead
  const [tick, setTick] = useState(0);
  const handle = useRef<CallHandle | null>(null);
  // Manual calls: the tap itself is logged as a call, so counts stay right even
  // if the rep never picks a result. Picking one updates that same row.
  const attemptId = useRef<string | null>(null);

  const provider = activeProvider(state.dialerProvider);
  const tKey = dayKey(today);
  const meUser = userById(me);

  // Latest call per lead, counting calls placed from a map pin to the lead's number.
  const lastCall = useMemo(() => {
    const m = new Map<string, CallLog>();
    for (const c of [...state.calls].sort((a, b) => a.at.localeCompare(b.at))) {
      const id = leadForCall(state, c)?.id;
      if (id) m.set(id, c);
    }
    return m;
  }, [state]);

  const live = callState === 'dialing' || callState === 'ringing' || callState === 'connected';
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setTick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [live]);

  // Callbacks: leads whose latest call asked for one.
  const allCallbacks = state.leads
    .filter(l => !isHeld(state, l))
    .map(l => ({ l, c: lastCall.get(l.id) }))
    .filter((x): x is { l: Lead; c: CallLog } => x.c?.outcome === 'callback' && !!x.c.callbackAt)
    .sort((a, b) => a.c.callbackAt!.localeCompare(b.c.callbackAt!));
  const callbacks = cbScope === 'mine' ? allCallbacks.filter(x => x.c.dialerId === me) : allCallbacks;
  const dueIds = new Set(allCallbacks.filter(x => new Date(x.c.callbackAt!).getTime() <= now).map(x => x.l.id));

  // The list: callbacks that are due first, then fresh leads with the fewest tries.
  // Held: flagged do not contact, or a stop request is waiting. Out of tries:
  // past the max attempts setting. A lead someone else has open goes last.
  const busyElsewhere = (l: Lead) => l.pool === 'working' && !!l.assignedTo && l.assignedTo !== me;
  const queue = state.leads
    .filter(l => !isHeld(state, l))
    .filter(l => {
      const c = lastCall.get(l.id);
      if (c?.outcome === 'callback') return dueIds.has(l.id);
      if (isOutOfTries(state, l)) return false;
      if (!c) return true;
      // A declined stop request or an approved lift puts the lead back.
      if (c.outcome === 'do_not_contact') return true;
      if (FINAL.includes(c.outcome)) return false;
      return true;
    })
    .sort((a, b) => Number(busyElsewhere(a)) - Number(busyElsewhere(b)) || Number(dueIds.has(b.id)) - Number(dueIds.has(a.id)) || a.attempts - b.attempts);
  const current = currentId ? state.leads.find(l => l.id === currentId) ?? null : null;
  const outside = outsideCallHours(state, new Date(now), current?.zip);
  const hours = callHours(state);

  const myCallsToday = state.calls.filter(c => c.dialerId === me && dayKey(new Date(c.at)) === tKey).sort((a, b) => b.at.localeCompare(a.at));
  const myTalksToday = myCallsToday.filter(c => !['dialed', 'no_answer', 'voicemail', 'bad_number'].includes(c.outcome)).length;
  const mySetsToday = state.appointments.filter(a => a.setterId === me && a.source === 'phone' && dayKey(new Date(a.createdAt)) === tKey).length;
  const template = state.personalTemplates[me] ?? state.companyTemplate;

  function resetCall() {
    handle.current = null;
    attemptId.current = null;
    setCallState('idle');
    setCallInfo({});
    setStarted(false);
    setStep(null);
    setNotes('');
    setCbAt('');
  }

  // Keep lead.pool current: working while I have it, back in the pool when I move on.
  const holding = useRef<{ id: string | null; me: string }>({ id: null, me: '' });
  useEffect(() => () => {
    const h = holding.current;
    if (h.id) update(s => releaseLead(s, h.id!, h.me));
  }, [update]);

  function load(id: string | null, dial = false) {
    if (handle.current && live) handle.current.hangUp();
    resetCall();
    const prev = holding.current;
    update(s => {
      const released = prev.id && prev.id !== id ? releaseLead(s, prev.id, prev.me) : s;
      return id && me ? claimLead(released, id, me) : released;
    });
    holding.current = { id, me };
    setCurrentId(id);
    if (id && dial) setTimeout(() => void startCall(id), 600);
  }

  // /plot/dialer?lead=<id> (from a campaign's lead list) opens that lead.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !me) return;
    const id = new URLSearchParams(window.location.search).get('lead');
    if (!id || !state.leads.some(l => l.id === id)) return;
    opened.current = true;
    load(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, state.leads]);

  function nextLead(dial = false) {
    const n = queue.find(l => l.id !== currentId);
    load(n?.id ?? null, dial);
  }

  async function startCall(leadId = current?.id, checked = false) {
    const lead = state.leads.find(l => l.id === leadId);
    if (!lead || isHeld(state, lead) || !meUser) return;
    if (!checked && !okToDialNow(state, lead.zip)) return;
    if (provider.kind === 'api') update(s => addConsent(s, { leadId: lead.id, phone: lead.phone, kind: 'called', text: 'Called', source: provider.label, by: me }));
    setStarted(true);
    setCallInfo({});
    handle.current = await provider.startCall(
      { leadId: lead.id, name: lead.name, phone: lead.phone },
      { id: meUser.id, name: meUser.name, providerUserId: meUser.dialerUserId },
      e => {
        setCallState(e.state);
        setCallInfo(ci => ({
          ...ci,
          providerCallId: e.providerCallId ?? ci.providerCallId,
          recordingUrl: e.recordingUrl ?? ci.recordingUrl,
          durationSec: e.durationSec ?? ci.durationSec,
          connectedAt: e.state === 'connected' ? e.at : ci.connectedAt,
          error: e.error,
        }));
      },
    );
  }

  function hangUp() {
    handle.current?.hangUp();
  }

  function logAttempt() {
    if (!current) return;
    const id = newId('call');
    attemptId.current = id;
    const lead = current;
    update(s => addConsent(
      logDial(s, { id, leadId: lead.id, phone: lead.phone, rep: me, provider: provider.id }).state,
      { leadId: lead.id, phone: lead.phone, kind: 'called', text: 'Called on their own phone', source: 'Own phone', by: me },
    ));
  }

  // Manual call links: ask about call hours before the phone app opens.
  function onOwnPhoneCall(e: React.MouseEvent, alsoStart: boolean) {
    if (!okToDialNow(state, current?.zip)) { e.preventDefault(); return; }
    logAttempt();
    if (alsoStart && !started) void startCall(undefined, true); else setStarted(true);
  }

  function logCall(outcome: CallOutcome, extra: { callbackAt?: string } = {}) {
    if (!current) return;
    if (live) handle.current?.hangUp();
    const durationSec = callInfo.durationSec ?? (callInfo.connectedAt ? Math.round((Date.now() - callInfo.connectedAt) / 1000) : undefined);
    // Phone-system calls never went through logAttempt, so log the dial now.
    const id = attemptId.current ?? newId('call');
    const fresh = !attemptId.current;
    attemptId.current = null;
    const note = notes.trim();
    const lead = current;
    update(s => {
      const started = fresh ? logDial(s, { id, leadId: lead.id, phone: lead.phone, rep: me, provider: provider.id }).state : s;
      let next = finishCall(started, id, me, outcome, {
        notes: note, durationSec, providerCallId: callInfo.providerCallId, recordingUrl: callInfo.recordingUrl, ...extra,
      });
      next = addConsent(next, { leadId: lead.id, phone: lead.phone, kind: 'result', text: `${CALL_OUTCOME[outcome].label}${note ? `: ${note}` : ''}`, source: 'Dialer', by: me });
      if (outcome === 'do_not_contact') return next; // finishCall filed it for review
      return poolAfterResult(next, lead.id, outcome);
    });
    holding.current = { id: null, me };
    showToast(outcome === 'do_not_contact' ? `${current.name} is off the list. Sent for review.` : `${CALL_OUTCOME[outcome].label} logged for ${current.name}`);
    if (power) {
      const n = queue.find(l => l.id !== current.id);
      load(n?.id ?? null, autoDial && provider.kind === 'api');
    } else {
      resetCall();
    }
  }

  // Callback presets
  const callbackPresets = [
    { label: 'In 1 hour', at: () => new Date(Date.now() + 3600_000) },
    { label: 'In 3 hours', at: () => new Date(Date.now() + 3 * 3600_000) },
    { label: 'Tomorrow 10 AM', at: () => { const d = addDays(today, 1); d.setHours(10, 0, 0, 0); return d; } },
    { label: 'Tomorrow 6 PM', at: () => { const d = addDays(today, 1); d.setHours(18, 0, 0, 0); return d; } },
  ];

  // My bookings
  const mine = state.appointments.filter(a => a.setterId === me).sort((a, b) => b.start.localeCompare(a.start));
  const groups: Record<BookingTab, Appointment[]> = {
    upcoming: mine.filter(a => ['open', 'booked', 'confirmed', 'on_the_way'].includes(a.state)).reverse(),
    sat: mine.filter(a => ['sitting', 'report_due', 'no_sale'].includes(a.state)),
    closed: mine.filter(a => a.state === 'signed'),
    fell: mine.filter(a => ['not_home', 'canceled', 'moved'].includes(a.state)),
  };
  const heldCurrent = current ? isHeld(state, current) : false;
  const pendingStop = current ? pendingDnc(state, current.id, 'add') : undefined;
  void tick;
  const talkSec = callState === 'connected' && callInfo.connectedAt ? Math.round((Date.now() - callInfo.connectedAt) / 1000) : callInfo.durationSec ?? 0;
  const lastForCurrent = current ? lastCall.get(current.id) : undefined;
  const historyForCurrent = current ? callsForLead(state, current).sort((a, b) => b.at.localeCompare(a.at)) : [];

  return (
    <div>
      <SectionHeader
        label="Dialer"
        sub={<>{provider.label}<Hint>{provider.description} Change it under Phone system. Each call ends with a result, notes, a callback or a do-not-call flag, all saved to the shared call log.</Hint></>}
        right={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {outside && <FChip variant="warn">Outside call hours ({hourLabel(hours.start)} to {hourLabel(hours.end)})</FChip>}
            {/* Phones: the name at the top of Plot is who's calling, and reps don't switch phone systems. */}
            {!narrow && <>
            <Muted>Calling as</Muted>
            <Select ariaLabel="Calling as" value={me} onChange={v => { load(null); setMe(v); }} options={active.map(u => ({ id: u.id, label: u.name }))} />
            <Muted>Phone system</Muted>
            <Select
              ariaLabel="Phone system"
              value={provider.id}
              onChange={v => {
                const p = DIALER_PROVIDERS.find(x => x.id === v);
                if (p && !p.available()) { showToast(`${p.label} is not set up. ${p.setupHint ?? ''}`); return; }
                load(currentId);
                update(s => ({ ...s, dialerProvider: v }));
              }}
              options={DIALER_PROVIDERS.map(p => ({ id: p.id, label: p.available() ? p.label : `${p.label} (not set up)` }))}
            />
            </>}
          </div>
        }
      />

      <Segmented<'list' | 'web'>
        options={[
          { id: 'list', label: `Call list ${queue.length}` },
          { id: 'web', label: `Web leads ${state.inbound.filter(x => x.outcome === 'new' && !x.claimedBy).length}` },
        ]}
        value={mode}
        onChange={v => { if (v !== mode) { load(null); setMode(v); } }}
        style={{ marginBottom: 16 }}
      />

      {mode === 'web' ? <InboundLeads me={me} provider={provider} template={template} /> : <>
      {narrow ? (
        // Phones: one tight line of numbers so the call card is right there.
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', border: `1px solid ${FIELD.lineHi}`, marginBottom: 14 }}>
          {([
            ['Dials', myCallsToday.length],
            ['Talked', myTalksToday],
            ['Sets', mySetsToday],
            ['Callbacks', allCallbacks.filter(x => dueIds.has(x.l.id) && x.c.dialerId === me).length],
            ['Left', queue.length],
          ] as const).map(([label, v], i) => (
            <div key={label} style={{ padding: '7px 4px', textAlign: 'center', borderLeft: i ? `1px solid ${FIELD.line}` : 'none' }}>
              <Mono style={{ fontSize: 18, fontWeight: 700, color: label === 'Left' ? FIELD.accent : FIELD.ink }}>{v}</Mono>
              <div style={{ fontSize: 10.5, color: FIELD.inkMuted }}>{label}</div>
            </div>
          ))}
        </div>
      ) : (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 18 }}>
        <FStatTile label="My dials today" value={myCallsToday.length} />
        <FStatTile label="Talked to" value={myTalksToday} />
        <FStatTile label="My phone sets today" value={mySetsToday} />
        <FStatTile label="Callbacks due" value={allCallbacks.filter(x => dueIds.has(x.l.id) && x.c.dialerId === me).length} />
        <FStatTile label="On the list" value={queue.length} accent />
      </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 3fr) minmax(0, 2fr)', gap: 24, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <Panel
            title="On the line"
            accent={current ? FIELD.accent : undefined}
            right={
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                  <input type="checkbox" checked={power} onChange={e => setPower(e.target.checked)} /> Power list
                </label>
                <Hint>Power list: after you log a result the next lead loads by itself. Due callbacks come first.</Hint>
                {power && provider.kind === 'api' && (
                  <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                    <input type="checkbox" checked={autoDial} onChange={e => setAutoDial(e.target.checked)} /> Dial next automatically
                  </label>
                )}
                <FButton small onClick={() => nextLead(false)} disabled={queue.length === 0} style={{ borderRadius: 2 }}>Next lead</FButton>
              </div>
            }
          >
            {!current ? (
              <Empty>{queue.length ? 'Tap Next lead' : 'List is empty'}</Empty>
            ) : (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: 22, fontWeight: 700 }}>{current.name}</div>
                    <div style={{ fontSize: 13, color: FIELD.inkBody }}>
                      <AddressLink href={directionsUrl(placeOf(current))}>{`${current.address}, ${current.city}`}</AddressLink>
                    </div>
                  </div>
                  <div style={{ textAlign: narrow ? 'left' : 'right' }}>
                    <Mono style={{ fontSize: 20, fontWeight: 700 }}>{current.phone}</Mono>
                    <div><Muted>Try {current.attempts + 1} of {maxAttempts(state)} · {campaignById(current.campaignId)?.name ?? 'No campaign'}</Muted></div>
                  </div>
                </div>
                {current.history && (
                  <div style={{ marginTop: 10, padding: '8px 12px', borderLeft: `3px solid ${FIELD.accent}`, background: FIELD.surface, fontSize: 14, color: FIELD.ink }}>
                    <Muted style={{ fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block' }}>History</Muted>
                    {current.history}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0 14px' }}>
                  {current.utility && <FChip variant="mute">{current.utility}</FChip>}
                  {current.monthlyBill > 0 && <FChip variant="acc">${current.monthlyBill} a month</FChip>}
                  {lastForCurrent && <FChip variant="mute">Last: {CALL_OUTCOME[lastForCurrent.outcome].label}{lastForCurrent.notes ? `, "${lastForCurrent.notes.slice(0, 60)}"` : ''}</FChip>}
                  {dueIds.has(current.id) && <FChip variant="warn">Callback due</FChip>}
                  {busyElsewhere(current) && <FChip variant="warn">{firstName(current.assignedTo)} has this open</FChip>}
                </div>
                {historyForCurrent.length > 0 && (
                  <div data-testid="lead-call-history" style={{ marginBottom: 14 }}>
                    <Label>Called {historyForCurrent.length} time{historyForCurrent.length === 1 ? '' : 's'}</Label>
                    {historyForCurrent.slice(0, 5).map(c => (
                      <div key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', fontSize: 13, padding: '4px 0', borderBottom: `1px solid ${FIELD.line}` }}>
                        <Mono style={{ fontSize: 12, color: FIELD.inkSubtle }}>{dayLabel(c.at)} {timeOf(c.at)}</Mono>
                        <span style={{ fontWeight: 600 }}>{CALL_OUTCOME[c.outcome].label}</span>
                        <Muted>{firstName(c.dialerId)}{c.homeId ? ', from the map' : ''}</Muted>
                      </div>
                    ))}
                  </div>
                )}

                {heldCurrent ? (
                  <div style={{ background: FIELD.chipBg.bad, color: FIELD.chipText.bad, padding: '10px 12px', fontSize: 14, marginBottom: 12 }}>
                    {current.dnc ? (
                      <>Do not contact. Marked by {nameOf(current.dnc.by)} on {new Date(current.dnc.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      {current.dnc.reason ? `: ${current.dnc.reason}` : ''}. Calling and texting are turned off for this household.</>
                    ) : (
                      <>Asked to stop contact by {nameOf(pendingStop?.by)}. Off every list while a call desk lead reviews it. Calling and texting are turned off.</>
                    )}
                  </div>
                ) : (
                  <>
                    {/* Call controls */}
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
                      {provider.kind === 'manual' ? (
                        <a
                          href={telHref(current.phone)}
                          onClick={e => onOwnPhoneCall(e, true)}
                          style={{ ...squareBtn, display: 'inline-flex', alignItems: 'center', padding: '0 22px', background: FIELD.accent, color: FIELD.accentInk, fontWeight: 700, fontSize: 15, textDecoration: 'none' }}
                        >
                          Call
                        </a>
                      ) : live ? (
                        <FButton variant="destructive" onClick={hangUp} style={squareBtn}>Hang up</FButton>
                      ) : (
                        <FButton onClick={() => void startCall()} style={squareBtn}>{started ? 'Call again' : 'Call'}</FButton>
                      )}
                      <a href={smsHref(current.phone, fillTemplate(template, current, me))} onClick={() => update(s => addConsent(s, { leadId: current.id, phone: current.phone, kind: 'texted', text: fillTemplate(template, current, me), source: 'Dialer', by: me }))} style={{ ...squareBtn, display: 'inline-flex', alignItems: 'center', padding: '0 16px', border: `1px solid ${FIELD.lineHi}`, color: FIELD.ink, fontSize: 14, textDecoration: 'none' }}>
                        Text
                      </a>
                      {provider.kind === 'api' && (
                        <a href={telHref(current.phone)} onClick={e => onOwnPhoneCall(e, false)} style={{ fontSize: 13, color: FIELD.inkSubtle }}>Use my own phone instead</a>
                      )}
                      <span style={{ marginLeft: 'auto', fontFamily: FIELD.fontMono, fontSize: 12, letterSpacing: '0.12em', textTransform: 'uppercase', color: callState === 'connected' ? FIELD.good : callState === 'failed' ? FIELD.bad : FIELD.inkSubtle }}>
                        {provider.kind === 'manual' && started ? 'On your phone' : STATE_LABEL[callState]}
                        {(callState === 'connected' || (callState === 'ended' && talkSec > 0)) && ` ${clock(talkSec)}`}
                      </span>
                    </div>
                    {callInfo.error && <div style={{ color: FIELD.bad, fontSize: 13, marginBottom: 10 }}>{callInfo.error}</div>}
                    {provider.kind === 'manual' && started && !narrow && (
                      <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 0', marginBottom: 10, borderTop: `1px solid ${FIELD.line}`, borderBottom: `1px solid ${FIELD.line}` }}>
                        <Mono style={{ fontSize: 30, fontWeight: 700, letterSpacing: '0.04em' }}>{current.phone}</Mono>
                        <FButton small variant="ghost" style={{ borderRadius: 2 }} onClick={() => { void navigator.clipboard?.writeText(current.phone).then(() => showToast('Number copied')); }}>Copy</FButton>
                      </div>
                    )}

                    {/* Result */}
                    {(started || callState !== 'idle') ? (
                      <div>
                        <Label>How did it go</Label>
                        {step === null && (
                          <>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 6, marginBottom: 10 }}>
                              {RESULTS.map(o => (
                                <FButton key={o} variant="ghost" onClick={() => logCall(o)} style={squareBtn}>{CALL_OUTCOME[o].label}</FButton>
                              ))}
                              <FButton variant="ghost" onClick={() => setStep('callback')} style={squareBtn}>Call back later</FButton>
                              <FButton onClick={() => setStep('book')} style={squareBtn}>Booked a visit</FButton>
                              <FButton variant="destructive" onClick={() => setStep('dnc')} style={squareBtn}>Do not call</FButton>
                            </div>
                          </>
                        )}
                        <div style={{ marginBottom: 10 }}>
                          <Label optional>Notes</Label>
                          <textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} style={{ ...inputStyle, borderRadius: 2, resize: 'vertical' }} placeholder="What they said, who to ask for, best time" />
                        </div>

                        {step === 'callback' && (
                          <div>
                            <Label>When should we call back</Label>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
                              {callbackPresets.map(p => (
                                <FButton key={p.label} variant="ghost" style={squareBtn} onClick={() => logCall('callback', { callbackAt: p.at().toISOString() })}>{p.label}</FButton>
                              ))}
                            </div>
                            <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                              <input type="datetime-local" aria-label="Callback time" value={cbAt} onChange={e => setCbAt(e.target.value)} style={{ ...inputStyle, width: 230, borderRadius: 2 }} />
                              <FButton small disabled={!cbAt} style={{ borderRadius: 2 }} onClick={() => logCall('callback', { callbackAt: new Date(cbAt).toISOString() })}>Set callback</FButton>
                              <FButton small variant="ghost" style={{ borderRadius: 2 }} onClick={() => setStep(null)}>Back</FButton>
                            </div>
                          </div>
                        )}

                        {step === 'dnc' && (
                          <div>
                            <div style={{ fontSize: 14, marginBottom: 10 }}>
                              {current.name} comes off every call list now, and a call desk lead reviews the request. Add a note above if they said why.
                            </div>
                            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                              <FButton variant="ghost" style={squareBtn} onClick={() => setStep(null)}>Back</FButton>
                              <FButton variant="destructive" style={squareBtn} onClick={() => logCall('do_not_contact')}>Ask to stop contact</FButton>
                            </div>
                          </div>
                        )}

                        {step === 'book' && (
                          <BookVisitForm
                            campaignId={current.campaignId}
                            onCancel={() => setStep(null)}
                            onBook={({ start, notes: visitNotes, closerId, qualification, history }) => {
                              update(s => ({
                                ...s,
                                appointments: [...s.appointments, {
                                  id: newId('apn'), homeowner: current.name, phone: current.phone, address: current.address, city: current.city,
                                  zone: current.zone, campaignId: current.campaignId, setterId: me, source: 'phone', closerId, start,
                                  createdAt: new Date().toISOString(), state: closerId ? 'booked' : 'open', utility: current.utility, monthlyBill: current.monthlyBill,
                                  hasBattery: false, notes: [visitNotes, notes.trim()].filter(Boolean).join(' '), bookingMethod: 'phone', qualification, history,
                                }],
                              }));
                              logCall('booked');
                            }}
                          />
                        )}
                      </div>
                    ) : (
                      <Muted>Results show once you call.</Muted>
                    )}
                  </>
                )}
                <div style={{ marginTop: 16 }}>
                  <PhonesContactLog leadId={current.id} phone={current.phone} me={me} source="Dialer" blocked={heldCurrent} />
                </div>
              </div>
            )}
          </Panel>

          <Panel title="My calls today" right={<Mono style={{ fontSize: 13 }}>{myCallsToday.length}</Mono>}>
            {myCallsToday.length === 0 ? <Muted>None yet</Muted> : myCallsToday.slice(0, 12).map(c => {
              const l = leadForCall(state, c);
              const h = c.homeId ? state.homes.find(x => x.id === c.homeId) : undefined;
              const web = !l && c.leadId ? state.inbound.find(x => x.id === c.leadId) : undefined;
              return (
                <div key={c.id} style={{ ...rowStyle, display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
                  <Mono style={{ fontSize: 12, color: FIELD.inkSubtle, width: 64 }}>{timeOf(c.at)}</Mono>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{l?.name ?? web?.name ?? (h ? homeAddress(h) : c.phone ?? 'Removed lead')}</span>
                  {c.homeId && <Muted>from the map</Muted>}
                  {web && <Muted>web lead</Muted>}
                  <FChip variant={CALL_OUTCOME[c.outcome].chip}>{CALL_OUTCOME[c.outcome].label}</FChip>
                  {c.durationSec ? <Muted>{clock(c.durationSec)}</Muted> : null}
                  {c.callbackAt && <Muted>back {dayLabel(c.callbackAt)} {timeOf(c.callbackAt)}</Muted>}
                  {c.recordingUrl && <a href={c.recordingUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: FIELD.accent }}>Recording</a>}
                  {c.notes && <div style={{ width: '100%', fontSize: 12, color: FIELD.inkBody, paddingLeft: 74 }}>{c.notes}</div>}
                </div>
              );
            })}
          </Panel>

          <Panel title="Text template" right={<FButton small variant="ghost" style={{ borderRadius: 2 }} onClick={() => setEditTpl(e => !e)}>{editTpl ? 'Done' : 'Edit'}</FButton>}>
            {!editTpl ? (
              <div style={{ fontSize: 13, color: FIELD.inkBody }}>
                {state.personalTemplates[me] ? 'Yours' : 'Company'}
                <Hint>Text opens your phone&apos;s messages with this filled in. Fill-ins: {'{first}'} {'{rep}'} {'{utility}'} {'{city}'}</Hint>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <Label>Company text</Label>
                  <textarea rows={3} value={state.companyTemplate} maxLength={600} onChange={e => update(s => ({ ...s, companyTemplate: e.target.value }))} style={{ ...inputStyle, borderRadius: 2, fontSize: 14, resize: 'vertical' }} />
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
                  <textarea rows={3} value={state.personalTemplates[me]} maxLength={600} onChange={e => update(s => ({ ...s, personalTemplates: { ...s.personalTemplates, [me]: e.target.value } }))} style={{ ...inputStyle, borderRadius: 2, fontSize: 14, resize: 'vertical' }} />
                )}
              </div>
            )}
          </Panel>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <Panel
            title="Callbacks"
            right={<Segmented<'mine' | 'all'> options={[{ id: 'mine', label: 'Mine' }, { id: 'all', label: 'Everyone' }]} value={cbScope} onChange={setCbScope} />}
          >
            {callbacks.length === 0 ? <Muted>None</Muted> : callbacks.map(({ l, c }) => {
              const due = dueIds.has(l.id);
              return (
                <div key={l.id} style={{ ...rowStyle, display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', borderLeft: due ? `3px solid ${FIELD.warn}` : '3px solid transparent', paddingLeft: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{l.name}</div>
                    <Muted>{due ? 'Due now' : `${dayKey(new Date(c.callbackAt!)) === tKey ? 'Today' : dayLabel(c.callbackAt!)} ${timeOf(c.callbackAt!)}`} · set by {firstName(c.dialerId)}{c.notes ? ` · ${c.notes.slice(0, 50)}` : ''}</Muted>
                  </div>
                  <FButton small variant={due ? 'primary' : 'ghost'} style={{ borderRadius: 2 }} onClick={() => load(l.id)}>Open</FButton>
                </div>
              );
            })}
          </Panel>

          <PhonesDncReview caller={me} />
        </div>
      </div>

      </>}

      <Divider />

      <SectionHeader label="My bookings" />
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
      <div>
        {groups[tab].length === 0 ? <Muted>Nothing in this list.</Muted> : groups[tab].slice(0, 25).map(a => (
          <div key={a.id} style={{ ...rowStyle, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{a.homeowner}</div>
              <Muted>{a.address}, {a.city}</Muted>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <Muted>{dayLabel(a.start)} {timeOf(a.start)}</Muted>
              <FChip variant={APPT_STATE[a.state].chip}>{APPT_STATE[a.state].label}</FChip>
            </div>
          </div>
        ))}
      </div>
      <Toast text={toast} />
    </div>
  );
}
