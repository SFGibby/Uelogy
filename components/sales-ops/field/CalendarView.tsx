'use client';

// Field Desk / Calendar and dispatch
// Day view by closer, open visits, and a draft of tomorrow that a dispatcher
// builds, auto-fills, adjusts and then sends to closers.

import { useState } from 'react';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBButton, BBCard, BBChip } from '../reporting/primitives';
import { useField } from './FieldStore';
import { Divider, Drawer, Empty, FilterChip, KV, Label, Muted, Mono, SectionHeader, Segmented, Select } from './ui';
import { CLOSERS, addDays, campaignById, dayKey, nameOf, userById } from '../../../lib/sales-ops/field/mock-data';
import { APPT_STATE, dayLabel, timeOf } from '../../../lib/sales-ops/field/labels';
import type { Appointment, ApptState, DispatchDraft } from '../../../lib/sales-ops/field/types';
import { useIsNarrow } from '../useBreakpoint';

const LEGEND: ApptState[] = ['open', 'booked', 'confirmed', 'sitting', 'signed', 'no_sale'];

export default function CalendarView() {
  const { state, update, today } = useField();
  const narrow = useIsNarrow();
  const [off, setOff] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);

  const day = addDays(today, off);
  const dKey = dayKey(day);
  const dayAppts = state.appointments
    .filter(a => dayKey(new Date(a.start)) === dKey)
    .sort((a, b) => a.start.localeCompare(b.start));

  const columns: Array<{ id: string | null; title: string; sub: string; list: Appointment[] }> = [
    { id: null, title: 'Needs a closer', sub: 'Not assigned', list: dayAppts.filter(a => !a.closerId && a.state !== 'canceled') },
    ...CLOSERS.map(c => ({ id: c.id, title: c.name, sub: `${c.zone[0].toUpperCase()}${c.zone.slice(1)} side`, list: dayAppts.filter(a => a.closerId === c.id) })),
  ];

  const openAppt = openId ? state.appointments.find(a => a.id === openId) ?? null : null;

  return (
    <div>
      <SectionHeader
        label="Calendar"
        sub={`${dayLabel(day.toISOString())} · ${dayAppts.filter(a => a.state !== 'canceled').length} visits`}
        right={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[-1, 0, 1, 2].map(o => (
              <FilterChip key={o} active={off === o} onClick={() => setOff(o)}>
                {o === -1 ? 'Yesterday' : o === 0 ? 'Today' : o === 1 ? 'Tomorrow' : addDays(today, o).toLocaleDateString('en-US', { weekday: 'short' })}
              </FilterChip>
            ))}
          </div>
        }
      />

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        {LEGEND.map(s => <BBChip key={s} variant={APPT_STATE[s].chip}>{APPT_STATE[s].label}</BBChip>)}
      </div>

      {narrow ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {columns.filter(c => c.id === null || c.list.length > 0).map(col => (
            <BBCard key={col.id ?? 'open'} title={col.title} titleRight={<Mono style={{ fontSize: 13 }}>{col.list.length}</Mono>} accentTop={col.id === null && col.list.length ? BIGBOARD.bad : undefined}>
              <ColumnList list={col.list} onOpen={setOpenId} />
            </BBCard>
          ))}
          {columns.filter(c => c.id !== null && c.list.length === 0).length > 0 && (
            <Muted>No visits for {columns.filter(c => c.id !== null && c.list.length === 0).map(c => c.title.split(' ')[0]).join(', ')}.</Muted>
          )}
        </div>
      ) : (
        <div style={{ overflowX: 'auto', paddingBottom: 6 }}>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns.length}, minmax(190px, 1fr))`, gap: 10, minWidth: columns.length * 200 }}>
            {columns.map(col => (
              <div key={col.id ?? 'open'} style={{ background: col.id === null ? BIGBOARD.chipBg.bad + '66' : BIGBOARD.surfaceSub, borderRadius: BIGBOARD.radiusCard, padding: 8, minHeight: 200 }}>
                <div style={{ padding: '2px 4px 8px' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                    <span>{col.title}</span><Mono>{col.list.length}</Mono>
                  </div>
                  <Muted>{col.sub}</Muted>
                </div>
                <ColumnList list={col.list} onOpen={setOpenId} />
              </div>
            ))}
          </div>
        </div>
      )}

      <Divider />
      <DispatchPanel />

      {openAppt && <ApptDrawer appt={openAppt} onClose={() => setOpenId(null)} update={update} />}
    </div>
  );
}

function ColumnList({ list, onOpen }: { list: Appointment[]; onOpen: (id: string) => void }) {
  if (list.length === 0) return <Empty>Free</Empty>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {list.map(a => (
        <button
          key={a.id}
          type="button"
          onClick={() => onOpen(a.id)}
          style={{
            textAlign: 'left', background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.lineHi}`,
            borderLeft: `4px solid ${BIGBOARD.chipText[APPT_STATE[a.state].chip]}`,
            borderRadius: BIGBOARD.radius, padding: '8px 10px', cursor: 'pointer', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink,
            opacity: a.state === 'canceled' || a.state === 'moved' ? 0.55 : 1,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
            <Mono style={{ fontSize: 13, fontWeight: 700 }}>{timeOf(a.start)}</Mono>
            <span style={{ fontSize: 11, color: BIGBOARD.inkSubtle }}>{a.source === 'door' ? 'Door set' : 'Phone set'}</span>
          </div>
          <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>{a.homeowner}</div>
          <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle, marginBottom: 5 }}>{a.city}</div>
          <BBChip variant={APPT_STATE[a.state].chip}>{APPT_STATE[a.state].label}</BBChip>
        </button>
      ))}
    </div>
  );
}

function ApptDrawer({ appt, onClose, update }: { appt: Appointment; onClose: () => void; update: ReturnType<typeof useField>['update'] }) {
  function patch(p: Partial<Appointment>) {
    update(s => ({ ...s, appointments: s.appointments.map(a => a.id === appt.id ? { ...a, ...p } : a) }));
  }
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${appt.address}, ${appt.city}, AZ`)}`;
  const canceled = appt.state === 'canceled';

  return (
    <Drawer
      title={appt.homeowner}
      sub={`${dayLabel(appt.start)} at ${timeOf(appt.start)}`}
      onClose={onClose}
      footer={
        <>
          <a href={maps} target="_blank" rel="noreferrer" style={{ fontSize: 14, color: BIGBOARD.accent, alignSelf: 'center', marginRight: 'auto' }}>Open in maps</a>
          {canceled
            ? <BBButton variant="ghost" onClick={() => patch({ state: appt.closerId ? 'booked' : 'open' })}>Bring it back</BBButton>
            : <BBButton variant="destructive" onClick={() => patch({ state: 'canceled' })}>Cancel visit</BBButton>}
        </>
      }
    >
      <div style={{ marginBottom: 14 }}><BBChip variant={APPT_STATE[appt.state].chip}>{APPT_STATE[appt.state].label}</BBChip></div>
      <KV rows={[
        ['Address', `${appt.address}, ${appt.city}`],
        ['Phone', <Mono key="p">{appt.phone || 'Not captured'}</Mono>],
        ['Set by', `${nameOf(appt.setterId)}, ${appt.source === 'door' ? 'at the door' : 'by phone'}`],
        ['Campaign', campaignById(appt.campaignId)?.name ?? ''],
        ['Utility', appt.monthlyBill ? `${appt.utility}, $${appt.monthlyBill} a month` : appt.utility],
        ['Battery now', appt.hasBattery ? 'Yes' : 'No'],
        ['Notes', appt.notes || 'None'],
      ]} />
      <Divider />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <Label>Closer</Label>
          <Select
            ariaLabel="Closer"
            value={appt.closerId ?? ''}
            onChange={v => patch({ closerId: v || null, state: v ? (appt.state === 'open' ? 'booked' : appt.state) : 'open' })}
            options={[{ id: '', label: 'Nobody (unassign)' }, ...CLOSERS.map(c => ({ id: c.id, label: c.name }))]}
            style={{ width: '100%' }}
          />
        </div>
        <div>
          <Label>Where it stands</Label>
          <Select
            ariaLabel="Status"
            value={appt.state}
            onChange={v => patch({ state: v })}
            options={(Object.keys(APPT_STATE) as ApptState[]).map(s => ({ id: s, label: APPT_STATE[s].label }))}
            style={{ width: '100%' }}
          />
        </div>
        <div>
          <Label>Move it</Label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <BBButton variant="ghost" small onClick={() => patch({ start: addDays(new Date(appt.start), 1).toISOString(), state: appt.closerId ? 'booked' : 'open' })}>Same time tomorrow</BBButton>
            <BBButton variant="ghost" small onClick={() => { const d = new Date(appt.start); d.setHours(d.getHours() + 2); patch({ start: d.toISOString() }); }}>Two hours later</BBButton>
          </div>
        </div>
      </div>
    </Drawer>
  );
}

// ---------------------------------------------------------------------------
// Dispatch

function autoAssign(appts: Appointment[], draft: DispatchDraft): Record<string, string> {
  const load = new Map(draft.closerIds.map(id => [id, 0]));
  const busy = new Map<string, Set<number>>(draft.closerIds.map(id => [id, new Set()]));
  const out: Record<string, string> = {};
  let turn = 0;
  for (const a of appts) {
    const hour = new Date(a.start).getHours();
    const free = draft.closerIds.filter(id => (load.get(id) ?? 0) < draft.maxEach && !busy.get(id)!.has(hour) && !busy.get(id)!.has(hour - 1));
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
    busy.get(pick)!.add(hour);
  }
  return out;
}

function DispatchPanel() {
  const { state, update, today } = useField();
  const narrow = useIsNarrow();
  const draft = state.dispatch;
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
    update(s => ({
      ...s,
      appointments: s.appointments.map(a => s.dispatch.assignments[a.id] ? { ...a, closerId: s.dispatch.assignments[a.id], state: 'booked' } : a),
      dispatch: { ...s.dispatch, sentAt: new Date().toISOString(), assignments: {} },
    }));
  }

  const loads = new Map<string, number>();
  for (const c of Object.values(draft.assignments)) loads.set(c, (loads.get(c) ?? 0) + 1);
  const assignedCount = Object.keys(draft.assignments).filter(id => open.some(a => a.id === id)).length;

  return (
    <div>
      <SectionHeader
        label="Dispatch for tomorrow"
        sub={`${dayLabel(tomorrow.toISOString())} · ${open.length} visits still need a closer`}
        right={sentToday ? <BBChip variant="good">Sent {timeOf(draft.sentAt!)}</BBChip> : <BBChip variant="warn">Draft</BBChip>}
      />

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : '320px minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
        <BBCard title="Who is closing">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
            {CLOSERS.map(c => {
              const on = draft.closerIds.includes(c.id);
              return (
                <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, padding: '4px 0' }}>
                  <input type="checkbox" checked={on} onChange={() => toggleCloser(c.id)} />
                  <span style={{ flex: 1 }}>{c.name}</span>
                  <Muted>{c.zone}</Muted>
                  {on && <Mono style={{ fontSize: 12, color: (loads.get(c.id) ?? 0) >= draft.maxEach ? BIGBOARD.warnAlt : BIGBOARD.inkSubtle }}>{loads.get(c.id) ?? 0}/{draft.maxEach}</Mono>}
                </label>
              );
            })}
          </div>
          <Label>Most visits per closer</Label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <BBButton small variant="ghost" onClick={() => setDraft({ maxEach: Math.max(1, draft.maxEach - 1) })} aria-label="Fewer">Less</BBButton>
            <Mono style={{ fontSize: 20, fontWeight: 700, minWidth: 24, textAlign: 'center' }}>{draft.maxEach}</Mono>
            <BBButton small variant="ghost" onClick={() => setDraft({ maxEach: Math.min(6, draft.maxEach + 1) })} aria-label="More">More</BBButton>
          </div>
          <Label>How to spread them</Label>
          <Segmented<DispatchDraft['mode']>
            options={[{ id: 'round_robin', label: 'Even count' }, { id: 'nearest', label: 'Closest side of town' }]}
            value={draft.mode}
            onChange={m => setDraft({ mode: m })}
            style={{ marginBottom: 14 }}
          />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <BBButton onClick={() => setDraft({ assignments: autoAssign(open, draft), sentAt: null })} disabled={draft.closerIds.length === 0 || open.length === 0}>Fill it in for me</BBButton>
            <BBButton variant="ghost" onClick={() => setDraft({ assignments: {} })} disabled={assignedCount === 0}>Start over</BBButton>
          </div>
        </BBCard>

        <BBCard
          title="Tomorrow's open visits"
          titleRight={<Muted>{assignedCount} of {open.length} placed</Muted>}
          noPad
        >
          {open.length === 0 ? (
            <div style={{ padding: 14 }}><Empty>{sentToday ? 'Every visit tomorrow has a closer. Closers can see their day in My day.' : 'No open visits tomorrow.'}</Empty></div>
          ) : (
            <>
              {open.map(a => (
                <div key={a.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '9px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, flexWrap: narrow ? 'wrap' : 'nowrap' }}>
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
                    options={[{ id: '', label: 'Not placed' }, ...CLOSERS.filter(c => draft.closerIds.includes(c.id)).map(c => ({ id: c.id, label: c.name }))]}
                    style={{ fontSize: 13, padding: '5px 8px', width: narrow ? '100%' : 170 }}
                  />
                </div>
              ))}
              <div style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Muted>Closers get their day when you send. Anything not placed stays open.</Muted>
                <BBButton onClick={send} disabled={assignedCount === 0}>Send to closers</BBButton>
              </div>
            </>
          )}
        </BBCard>
      </div>
    </div>
  );
}
