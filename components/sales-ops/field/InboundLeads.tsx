'use client';

// Plot / Dialer / Web leads
// New leads from our web forms, oldest first, with how long each has waited.
// A caller claims one, calls or texts it through the same phone system as the
// call list, logs how it went (each dial counts as a try), books a visit with
// the shared booking form, or discards it with a reason. Unclaimed leads that
// have waited more than 15 minutes stand out. A small report below shows each
// day: how many came in, were claimed, minutes to the first call, reached and
// booked.

import { useEffect, useMemo, useRef, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FChip, FStatTile, FTable } from './primitives';
import { newId, useField } from './FieldStore';
import BookVisitForm from './BookVisitForm';
import PhonesContactLog from './PhonesContactLog';
import { Drawer, Hint, KV, Label, Mono, Muted, Segmented, Select, Toast, inputStyle, useToast } from './ui';
import { addDays, dayKey, firstName, nameOf, userById } from '../../../lib/sales-ops/field/mock-data';
import { dayLabel, timeOf } from '../../../lib/sales-ops/field/labels';
import { smsHref, telHref, type CallHandle, type CallState, type DialerProvider } from '../../../lib/sales-ops/field/dialer';
import { finishCall } from '../../../lib/sales-ops/field/calls';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { addConsent, okToDialNow, startInboundCall } from '../../../lib/sales-ops/field/phones';
import type { CallOutcome, FieldState, InboundLead, Zone } from '../../../lib/sales-ops/field/types';
import { useIsPlotNarrow } from '../useBreakpoint';

type Outcome = InboundLead['outcome'];
const OPEN: Outcome[] = ['new', 'reached', 'no_answer'];
const STALE_MIN = 15;

const OUTCOME_LABEL: Record<Outcome, string> = {
  new: 'New', reached: 'Reached', no_answer: 'No answer', booked: 'Booked', not_interested: 'Not interested', bad_info: 'Bad info', discarded: 'Discarded',
};
const OUTCOME_CHIP: Record<Outcome, 'good' | 'warn' | 'bad' | 'mute' | 'acc'> = {
  new: 'acc', reached: 'acc', no_answer: 'mute', booked: 'good', not_interested: 'warn', bad_info: 'warn', discarded: 'mute',
};
const RESULTS: Array<{ id: Exclude<Outcome, 'new' | 'booked' | 'discarded'>; call: CallOutcome }> = [
  { id: 'reached', call: 'connected' },
  { id: 'no_answer', call: 'no_answer' },
  { id: 'not_interested', call: 'not_interested' },
  { id: 'bad_info', call: 'bad_number' },
];
const DISCARD_REASONS = ['Duplicate', 'Test or spam', 'Outside our area', 'Already a customer'];
const STATE_LABEL: Record<CallState, string> = {
  idle: 'Ready', dialing: 'Dialing', ringing: 'Ringing', connected: 'Connected', ended: 'Call ended', failed: 'Call failed',
};
const squareBtn: React.CSSProperties = { borderRadius: 2, minHeight: 44 };

export function waited(fromIso: string, to: number): string {
  const min = Math.max(0, Math.floor((to - new Date(fromIso).getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${min % 60} min`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ${h % 24} h`;
}

// First dial to a web lead: the call log, then the contact record. Rows from
// before calls were logged only have a try count; their claim time stands in.
function firstCallAt(s: FieldState, x: InboundLead): string | null {
  const times = [
    ...s.calls.filter(c => c.leadId === x.id).map(c => c.at),
    ...s.consent.filter(e => e.leadId === x.id && e.kind === 'called').map(e => e.at),
  ].sort();
  if (times[0]) return times[0];
  return x.attempts > 0 ? x.claimedAt : null;
}

function fill(tpl: string, x: InboundLead, rep: string) {
  return tpl
    .replaceAll('{first}', x.name.split(' ')[0])
    .replaceAll('{rep}', firstName(rep))
    .replaceAll('{utility}', 'power')
    .replaceAll('{city}', x.city);
}

export default function InboundLeads({ me, provider, template }: { me: string; provider: DialerProvider; template: string }) {
  const { state, update, today, now } = useField();
  const narrow = useIsPlotNarrow();
  const [toast, showToast] = useToast();
  const [view, setView] = useState<'open' | 'mine' | 'done'>('open');
  const [openId, setOpenId] = useState<string | null>(null);
  const [step, setStep] = useState<null | 'book' | 'discard'>(null);
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [campaignId, setCampaignId] = useState('');

  // Live call
  const [callState, setCallState] = useState<CallState>('idle');
  const [callError, setCallError] = useState<string | undefined>();
  const [started, setStarted] = useState(false);
  const handle = useRef<CallHandle | null>(null);
  const callId = useRef<string | null>(null);
  const callMeta = useRef<{ providerCallId?: string; recordingUrl?: string; durationSec?: number; connectedAt?: number }>({});
  const live = callState === 'dialing' || callState === 'ringing' || callState === 'connected';
  useEffect(() => () => handle.current?.hangUp(), []);

  const all = useMemo(() => [...state.inbound].sort((a, b) => a.receivedAt.localeCompare(b.receivedAt)), [state.inbound]);
  const open = all.filter(x => OPEN.includes(x.outcome));
  const stale = (x: InboundLead) => !x.claimedBy && OPEN.includes(x.outcome) && now - new Date(x.receivedAt).getTime() > STALE_MIN * 60_000;
  const lists = {
    open,
    mine: open.filter(x => x.claimedBy === me),
    done: all.filter(x => !OPEN.includes(x.outcome)).reverse(),
  };
  const current = openId ? state.inbound.find(x => x.id === openId) ?? null : null;
  const tKey = dayKey(today);

  // Booking needs a campaign for the hourly cap. Guess from call-list leads in the same city.
  const campaigns = state.campaigns.filter(c => !c.archivedAt);
  const guess = (x: InboundLead) => state.leads.find(l => l.city === x.city)?.campaignId ?? campaigns[0]?.id ?? '';
  const zoneFor = (x: InboundLead): Zone => state.leads.find(l => l.city === x.city)?.zone ?? userById(me)?.zone ?? 'east';

  function resetCall() {
    handle.current = null;
    callId.current = null;
    callMeta.current = {};
    setCallState('idle');
    setCallError(undefined);
    setStarted(false);
  }

  function openLead(id: string | null) {
    if (handle.current && live) handle.current.hangUp();
    resetCall();
    setStep(null);
    setNotes('');
    setReason('');
    setOpenId(id);
    const x = id ? state.inbound.find(i => i.id === id) : undefined;
    if (x) setCampaignId(guess(x));
  }

  function claim(x: InboundLead, s: FieldState): FieldState {
    if (x.claimedBy === me) return s;
    const at = new Date().toISOString();
    const next = { ...s, inbound: s.inbound.map(i => i.id === x.id ? { ...i, claimedBy: me, claimedAt: i.claimedAt && i.claimedBy === me ? i.claimedAt : at } : i) };
    return addAudit(next, me, 'inbound.claim', x.name, x.claimedBy ? `Took it over from ${nameOf(x.claimedBy)}` : `Claimed after ${waited(x.receivedAt, Date.now())}`);
  }

  function release(x: InboundLead) {
    update(s => addAudit({ ...s, inbound: s.inbound.map(i => i.id === x.id ? { ...i, claimedBy: null, claimedAt: null } : i) }, me, 'inbound.release', x.name, 'Let it go back to the queue'));
    showToast(`${x.name} is back in the queue`);
  }

  // Log the dial and the contact, claiming the lead if nobody has it.
  function logDial(x: InboundLead) {
    const id = newId('call');
    callId.current = id;
    update(s => {
      const claimed = claim(x, s);
      const dialed = startInboundCall(claimed, { id, inboundId: x.id, phone: x.phone, rep: me, provider: provider.id });
      return addConsent(dialed, { leadId: x.id, phone: x.phone, kind: 'called', text: 'Called', source: `Web lead, ${provider.label}`, by: me });
    });
  }

  async function placeCall(x: InboundLead) {
    if (!okToDialNow(state)) return;
    const u = userById(me);
    if (!u) return;
    logDial(x);
    setStarted(true);
    setCallError(undefined);
    callMeta.current = {};
    handle.current = await provider.startCall(
      { leadId: x.id, name: x.name, phone: x.phone },
      { id: u.id, name: u.name, providerUserId: u.dialerUserId },
      e => {
        setCallState(e.state);
        setCallError(e.error);
        const m = callMeta.current;
        callMeta.current = {
          providerCallId: e.providerCallId ?? m.providerCallId,
          recordingUrl: e.recordingUrl ?? m.recordingUrl,
          durationSec: e.durationSec ?? m.durationSec,
          connectedAt: e.state === 'connected' ? e.at : m.connectedAt,
        };
      },
    );
  }

  // Put a result on the web lead and on the call it came from.
  function logResult(x: InboundLead, outcome: Exclude<Outcome, 'new' | 'discarded'>, call: CallOutcome, extra: (s: FieldState) => FieldState = s => s) {
    if (live) handle.current?.hangUp();
    const m = callMeta.current;
    const durationSec = m.durationSec ?? (m.connectedAt ? Math.round((Date.now() - m.connectedAt) / 1000) : undefined);
    const cid = callId.current;
    const note = notes.trim();
    update(s => {
      let next = extra(claim(x, s));
      if (cid) next = finishCall(next, cid, me, call, { notes: note, durationSec, providerCallId: m.providerCallId, recordingUrl: m.recordingUrl });
      next = {
        ...next,
        inbound: next.inbound.map(i => i.id === x.id ? { ...i, outcome, notes: note ? [i.notes, note].filter(Boolean).join('\n') : i.notes } : i),
      };
      next = addConsent(next, { leadId: x.id, phone: x.phone, kind: 'result', text: `${OUTCOME_LABEL[outcome]}${note ? `: ${note}` : ''}`, source: 'Web lead', by: me });
      return addAudit(next, me, 'inbound.result', x.name, OUTCOME_LABEL[outcome]);
    });
    showToast(`${OUTCOME_LABEL[outcome]} logged for ${x.name}`);
    resetCall();
    setNotes('');
    setStep(null);
    if (!OPEN.includes(outcome)) setOpenId(null);
  }

  function discard(x: InboundLead) {
    const why = [reason, notes.trim()].filter(Boolean).join(': ');
    if (!why) return;
    if (live) handle.current?.hangUp();
    update(s => addAudit({
      ...s,
      inbound: s.inbound.map(i => i.id === x.id ? { ...i, outcome: 'discarded', notes: [i.notes, `Discarded: ${why}`].filter(Boolean).join('\n') } : i),
    }, me, 'inbound.discard', x.name, why));
    showToast(`${x.name} discarded`);
    openLead(null);
  }

  // Report: last 7 days, newest first.
  const report = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const dk = dayKey(addDays(today, -i));
      const rows = state.inbound.filter(x => dayKey(new Date(x.receivedAt)) === dk);
      const mins = rows
        .map(x => { const f = firstCallAt(state, x); return f ? (new Date(f).getTime() - new Date(x.receivedAt).getTime()) / 60_000 : null; })
        .filter((m): m is number => m !== null && m >= 0)
        .sort((a, b) => a - b);
      const median = mins.length ? Math.round(mins[Math.floor((mins.length - 1) / 2)]) : null;
      const reached = rows.filter(x => ['reached', 'booked', 'not_interested'].includes(x.outcome)
        || state.calls.some(c => c.leadId === x.id && (c.outcome === 'connected' || c.outcome === 'booked'))).length;
      return { dk, received: rows.length, claimed: rows.filter(x => x.claimedBy || x.claimedAt).length, median, called: mins.length, reached, booked: rows.filter(x => x.outcome === 'booked').length };
    });
  }, [state, today]);

  const shown = lists[view];
  const staleCount = open.filter(stale).length;

  return (
    <div data-testid="inbound-leads">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 18 }}>
        <FStatTile label="Waiting" value={open.filter(x => !x.claimedBy).length} accent />
        <FStatTile label={`Over ${STALE_MIN} min`} value={staleCount} />
        <FStatTile label="Mine" value={lists.mine.length} />
        <FStatTile label="Booked today" value={state.inbound.filter(x => {
          const a = x.outcome === 'booked' && x.apptId ? state.appointments.find(p => p.id === x.apptId) : undefined;
          return !!a && dayKey(new Date(a.createdAt)) === tKey;
        }).length} />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
        <Segmented<'open' | 'mine' | 'done'>
          options={[
            { id: 'open', label: `Open ${lists.open.length}` },
            { id: 'mine', label: `Mine ${lists.mine.length}` },
            { id: 'done', label: `Done ${lists.done.length}` },
          ]}
          value={view}
          onChange={setView}
        />
        <Muted>Oldest first<Hint>Leads from our web forms. Claim one so nobody else calls it. Anything unclaimed for {STALE_MIN} minutes is marked.</Hint></Muted>
      </div>

      <div style={{ marginBottom: 26 }}>
        {shown.length === 0 ? <Muted>Nothing here.</Muted> : shown.slice(0, 60).map(x => {
          const late = stale(x);
          return (
            <div
              key={x.id}
              data-testid="inbound-row"
              style={{
                padding: '10px 0 10px 10px', borderBottom: `1px solid ${FIELD.line}`,
                borderLeft: `3px solid ${late ? FIELD.warn : x.claimedBy === me ? FIELD.accent : 'transparent'}`,
                display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center',
                background: late ? 'rgba(255,181,71,0.06)' : undefined,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 15, fontWeight: 600 }}>{x.name}</span>
                  <FChip variant={OUTCOME_CHIP[x.outcome]}>{OUTCOME_LABEL[x.outcome]}</FChip>
                  {late && <FChip variant="warn">Waiting {STALE_MIN}+ min</FChip>}
                </div>
                <Muted>
                  {x.source} · {x.city} · {view === 'done' ? `${dayLabel(x.receivedAt)} ${timeOf(x.receivedAt)}` : x.claimedBy ? `${firstName(x.claimedBy)} has it` : `waiting ${waited(x.receivedAt, now)}`}
                  {x.attempts ? ` · ${x.attempts} ${x.attempts === 1 ? 'try' : 'tries'}` : ''}
                </Muted>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                {OPEN.includes(x.outcome) && !x.claimedBy && (
                  <FButton small style={{ borderRadius: 2 }} onClick={() => { update(s => claim(x, s)); openLead(x.id); }}>Claim</FButton>
                )}
                <FButton small variant="ghost" style={{ borderRadius: 2 }} onClick={() => openLead(x.id)}>Open</FButton>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ borderTop: `2px solid ${FIELD.lineHi}`, paddingTop: 10 }}>
        <div style={{ fontFamily: FIELD.fontMono, fontSize: 11, letterSpacing: '0.18em', textTransform: 'uppercase', color: FIELD.inkBody, marginBottom: 10 }}>
          Web leads by day<Hint>Minutes to first call is the middle value for leads that day that got a call.</Hint>
        </div>
        <div style={{ overflowX: 'auto' }} data-testid="inbound-report">
          <FTable
            compact
            headers={[
              { label: 'Day', align: 'left' }, { label: 'In', mono: true }, { label: 'Claimed', mono: true },
              { label: narrow ? 'Min to call' : 'Minutes to first call', mono: true }, { label: 'Reached', mono: true }, { label: 'Booked', mono: true },
            ]}
            rows={report.map(r => ({
              cells: [
                r.dk === tKey ? 'Today' : dayLabel(`${r.dk}T12:00:00`),
                r.received, r.claimed, r.median === null ? '-' : r.median, r.reached, r.booked,
              ],
            }))}
          />
        </div>
      </div>

      {current && (
        <Drawer
          title={current.name}
          sub={`${current.source} · came in ${dayLabel(current.receivedAt)} ${timeOf(current.receivedAt)}`}
          onClose={() => openLead(null)}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <KV rows={[
              ['Phone', <Mono key="p" style={{ fontSize: 16, fontWeight: 700 }}>{current.phone}</Mono>],
              ...(current.email ? [['Email', current.email] as [string, React.ReactNode]] : []),
              ['Address', `${current.address}, ${current.city}`],
              ['Status', <FChip key="s" variant={OUTCOME_CHIP[current.outcome]}>{OUTCOME_LABEL[current.outcome]}</FChip>],
              ['Waited', current.claimedAt ? `${waited(current.receivedAt, new Date(current.claimedAt).getTime())} before it was claimed` : waited(current.receivedAt, now)],
              ['Claimed by', current.claimedBy ? nameOf(current.claimedBy) : 'Nobody yet'],
              ['Tries', String(current.attempts)],
              ...(current.notes ? [['Notes', <span key="n" style={{ whiteSpace: 'pre-wrap' }}>{current.notes}</span>] as [string, React.ReactNode]] : []),
            ]} />

            {OPEN.includes(current.outcome) && (
              <>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {!current.claimedBy && <FButton style={squareBtn} onClick={() => update(s => claim(current, s))}>Claim it</FButton>}
                  {current.claimedBy && current.claimedBy !== me && (
                    <FButton variant="ghost" style={squareBtn} onClick={() => {
                      if (window.confirm(`${nameOf(current.claimedBy)} has this lead. Take it over?`)) update(s => claim(current, s));
                    }}>Take it over</FButton>
                  )}
                  {current.claimedBy === me && <FButton variant="ghost" style={squareBtn} onClick={() => release(current)}>Let it go</FButton>}
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {provider.kind === 'manual' ? (
                    <a
                      href={telHref(current.phone)}
                      onClick={e => { if (!okToDialNow(state)) { e.preventDefault(); return; } logDial(current); setStarted(true); }}
                      style={{ ...squareBtn, display: 'inline-flex', alignItems: 'center', padding: '0 22px', background: FIELD.accent, color: FIELD.accentInk, fontWeight: 700, fontSize: 15, textDecoration: 'none' }}
                    >Call</a>
                  ) : live ? (
                    <FButton variant="destructive" style={squareBtn} onClick={() => handle.current?.hangUp()}>Hang up</FButton>
                  ) : (
                    <FButton style={squareBtn} onClick={() => void placeCall(current)}>{started ? 'Call again' : 'Call'}</FButton>
                  )}
                  <a
                    href={smsHref(current.phone, fill(template, current, me))}
                    onClick={() => update(s => addConsent(claim(current, s), { leadId: current.id, phone: current.phone, kind: 'texted', text: fill(template, current, me), source: 'Web lead', by: me }))}
                    style={{ ...squareBtn, display: 'inline-flex', alignItems: 'center', padding: '0 16px', border: `1px solid ${FIELD.lineHi}`, color: FIELD.ink, fontSize: 14, textDecoration: 'none' }}
                  >Text</a>
                  <span style={{ marginLeft: 'auto', fontFamily: FIELD.fontMono, fontSize: 12, letterSpacing: '0.12em', textTransform: 'uppercase', color: callState === 'connected' ? FIELD.good : callState === 'failed' ? FIELD.bad : FIELD.inkSubtle }}>
                    {provider.kind === 'manual' && started ? 'On your phone' : STATE_LABEL[callState]}
                  </span>
                </div>
                {callError && <div style={{ color: FIELD.bad, fontSize: 13 }}>{callError}</div>}

                <div>
                  <Label optional>Notes</Label>
                  <textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} maxLength={1000} style={{ ...inputStyle, borderRadius: 2, resize: 'vertical' }} placeholder="What they want, best time, who to ask for" />
                </div>

                {step === null && (
                  <div>
                    <Label>How did it go</Label>
                    {started ? (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
                        {RESULTS.map(r => (
                          <FButton key={r.id} variant="ghost" style={squareBtn} onClick={() => logResult(current, r.id, r.call)}>{OUTCOME_LABEL[r.id]}</FButton>
                        ))}
                        <FButton style={squareBtn} onClick={() => setStep('book')}>Book a visit</FButton>
                        <FButton variant="destructive" style={squareBtn} onClick={() => setStep('discard')}>Discard</FButton>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <Muted>Results show once you call.</Muted>
                        <FButton small variant="ghost" style={{ borderRadius: 2, marginLeft: 'auto' }} onClick={() => setStep('discard')}>Discard</FButton>
                      </div>
                    )}
                  </div>
                )}

                {step === 'discard' && (
                  <div>
                    <Label>Why discard it</Label>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                      {DISCARD_REASONS.map(r => (
                        <FButton key={r} small variant={reason === r ? 'primary' : 'ghost'} style={{ borderRadius: 2 }} onClick={() => setReason(r === reason ? '' : r)}>{r}</FButton>
                      ))}
                    </div>
                    <Muted>Pick one or write it in the notes.</Muted>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
                      <FButton variant="ghost" style={squareBtn} onClick={() => setStep(null)}>Back</FButton>
                      <FButton variant="destructive" style={squareBtn} disabled={!reason && !notes.trim()} onClick={() => discard(current)}>Discard lead</FButton>
                    </div>
                  </div>
                )}

                {step === 'book' && (
                  <div>
                    <Label>Campaign</Label>
                    <Select
                      ariaLabel="Campaign"
                      value={campaignId}
                      onChange={setCampaignId}
                      options={campaigns.map(c => ({ id: c.id, label: c.name }))}
                      style={{ width: '100%', marginBottom: 12 }}
                    />
                    <BookVisitForm
                      key={campaignId}
                      campaignId={campaignId}
                      onCancel={() => setStep(null)}
                      onBook={({ start, notes: visitNotes, closerId, qualification, history }) => {
                        const apptId = newId('apn');
                        const x = current;
                        logResult(x, 'booked', 'booked', s => ({
                          ...s,
                          appointments: [...s.appointments, {
                            id: apptId, homeowner: x.name, phone: x.phone, address: x.address, city: x.city,
                            zone: zoneFor(x), campaignId, setterId: me, source: 'phone', closerId, start,
                            createdAt: new Date().toISOString(), state: closerId ? 'booked' : 'open', utility: '', monthlyBill: 0,
                            hasBattery: false, notes: [visitNotes, notes.trim(), `Web lead from ${x.source}`].filter(Boolean).join(' '),
                            bookingMethod: 'inbound', qualification, history,
                          }],
                          inbound: s.inbound.map(i => i.id === x.id ? { ...i, apptId } : i),
                        }));
                      }}
                    />
                  </div>
                )}
              </>
            )}

            {current.apptId && (() => {
              const a = state.appointments.find(p => p.id === current.apptId);
              return a ? <Muted>Visit {dayLabel(a.start)} {timeOf(a.start)} · {a.closerId ? nameOf(a.closerId) : 'open for dispatch'}</Muted> : null;
            })()}

            <PhonesContactLog leadId={current.id} phone={current.phone} me={me} source="Web lead" blocked={current.outcome === 'discarded'} />
          </div>
        </Drawer>
      )}
      <Toast text={toast} />
    </div>
  );
}
