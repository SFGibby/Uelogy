'use client';

// Field Desk / Calendar and dispatch
// Day view by closer, open visits, and a draft of tomorrow that a dispatcher
// builds, auto-fills, adjusts and then sends to closers.
// Blocked time shows in each closer's column and keeps auto-fill away from
// them. The visit drawer moves, cancels, marks no show and reassigns, and
// every change lands in the visit's history (rules live in VisitTools.ts).

import { useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard, FChip } from './primitives';
import { useField } from './FieldStore';
import { useActor } from './Actor';
import { AddressLink, Divider, Drawer, Empty, FilterChip, KV, Label, Muted, Mono, RouteLinks, SectionHeader, Segmented, Select, Toast, inputStyle, useToast } from './ui';
import { directionsUrl, placeOf, routeUrls } from '../../../lib/sales-ops/field/directions';
import { closers, addDays, campaignById, dayKey, firstName, nameOf, userById } from '../../../lib/sales-ops/field/mock-data';
import { APPT_STATE, dayLabel, timeOf } from '../../../lib/sales-ops/field/labels';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import type { Appointment, ApptState, CalendarBlock, DispatchDraft, FieldState } from '../../../lib/sales-ops/field/types';
import { useIsPlotNarrow } from '../useBreakpoint';
import { HOLDS_SLOT, VISIT_MINUTES, blockSpan, blocksOnDay, changeAppt, checkSlot, closerBlocked, hourOptions, label12, withHistory } from './VisitTools';
import { VisitBlockForm, VisitBlockList, VisitBlockStrip, VisitHistory, VisitReportSummary, qualificationRows } from './VisitParts';

const routeFor = (list: Appointment[]) => routeUrls(list.filter(a => HOLDS_SLOT(a)).map(placeOf));

const LEGEND: ApptState[] = ['open', 'booked', 'confirmed', 'sitting', 'signed', 'no_sale', 'no_show'];

const whenLabel = (iso: string) => `${dayLabel(iso)} at ${timeOf(iso)}`;

export default function CalendarView() {
  const { state, update, today } = useField();
  const [me] = useActor();
  const narrow = useIsPlotNarrow();
  const [off, setOff] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [blocking, setBlocking] = useState(false);
  const [toast, showToast] = useToast();

  const day = addDays(today, off);
  const dKey = dayKey(day);
  const dayAppts = state.appointments
    .filter(a => dayKey(new Date(a.start)) === dKey)
    .sort((a, b) => a.start.localeCompare(b.start));
  const dayBlocks = blocksOnDay(state.blocks ?? [], dKey);
  const everyoneBlocks = dayBlocks.filter(b => b.userId === null);
  const iAmCloser = userById(me)?.role === 'closer';
  const upcoming = (state.blocks ?? [])
    .filter(b => Date.parse(b.end) > today.getTime() - 86_400_000 && (!iAmCloser || b.userId === me || b.userId === null))
    .sort((a, b) => a.start.localeCompare(b.start));

  const columns: Array<{ id: string | null; title: string; sub: string; list: Appointment[]; blocks: CalendarBlock[] }> = [
    { id: null, title: 'Needs a closer', sub: 'Not assigned', list: dayAppts.filter(a => !a.closerId && HOLDS_SLOT(a)), blocks: [] },
    ...closers().map(c => ({ id: c.id, title: c.name, sub: `${c.zone[0].toUpperCase()}${c.zone.slice(1)} side`, list: dayAppts.filter(a => a.closerId === c.id), blocks: dayBlocks.filter(b => b.userId === c.id) })),
  ];

  const openAppt = openId ? state.appointments.find(a => a.id === openId) ?? null : null;

  return (
    <div>
      <SectionHeader
        label="Calendar"
        sub={`${dayLabel(day.toISOString())} · ${dayAppts.filter(HOLDS_SLOT).length} visits`}
        right={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {[-1, 0, 1, 2, 3, 4].map(o => (
              <FilterChip key={o} active={off === o} onClick={() => setOff(o)}>
                {o === -1 ? 'Yesterday' : o === 0 ? 'Today' : o === 1 ? 'Tomorrow' : addDays(today, o).toLocaleDateString('en-US', { weekday: 'short' })}
              </FilterChip>
            ))}
            <FButton small variant="ghost" onClick={() => setBlocking(true)}>Block time</FButton>
          </div>
        }
      />

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        {LEGEND.map(s => <FChip key={s} variant={APPT_STATE[s].chip}>{APPT_STATE[s].label}</FChip>)}
      </div>

      {everyoneBlocks.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
          {everyoneBlocks.map(bl => (
            <div key={bl.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 12px', borderRadius: FIELD.radiusCard, background: FIELD.chipBg.warn, color: FIELD.chipText.warn, fontSize: 13 }}>
              <Mono style={{ fontWeight: 700 }}>{blockSpan(bl)}</Mono>
              <span>No visits for anyone: {bl.reason}</span>
            </div>
          ))}
        </div>
      )}

      {narrow ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {columns.filter(c => c.id === null || c.list.length > 0 || c.blocks.length > 0).map(col => (
            <FCard key={col.id ?? 'open'} title={col.title} titleRight={<span style={{ display: 'inline-flex', gap: 10, alignItems: 'center' }}>{col.id && <RouteLinks urls={routeFor(col.list)} />}<Mono style={{ fontSize: 13 }}>{col.list.length}</Mono></span>} accentTop={col.id === null && col.list.length ? FIELD.bad : undefined}>
              <ColumnList list={col.list} blocks={col.blocks} onOpen={setOpenId} />
            </FCard>
          ))}
          {columns.filter(c => c.id !== null && c.list.length === 0 && c.blocks.length === 0).length > 0 && (
            <Muted>No visits for {columns.filter(c => c.id !== null && c.list.length === 0 && c.blocks.length === 0).map(c => firstName(c.id)).join(', ')}.</Muted>
          )}
        </div>
      ) : (
        <div style={{ overflowX: 'auto', paddingBottom: 6 }}>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns.length}, minmax(190px, 1fr))`, gap: 10, minWidth: columns.length * 200 }}>
            {columns.map(col => (
              <div key={col.id ?? 'open'} style={{ background: col.id === null ? 'rgba(255,94,122,0.07)' : FIELD.surfaceSub, borderRadius: FIELD.radiusCard, padding: 8, minHeight: 200 }}>
                <div style={{ padding: '2px 4px 8px' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                    <span>{col.title}</span><Mono>{col.list.length}</Mono>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}><Muted>{col.sub}</Muted>{col.id && <RouteLinks urls={routeFor(col.list)} />}</div>
                </div>
                <ColumnList list={col.list} blocks={col.blocks} onOpen={setOpenId} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        <FCard title="Blocked time" titleRight={<FButton small variant="ghost" onClick={() => setBlocking(true)}>Add</FButton>}>
          <VisitBlockList blocks={upcoming} emptyText="Nobody has time blocked. Closers and dispatch can block hours here." />
        </FCard>
      </div>

      <Divider />
      <DispatchPanel />

      {openAppt && <ApptDrawer appt={openAppt} onClose={() => setOpenId(null)} me={me} update={update} state={state} onToast={showToast} />}
      {blocking && (
        <Drawer title="Block time" sub={iAmCloser ? 'You will not get visits in these hours.' : 'Nobody gets sent visits in these hours.'} onClose={() => setBlocking(false)}>
          <VisitBlockForm onlyUserId={iAmCloser ? me : undefined} startOffset={Math.max(0, off)} onDone={msg => { setBlocking(false); showToast(msg); }} />
        </Drawer>
      )}
      <Toast text={toast} />
    </div>
  );
}

function ColumnList({ list, blocks, onOpen }: { list: Appointment[]; blocks: CalendarBlock[]; onOpen: (id: string) => void }) {
  if (list.length === 0 && blocks.length === 0) return <Empty>Free</Empty>;
  const items: Array<{ at: string; block?: CalendarBlock; appt?: Appointment }> = [
    ...blocks.map(b => ({ at: b.start, block: b })),
    ...list.map(a => ({ at: a.start, appt: a })),
  ].sort((x, y) => x.at.localeCompare(y.at));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {items.map(it => it.block ? <VisitBlockStrip key={it.block.id} bl={it.block} /> : (() => {
        const a = it.appt!;
        const gone = !HOLDS_SLOT(a);
        return (
          <button
            key={a.id}
            type="button"
            onClick={() => onOpen(a.id)}
            style={{
              textAlign: 'left', background: FIELD.surface, border: `1px solid ${FIELD.lineHi}`,
              borderLeft: `4px solid ${FIELD.chipText[APPT_STATE[a.state].chip]}`,
              borderRadius: FIELD.radius, padding: '8px 10px', cursor: 'pointer', fontFamily: FIELD.fontSans, color: FIELD.ink,
              opacity: gone ? 0.55 : 1,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
              <Mono style={{ fontSize: 13, fontWeight: 700, textDecoration: gone ? 'line-through' : undefined }}>{timeOf(a.start)}</Mono>
              <span style={{ fontSize: 11, color: FIELD.inkSubtle }}>{a.source === 'door' ? 'Door set' : 'Phone set'}</span>
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>{a.homeowner}</div>
            <div style={{ fontSize: 12, color: FIELD.inkSubtle, marginBottom: 5 }}>{a.city}</div>
            <FChip variant={APPT_STATE[a.state].chip}>{APPT_STATE[a.state].label}</FChip>
          </button>
        );
      })())}
    </div>
  );
}

const CANCEL_REASONS = ['Homeowner canceled', 'Not a fit', 'Booked twice', 'Booked by mistake'];

function ApptDrawer({ appt, onClose, me, update, state, onToast }: {
  appt: Appointment; onClose: () => void; me: string; state: FieldState;
  update: ReturnType<typeof useField>['update']; onToast: (t: string) => void;
}) {
  const { today, now } = useField();
  const [mode, setMode] = useState<null | 'cancel' | 'move'>(null);
  const [reason, setReason] = useState('');
  const [moveOff, setMoveOff] = useState(() => Math.max(0, Math.round((new Date(new Date(appt.start).setHours(0, 0, 0, 0)).getTime() - new Date(new Date(today).setHours(0, 0, 0, 0)).getTime()) / 86_400_000)));
  const times = hourOptions(state);
  const startHour = `${String(new Date(appt.start).getHours()).padStart(2, '0')}:00`;
  const [moveTime, setMoveTime] = useState(times.includes(startHour) ? startHour : times[0] ?? '09:00');

  function act(what: string, p: Partial<Appointment>, toast?: string) {
    update(s => changeAppt(s, appt.id, me, what, p));
    if (toast) onToast(toast);
  }

  const gone = appt.state === 'canceled' || appt.state === 'no_show';
  const finished = ['signed', 'no_sale', 'not_home'].includes(appt.state);
  const startD = new Date(appt.start);
  const closerBlock = appt.closerId ? closerBlocked(state.blocks ?? [], startD, appt.closerId) : undefined;

  const moveTo = (() => {
    const d = addDays(today, moveOff);
    const [h, m] = moveTime.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  })();
  const moveCheck = checkSlot(state, appt.campaignId, moveTo, appt.closerId, appt.id);
  const movePast = moveTo.getTime() < now - 15 * 60_000;
  const sameSlot = moveTo.toISOString() === new Date(appt.start).toISOString();

  function doMove() {
    act(`Moved from ${whenLabel(appt.start)} to ${whenLabel(moveTo.toISOString())}`, { start: moveTo.toISOString(), state: 'moved' }, `Moved to ${whenLabel(moveTo.toISOString())}.`);
    setMode(null);
  }
  function doCancel() {
    const r = reason.trim();
    update(s => addAudit(changeAppt(s, appt.id, me, `Canceled: ${r}`, { state: 'canceled' }), me, 'visit.cancel', appt.homeowner, r));
    onToast('Visit canceled.');
    setMode(null);
  }

  return (
    <Drawer
      title={appt.homeowner}
      sub={`${dayLabel(appt.start)} at ${timeOf(appt.start)}`}
      onClose={onClose}
      footer={
        mode === 'cancel' ? (
          <>
            <FButton variant="ghost" onClick={() => setMode(null)}>Keep it</FButton>
            <FButton variant="destructive" disabled={!reason.trim()} onClick={doCancel}>Cancel visit</FButton>
          </>
        ) : gone ? (
          <FButton variant="ghost" onClick={() => act('Brought it back', { state: appt.closerId ? 'booked' : 'open' }, 'Visit is back on.')}>Bring it back</FButton>
        ) : !finished ? (
          <>
            <FButton variant="ghost" onClick={() => act('Marked no show', { state: 'no_show' }, 'Marked as a no show.')}>No show</FButton>
            <FButton variant="destructive" onClick={() => setMode('cancel')}>Cancel visit</FButton>
          </>
        ) : undefined
      }
    >
      <div style={{ marginBottom: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <FChip variant={APPT_STATE[appt.state].chip}>{APPT_STATE[appt.state].label}</FChip>
        {closerBlock && <FChip variant="warn">{nameOf(appt.closerId)} is out {blockSpan(closerBlock)}</FChip>}
      </div>

      {mode === 'cancel' && (
        <div style={{ marginBottom: 16, padding: 12, border: `1px solid ${FIELD.lineHi}`, borderRadius: FIELD.radiusCard }}>
          <Label>Why is it canceled?</Label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            {CANCEL_REASONS.map(r => <FilterChip key={r} active={reason === r} onClick={() => setReason(r)}>{r}</FilterChip>)}
          </div>
          <input aria-label="Cancel reason" value={reason} onChange={e => setReason(e.target.value)} placeholder="Or write the reason" maxLength={140} style={inputStyle} />
        </div>
      )}

      <KV rows={[
        ['Address', <AddressLink key="a" href={directionsUrl(placeOf(appt))}>{`${appt.address}, ${appt.city}`}</AddressLink>],
        ['Phone', <Mono key="p">{appt.phone || 'Not captured'}</Mono>],
        ['Set by', `${nameOf(appt.setterId)}, ${appt.source === 'door' ? 'at the door' : 'by phone'}`],
        ['Campaign', campaignById(appt.campaignId)?.name ?? ''],
        ['Utility', appt.monthlyBill ? `${appt.utility}, $${appt.monthlyBill} a month` : appt.utility || 'Not asked'],
        ['Battery now', appt.hasBattery ? 'Yes' : 'No'],
        ...qualificationRows(appt),
        ['Notes', appt.notes || 'None'],
      ]} />
      <Divider />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {!gone && !finished && (
          <div>
            <Label>Closer</Label>
            <Select
              ariaLabel="Closer"
              value={appt.closerId ?? ''}
              onChange={v => {
                if ((v || null) === appt.closerId) return;
                const nextState: ApptState = v ? (appt.state === 'open' ? 'booked' : appt.state) : 'open';
                act(v ? (appt.closerId ? `Moved from ${nameOf(appt.closerId)} to ${nameOf(v)}` : `Gave it to ${nameOf(v)}`) : `Took ${nameOf(appt.closerId)} off`, { closerId: v || null, state: nextState });
                const bl = v ? closerBlocked(state.blocks ?? [], startD, v) : undefined;
                onToast(bl ? `${nameOf(v)} has time blocked then (${bl.reason}). Saved anyway.` : v ? `${nameOf(v)} has it.` : 'Back in the open list.');
              }}
              options={[{ id: '', label: 'Nobody (unassign)' }, ...closers().map(c => {
                const bl = closerBlocked(state.blocks ?? [], startD, c.id);
                return { id: c.id, label: bl ? `${c.name} (out then)` : c.name };
              })]}
              style={{ width: '100%' }}
            />
          </div>
        )}
        <div>
          <Label>Where it stands</Label>
          <Select
            ariaLabel="Status"
            value={appt.state}
            onChange={v => { if (v !== appt.state) act(`Marked ${APPT_STATE[v].label.toLowerCase()}`, { state: v }); }}
            options={(Object.keys(APPT_STATE) as ApptState[]).map(s => ({ id: s, label: APPT_STATE[s].label }))}
            style={{ width: '100%' }}
          />
        </div>
        {!finished && !gone && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Label>New time</Label>
              {mode !== 'move' && <FButton small variant="ghost" onClick={() => setMode('move')}>Move it</FButton>}
            </div>
            {mode === 'move' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[0, 1, 2, 3, 4, 5, 6].map(o => (
                    <FilterChip key={o} active={moveOff === o} onClick={() => setMoveOff(o)}>
                      {o === 0 ? 'Today' : o === 1 ? 'Tomorrow' : addDays(today, o).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' })}
                    </FilterChip>
                  ))}
                </div>
                <select aria-label="New time" value={moveTime} onChange={e => setMoveTime(e.target.value)} style={{ ...inputStyle, cursor: 'pointer' }}>
                  {times.map(t => <option key={t} value={t} style={{ background: FIELD.surface }}>{label12(t)}</option>)}
                </select>
                <div style={{ fontSize: 12, color: moveCheck.full ? FIELD.bad : FIELD.inkSubtle }}>
                  {moveCheck.full
                    ? `That hour is full for this campaign (${moveCheck.count} of ${moveCheck.cap}). Pick another.`
                    : `${moveCheck.count} of ${moveCheck.cap} visits in that hour for this campaign.`}
                </div>
                {movePast && <div style={{ fontSize: 12, color: FIELD.bad }}>That time has already passed.</div>}
                {moveCheck.blocks.map(bl => <div key={bl.id} style={{ fontSize: 12, color: FIELD.warn }}>{bl.userId ? nameOf(bl.userId) : 'Everyone'} is out {blockSpan(bl)} ({bl.reason}).</div>)}
                {moveCheck.closerBusy && <div style={{ fontSize: 12, color: FIELD.warn }}>{nameOf(appt.closerId)} already has {moveCheck.closerBusy.homeowner} near then.</div>}
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                  <FButton small variant="ghost" onClick={() => setMode(null)}>Never mind</FButton>
                  <FButton small disabled={moveCheck.full || movePast || sameSlot} onClick={doMove}>Move visit</FButton>
                </div>
              </div>
            )}
          </div>
        )}
        {appt.report && <><Divider /><VisitReportSummary appt={appt} onReopened={() => onToast('Report reopened. The closer can fix it in My day.')} /></>}
        <Divider />
        <VisitHistory appt={appt} />
      </div>
    </Drawer>
  );
}

// ---------------------------------------------------------------------------
// Dispatch

// Fills the draft. Skips closers who have time blocked around the visit, who
// already have a visit that hour, or who hit the per-closer limit.
function autoAssign(appts: Appointment[], draft: DispatchDraft, blocks: CalendarBlock[], booked: Appointment[]): Record<string, string> {
  const load = new Map(draft.closerIds.map(id => [id, 0]));
  const busy = new Map<string, number[]>(draft.closerIds.map(id => [id, []]));
  for (const b of booked) if (b.closerId && busy.has(b.closerId)) busy.get(b.closerId)!.push(Date.parse(b.start));
  const out: Record<string, string> = {};
  let turn = 0;
  for (const a of appts) {
    const at = new Date(a.start);
    const t = at.getTime();
    const free = draft.closerIds.filter(id =>
      (load.get(id) ?? 0) < draft.maxEach &&
      !busy.get(id)!.some(x => Math.abs(x - t) < VISIT_MINUTES * 60_000) &&
      !closerBlocked(blocks, at, id),
    );
    if (free.length === 0) continue;
    let pick: string;
    if (draft.mode === 'nearest') {
      const near = free.filter(id => userById(id)?.zone === a.zone);
      const pool = near.length ? near : free;
      pick = pool.sort((x, y) => (load.get(x)! - load.get(y)!))[0];
    } else {
      const ordered = [...free.slice(turn % free.length), ...free.slice(0, turn % free.length)];
      pick = ordered.sort((x, y) => (load.get(x)! - load.get(y)!))[0];
      turn++;
    }
    out[a.id] = pick;
    load.set(pick, load.get(pick)! + 1);
    busy.get(pick)!.push(t);
  }
  return out;
}

function DispatchPanel() {
  const { state, update, today } = useField();
  const [me] = useActor();
  const narrow = useIsPlotNarrow();
  const draft = state.dispatch;
  const blocks = state.blocks ?? [];
  const tomorrow = addDays(today, 1);
  const tKey = dayKey(tomorrow);
  const open = state.appointments
    .filter(a => dayKey(new Date(a.start)) === tKey && !a.closerId && a.state === 'open')
    .sort((a, b) => a.start.localeCompare(b.start));
  const sentToday = draft.sentAt != null;

  function setDraft(p: Partial<DispatchDraft>) {
    update(s => ({ ...s, dispatch: { ...s.dispatch, ...p } }));
  }
  function toggleCloser(id: string) {
    const has = draft.closerIds.includes(id);
    const closerIds = has ? draft.closerIds.filter(x => x !== id) : [...draft.closerIds, id];
    const assignments = Object.fromEntries(Object.entries(draft.assignments).filter(([, c]) => closerIds.includes(c)));
    setDraft({ closerIds, assignments });
  }
  function send() {
    update(s => {
      const asg = s.dispatch.assignments;
      const n = Object.keys(asg).length;
      const who = new Set(Object.values(asg)).size;
      const s1: FieldState = {
        ...s,
        appointments: s.appointments.map(a => asg[a.id] ? withHistory({ ...a, closerId: asg[a.id], state: 'booked' }, me, `Sent to ${nameOf(asg[a.id])} in dispatch`) : a),
        dispatch: { ...s.dispatch, sentAt: new Date().toISOString(), assignments: {} },
      };
      return addAudit(s1, me, 'dispatch.send', dayLabel(tomorrow.toISOString()), `Sent ${n} visit${n === 1 ? '' : 's'} to ${who} closer${who === 1 ? '' : 's'}.`);
    });
  }

  const loads = new Map<string, number>();
  for (const c of Object.values(draft.assignments)) loads.set(c, (loads.get(c) ?? 0) + 1);
  const assignedCount = Object.keys(draft.assignments).filter(id => open.some(a => a.id === id)).length;

  return (
    <div>
      <SectionHeader
        label="Dispatch for tomorrow"
        sub={`${dayLabel(tomorrow.toISOString())} · ${open.length} visits still need a closer`}
        right={sentToday ? <FChip variant="good">Sent {timeOf(draft.sentAt!)}</FChip> : <FChip variant="warn">Draft</FChip>}
      />

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : '320px minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
        <FCard title="Who is closing">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
            {closers().map(c => {
              const on = draft.closerIds.includes(c.id);
              return (
                <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, padding: '4px 0' }}>
                  <input type="checkbox" checked={on} onChange={() => toggleCloser(c.id)} />
                  <span style={{ flex: 1 }}>{c.name}</span>
                  {(() => { const out = blocksOnDay(blocks, tKey).filter(b => b.userId === c.id || b.userId === null); return out.length ? <Muted style={{ color: FIELD.warn }}>out {out.map(blockSpan).join(', ')}</Muted> : <Muted>{c.zone}</Muted>; })()}
                  {on && <Mono style={{ fontSize: 12, color: (loads.get(c.id) ?? 0) >= draft.maxEach ? FIELD.warnAlt : FIELD.inkSubtle }}>{loads.get(c.id) ?? 0}/{draft.maxEach}</Mono>}
                </label>
              );
            })}
          </div>
          <Label>Most visits per closer</Label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <FButton small variant="ghost" onClick={() => setDraft({ maxEach: Math.max(1, draft.maxEach - 1) })} aria-label="Fewer">Less</FButton>
            <Mono style={{ fontSize: 20, fontWeight: 700, minWidth: 24, textAlign: 'center' }}>{draft.maxEach}</Mono>
            <FButton small variant="ghost" onClick={() => setDraft({ maxEach: Math.min(6, draft.maxEach + 1) })} aria-label="More">More</FButton>
          </div>
          <Label>How to spread them</Label>
          <Segmented<DispatchDraft['mode']>
            options={[{ id: 'round_robin', label: 'Even count' }, { id: 'nearest', label: 'Closest side of town' }]}
            value={draft.mode}
            onChange={m => setDraft({ mode: m })}
            style={{ marginBottom: 14 }}
          />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <FButton onClick={() => setDraft({ assignments: autoAssign(open, draft, blocks, state.appointments.filter(a => dayKey(new Date(a.start)) === tKey && a.closerId && HOLDS_SLOT(a))), sentAt: null })} disabled={draft.closerIds.length === 0 || open.length === 0}>Fill it in for me</FButton>
            <FButton variant="ghost" onClick={() => setDraft({ assignments: {} })} disabled={assignedCount === 0}>Start over</FButton>
          </div>
        </FCard>

        <FCard
          title="Tomorrow's open visits"
          titleRight={<Muted>{assignedCount} of {open.length} placed</Muted>}
          noPad
        >
          {open.length === 0 ? (
            <div style={{ padding: 14 }}><Empty>{sentToday ? 'Every visit tomorrow has a closer. Closers can see their day in My day.' : 'No open visits tomorrow.'}</Empty></div>
          ) : (
            <>
              {open.map(a => (
                <div key={a.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '9px 12px', borderBottom: `1px solid ${FIELD.line}`, flexWrap: narrow ? 'wrap' : 'nowrap' }}>
                  <Mono style={{ fontSize: 13, fontWeight: 700, width: 68, flexShrink: 0 }}>{timeOf(a.start)}</Mono>
                  <div style={{ flex: 1, minWidth: 140 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{a.homeowner}</div>
                    <Muted>{a.city} · {a.zone} side</Muted>
                  </div>
                  <Select
                    ariaLabel="Closer for this visit"
                    value={draft.assignments[a.id] ?? ''}
                    onChange={v => {
                      const next = { ...draft.assignments };
                      if (v) next[a.id] = v; else delete next[a.id];
                      setDraft({ assignments: next, sentAt: null });
                    }}
                    options={[{ id: '', label: 'Not placed' }, ...closers().filter(c => draft.closerIds.includes(c.id)).map(c => ({ id: c.id, label: closerBlocked(blocks, new Date(a.start), c.id) ? `${c.name} (out then)` : c.name }))]}
                    style={{ fontSize: 13, padding: '5px 8px', width: narrow ? '100%' : 170 }}
                  />
                </div>
              ))}
              <div style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Muted>Closers get their day when you send. Anything not placed stays open.</Muted>
                <FButton onClick={send} disabled={assignedCount === 0}>Send to closers</FButton>
              </div>
            </>
          )}
        </FCard>
      </div>
    </div>
  );
}
