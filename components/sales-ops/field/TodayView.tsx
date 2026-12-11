'use client';

// Field Desk / Today
// Today strip (sets, visits, sitting now, signed) that opens its list,
// a leaderboard for setters, closers and callers, and a needs-attention queue.

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBButton, BBCard, BBChip, BBTable } from '../reporting/primitives';
import { useField } from './FieldStore';
import { Divider, Empty, FilterChip, ListRow, Muted, Mono, SectionHeader, Segmented, Select, inputStyle } from './ui';
import { addDays, CLOSERS, DIALERS, DOOR_SETTERS, dayKey, nameOf, userById } from '../../../lib/sales-ops/field/mock-data';
import { APPT_STATE, DEAL_STATUS, money, timeOf } from '../../../lib/sales-ops/field/labels';
import type { Appointment, DailyStat, FieldUser } from '../../../lib/sales-ops/field/types';
import { useIsNarrow } from '../useBreakpoint';

type StripKey = 'sets' | 'visits' | 'sitting' | 'signed';
type Board = 'setters' | 'closers' | 'dialers';
type Range = 'today' | 'yesterday' | 'week' | 'last_week' | 'month' | 'custom';

const METRICS: Record<Board, Array<{ id: string; label: string }>> = {
  setters: [
    { id: 'sets', label: 'Sets' }, { id: 'sits', label: 'Sits' }, { id: 'signed', label: 'Signed' },
    { id: 'doors', label: 'Doors' }, { id: 'convos', label: 'Talked to' }, { id: 'set_rate', label: 'Set rate' },
  ],
  dialers: [
    { id: 'sets', label: 'Sets' }, { id: 'sits', label: 'Sits' }, { id: 'signed', label: 'Signed' },
    { id: 'dials', label: 'Dials' }, { id: 'convos', label: 'Talked to' }, { id: 'per100', label: 'Sets per 100 dials' },
  ],
  closers: [
    { id: 'signed', label: 'Signed' }, { id: 'sits', label: 'Sits' }, { id: 'close_rate', label: 'Close rate' },
    { id: 'kw', label: 'kW sold' }, { id: 'revenue', label: 'Contract value' },
  ],
};

function rangeBounds(range: Range, today: Date, custom: { from: string; to: string }): [string, string] {
  const t = dayKey(today);
  if (range === 'today') return [t, t];
  if (range === 'yesterday') { const y = dayKey(addDays(today, -1)); return [y, y]; }
  const dow = (today.getDay() + 6) % 7; // Monday start
  const monday = addDays(today, -dow);
  if (range === 'week') return [dayKey(monday), t];
  if (range === 'last_week') return [dayKey(addDays(monday, -7)), dayKey(addDays(monday, -1))];
  if (range === 'month') return [dayKey(new Date(today.getFullYear(), today.getMonth(), 1)), t];
  return [custom.from || t, custom.to || t];
}

type Totals = Omit<DailyStat, 'day' | 'repId'>;
const ZERO: Totals = { doors: 0, dials: 0, convos: 0, sets: 0, sits: 0, signed: 0, kw: 0, revenue: 0 };

function metricValue(m: string, t: Totals): number {
  switch (m) {
    case 'set_rate': return t.convos ? t.sets / t.convos : 0;
    case 'per100': return t.dials ? (t.sets / t.dials) * 100 : 0;
    case 'close_rate': return t.sits ? t.signed / t.sits : 0;
    default: return (t as unknown as Record<string, number>)[m] ?? 0;
  }
}

function fmtMetric(m: string, v: number): string {
  if (m === 'set_rate' || m === 'close_rate') return `${Math.round(v * 100)}%`;
  if (m === 'per100') return v.toFixed(1);
  if (m === 'revenue') return money(v);
  if (m === 'kw') return v.toFixed(1);
  return String(Math.round(v));
}

function niceDay(key: string): string {
  return new Date(`${key}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function MoreRow({ n, open, onToggle }: { n: number; open: boolean; onToggle: () => void }) {
  if (n <= 4) return null;
  return (
    <button
      type="button"
      onClick={onToggle}
      style={{ width: '100%', padding: '9px 12px', border: 'none', background: BIGBOARD.surfaceSub, color: BIGBOARD.accent, fontFamily: BIGBOARD.fontSans, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
    >
      {open ? 'Show fewer' : `Show all ${n}`}
    </button>
  );
}

export default function TodayView() {
  const { state, update, stats, today, now } = useField();
  const narrow = useIsNarrow();
  const [open, setOpen] = useState<StripKey | null>(null);
  const [board, setBoard] = useState<Board>('setters');
  const [range, setRange] = useState<Range>('today');
  const [metric, setMetric] = useState('sets');
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const cap = (key: string, n: number) => (showAll[key] ? n : 4);
  const [custom, setCustom] = useState({ from: dayKey(addDays(today, -13)), to: dayKey(today) });

  const tKey = dayKey(today);
  const appts = state.appointments;

  const strip = useMemo(() => {
    const sets = appts.filter(a => dayKey(new Date(a.createdAt)) === tKey);
    const visits = appts.filter(a => dayKey(new Date(a.start)) === tKey && a.state !== 'canceled' && a.state !== 'moved');
    const sitting = appts.filter(a => a.state === 'sitting');
    const signed = visits.filter(a => a.state === 'signed');
    return { sets, visits, sitting, signed };
  }, [appts, tKey]);

  const doorSets = strip.sets.filter(a => a.source === 'door').length;
  const phoneSets = strip.sets.length - doorSets;
  const noCloser = strip.visits.filter(a => !a.closerId).length;
  const satSoFar = strip.visits.filter(a => ['signed', 'no_sale', 'sitting', 'report_due'].includes(a.state)).length;

  // Leaderboard
  const people: FieldUser[] = board === 'setters' ? DOOR_SETTERS : board === 'closers' ? CLOSERS : DIALERS;
  const [from, to] = rangeBounds(range, today, custom);
  const rows = useMemo(() => {
    const totals = new Map<string, Totals>();
    for (const p of people) totals.set(p.id, { ...ZERO });
    for (const s of stats) {
      if (s.day < from || s.day > to) continue;
      const t = totals.get(s.repId);
      if (!t) continue;
      t.doors += s.doors; t.dials += s.dials; t.convos += s.convos; t.sets += s.sets;
      t.sits += s.sits; t.signed += s.signed; t.kw += s.kw; t.revenue += s.revenue;
    }
    // Live activity logged in this browser today counts too.
    if (tKey >= from && tKey <= to) {
      for (const k of state.knocks) {
        if (!k.id.startsWith('kn-')) continue;
        const t = totals.get(k.repId);
        if (t) { t.doors += 1; if (state.doorStatuses.find(d => d.id === k.statusId)?.countsAsContact) t.convos += 1; }
      }
      for (const c of state.calls) {
        if (!c.id.startsWith('call-')) continue;
        const t = totals.get(c.dialerId);
        if (t) { t.dials += 1; if (!['no_answer', 'voicemail', 'bad_number'].includes(c.outcome)) t.convos += 1; }
      }
      for (const a of appts) {
        if (!a.id.startsWith('apn-')) continue;
        const t = totals.get(a.setterId);
        if (t) t.sets += 1;
      }
    }
    return people
      .map(p => ({ p, t: totals.get(p.id)!, v: metricValue(metric, totals.get(p.id)!) }))
      .sort((a, b) => b.v - a.v);
  }, [people, stats, from, to, metric, state.knocks, state.calls, state.doorStatuses, appts, tKey]);

  function switchBoard(b: Board) {
    setBoard(b);
    setMetric(METRICS[b][0].id);
  }

  // Needs attention
  const unstaffed = appts
    .filter(a => !a.closerId && a.state === 'open' && new Date(a.start).getTime() > now - 3600_000 && new Date(a.start).getTime() < now + 24 * 3600_000)
    .sort((a, b) => a.start.localeCompare(b.start));
  const stalled = state.deals.filter(d => (d.status === 'return_visit' || d.status === 'reschedule') && !d.nextVisit);
  const failed = state.deals.filter(d => d.sync !== 'ok');

  function assign(apptId: string, closerId: string) {
    update(s => ({ ...s, appointments: s.appointments.map(a => a.id === apptId ? { ...a, closerId, state: 'booked' } : a) }));
  }
  function bookReturn(dealId: string) {
    update(s => ({ ...s, deals: s.deals.map(d => d.id === dealId ? { ...d, nextVisit: addDays(today, 2).toISOString() } : d) }));
  }
  function retry(dealId: string) {
    update(s => ({ ...s, deals: s.deals.map(d => d.id === dealId ? { ...d, sync: 'sending' } : d) }));
    setTimeout(() => {
      update(s => ({ ...s, deals: s.deals.map(d => d.id === dealId ? { ...d, sync: 'ok' } : d) }));
    }, 1200);
  }

  const stripTiles: Array<{ key: StripKey; label: string; list: Appointment[] }> = [
    { key: 'sets', label: 'Sets', list: strip.sets },
    { key: 'visits', label: 'Visits', list: strip.visits },
    { key: 'sitting', label: 'Sitting now', list: strip.sitting },
    { key: 'signed', label: 'Signed', list: strip.signed },
  ];

  const attentionCount = unstaffed.length + stalled.length + failed.length;

  return (
    <div>
      <SectionHeader
        label="Today"
        sub={today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
      />

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: 10 }}>
        {stripTiles.map(t => {
          const on = open === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setOpen(on ? null : t.key)}
              style={{
                textAlign: 'left',
                background: on ? BIGBOARD.chipBg.acc : BIGBOARD.surface,
                border: `1px solid ${on ? BIGBOARD.accentAlt : BIGBOARD.lineHi}`,
                borderRadius: BIGBOARD.radiusCard,
                padding: '12px 16px',
                cursor: 'pointer',
                fontFamily: BIGBOARD.fontSans,
                boxShadow: BIGBOARD.shadowCard,
              }}
            >
              <div style={{ fontSize: 11, color: BIGBOARD.inkBody, letterSpacing: '0.03em', textTransform: 'uppercase', fontWeight: 600 }}>{t.label}</div>
              <div style={{ fontFamily: BIGBOARD.fontMono, fontSize: 28, fontWeight: 700, color: BIGBOARD.ink, lineHeight: 1.15 }}>{t.list.length}</div>
              <div style={{ fontSize: 12, color: on ? BIGBOARD.accent : BIGBOARD.inkSubtle }}>{on ? 'Hide list' : 'Show list'}</div>
            </button>
          );
        })}
      </div>

      <div style={{ marginTop: 10, fontSize: 13, color: BIGBOARD.inkBody, lineHeight: 1.6 }}>
        <Mono>{doorSets}</Mono> door sets and <Mono>{phoneSets}</Mono> phone sets today.{' '}
        <span style={{ color: noCloser ? BIGBOARD.bad : BIGBOARD.inkBody }}><Mono>{noCloser}</Mono> visits have no closer.</span>{' '}
        <Mono>{satSoFar}</Mono> sat so far.
      </div>

      {open && (
        <BBCard
          title={stripTiles.find(t => t.key === open)!.label}
          titleRight={<Muted>{stripTiles.find(t => t.key === open)!.list.length} total</Muted>}
          style={{ marginTop: 12 }}
          noPad
        >
          {stripTiles.find(t => t.key === open)!.list.length === 0 ? (
            <div style={{ padding: 14 }}><Empty>Nothing here yet today.</Empty></div>
          ) : (
            stripTiles.find(t => t.key === open)!.list
              .slice()
              .sort((a, b) => a.start.localeCompare(b.start))
              .map(a => (
                <ListRow key={a.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{a.homeowner}</div>
                      <Muted>{a.address}, {a.city}</Muted>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <Mono style={{ fontSize: 13 }}>{timeOf(a.start)}</Mono>
                      <BBChip variant={APPT_STATE[a.state].chip}>{APPT_STATE[a.state].label}</BBChip>
                      <Muted>{a.source === 'door' ? 'Door' : 'Phone'} set by {nameOf(a.setterId)}</Muted>
                    </div>
                  </div>
                </ListRow>
              ))
          )}
        </BBCard>
      )}

      <Divider />

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 3fr) minmax(0, 2fr)', gap: 20, alignItems: 'start' }}>
        <div>
          <SectionHeader label="Leaderboard" sub={from === to ? niceDay(from) : `${niceDay(from)} to ${niceDay(to)}`} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <Segmented<Board>
              options={[{ id: 'setters', label: 'Door setters' }, { id: 'closers', label: 'Closers' }, { id: 'dialers', label: 'Callers' }]}
              value={board}
              onChange={switchBoard}
            />
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
            {([['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['last_week', 'Last week'], ['month', 'This month'], ['custom', 'Custom']] as Array<[Range, string]>).map(([id, label]) => (
              <FilterChip key={id} active={range === id} onClick={() => setRange(id)}>{label}</FilterChip>
            ))}
          </div>
          {range === 'custom' && (
            <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <input aria-label="From" type="date" value={custom.from} onChange={e => setCustom(c => ({ ...c, from: e.target.value }))} style={{ ...inputStyle, width: 160, fontSize: 14 }} />
              <input aria-label="To" type="date" value={custom.to} onChange={e => setCustom(c => ({ ...c, to: e.target.value }))} style={{ ...inputStyle, width: 160, fontSize: 14 }} />
            </div>
          )}
          <BBCard
            title={<span>Ranked by {METRICS[board].find(m => m.id === metric)?.label.toLowerCase()}</span>}
            titleRight={
              <Select ariaLabel="Metric" value={metric} onChange={setMetric} options={METRICS[board]} style={{ fontSize: 13, padding: '4px 8px' }} />
            }
            bodyStyle={{ padding: 0, overflowX: 'auto' }}
            noPad
          >
            <BBTable
              compact={narrow}
              headers={[
                { label: '#', align: 'left' },
                { label: 'Name', align: 'left' },
                ...(narrow ? [] : [{ label: 'Team', align: 'left' as const }]),
                { label: METRICS[board].find(m => m.id === metric)?.label ?? '', mono: true },
              ]}
              rows={rows.map((r, i) => ({
                cells: [
                  <Mono key="r" style={{ color: i < 3 ? BIGBOARD.accent : BIGBOARD.inkMuted, fontWeight: 700 }}>{i + 1}</Mono>,
                  <span key="n" style={{ fontWeight: i === 0 ? 700 : 400 }}>{r.p.name}{r.p.status !== 'active' && <Muted style={{ marginLeft: 6 }}>{r.p.status}</Muted>}</span>,
                  ...(narrow ? [] : [<Muted key="t">{r.p.team}</Muted>]),
                  <Mono key="v" style={{ fontWeight: 700 }}>{fmtMetric(metric, r.v)}</Mono>,
                ],
              }))}
            />
          </BBCard>
        </div>

        <div>
          <SectionHeader label="Needs attention" sub={attentionCount ? `${attentionCount} items` : 'All clear'} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <BBCard title="Visits with no closer" titleRight={<Muted>next 24 hours</Muted>} noPad accentTop={unstaffed.length ? BIGBOARD.bad : undefined}>
              {unstaffed.length === 0 ? <div style={{ padding: 12 }}><Empty>Every visit in the next day has a closer.</Empty></div> : unstaffed.slice(0, cap('u', unstaffed.length)).map(a => (
                <ListRow key={a.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{a.homeowner}</div>
                      <Muted>{new Date(a.start).toLocaleDateString('en-US', { weekday: 'short' })} {timeOf(a.start)} · {a.city}</Muted>
                    </div>
                    <Select
                      ariaLabel="Assign closer"
                      value=""
                      onChange={v => v && assign(a.id, v)}
                      options={[{ id: '', label: 'Assign' }, ...CLOSERS.map(c => ({ id: c.id, label: c.name }))]}
                      style={{ fontSize: 13, padding: '4px 8px' }}
                    />
                  </div>
                </ListRow>
              ))}
              <MoreRow n={unstaffed.length} open={!!showAll.u} onToggle={() => setShowAll(v => ({ ...v, u: !v.u }))} />
            </BBCard>

            <BBCard title="Deals with no next step" noPad accentTop={stalled.length ? BIGBOARD.warn : undefined}>
              {stalled.length === 0 ? <div style={{ padding: 12 }}><Empty>Every open deal has a visit booked.</Empty></div> : stalled.slice(0, cap('s', stalled.length)).map(d => (
                <ListRow key={d.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{d.homeowner}</div>
                      <Muted>{DEAL_STATUS[d.status].label} · closer {userById(d.closerId)?.name}</Muted>
                    </div>
                    <BBButton small variant="ghost" onClick={() => bookReturn(d.id)}>Book return</BBButton>
                  </div>
                </ListRow>
              ))}
              <MoreRow n={stalled.length} open={!!showAll.s} onToggle={() => setShowAll(v => ({ ...v, s: !v.s }))} />
            </BBCard>

            <BBCard title="Enerflo sync failed" noPad accentTop={failed.length ? BIGBOARD.bad : undefined}>
              {failed.length === 0 ? <div style={{ padding: 12 }}><Empty>Every deal is in Enerflo.</Empty></div> : failed.slice(0, cap('f', failed.length)).map(d => (
                <ListRow key={d.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{d.homeowner}</div>
                      <Muted><Mono>{d.enerfloId}</Mono> · {money(d.contractValue)}</Muted>
                    </div>
                    <BBButton small onClick={() => retry(d.id)} disabled={d.sync === 'sending'}>
                      {d.sync === 'sending' ? 'Sending' : 'Retry'}
                    </BBButton>
                  </div>
                </ListRow>
              ))}
              <MoreRow n={failed.length} open={!!showAll.f} onToggle={() => setShowAll(v => ({ ...v, f: !v.f }))} />
            </BBCard>
            <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>
              Assigning here works the same as the <Link href="/sales-ops/field/calendar" style={{ color: BIGBOARD.accent }}>calendar</Link>.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
