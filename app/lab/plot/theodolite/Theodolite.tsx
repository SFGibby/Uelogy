'use client';

import { useEffect, useMemo, useState } from 'react';
import BaseMap from '../_shared/BaseMap';
import MapsChooser from '../_shared/MapsChooser';
import {
  ACTIVE_STREET,
  CALL_RESULTS,
  CAMPAIGNS,
  CLOSERS,
  DEALS,
  FUNNEL,
  HOUR_LABELS,
  ME,
  P,
  REPS,
  RESULTS,
  RESULT_COLOR,
  SCRIPT,
  SECTIONS,
  STAGES,
  costPerSale,
  fmtHour,
  geoForId,
  money,
  repDoors,
  type Door,
  type Section,
} from '../_shared/data';
import { fmtSecs, useHold, useIsDesktop, useMock, type Mock } from '../_shared/useMock';
import s from './theo.module.css';

const HELP: Record<Section, string> = {
  today: 'Every underlined value opens its list. The rule fills as you knock; the dashed line is your goal.',
  canvass: 'Tap a door to log it. Set, Sold and Do not knock need a short hold. Tap a result in the bottom strip to hide it on the map.',
  dialer: 'Tap the number to call, tap it again to hang up. Tap the script to move on. On a keyboard: J and K move, Enter dials, 1 to 7 log.',
  day: 'Each cell is an hour of your day. Fill is doors, a dot is a set.',
  calendar: 'Tap an open visit, then tap a closer to give it to them.',
  deals: 'Stages run left to right. Days is time in the current stage.',
  campaigns: 'Each square is one door knocked. Step through the stages to see how many make it.',
  team: 'Each cell is an hour. Fill is doors knocked, a dot is a set. The outlined cell is the current hour.',
};

// ---------------------------------------------------------------------------
// Pictograms: 1.5px line drawings, one per section.

function Glyph({ id }: { id: Section | 'more' }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 } as const;
  return (
    <svg viewBox="0 0 20 20" width={20} height={20} aria-hidden>
      {id === 'today' && (<><circle cx={10} cy={10} r={6} {...p} /><path d="M10 6v4l3 2" {...p} /></>)}
      {id === 'canvass' && (<><path d="M3 10h14" {...p} /><rect x={4} y={4} width={4} height={4} {...p} /><rect x={12} y={4} width={4} height={4} {...p} /><rect x={4} y={12} width={4} height={4} {...p} /><rect x={12} y={12} width={4} height={4} fill="currentColor" /></>)}
      {id === 'dialer' && (<><path d="M4 4h4l1 4-2 1a8 8 0 0 0 4 4l1-2 4 1v4h-2A12 12 0 0 1 4 6z" {...p} /></>)}
      {id === 'day' && (<><path d="M3 16h14M5 16V9M9 16V5M13 16v-5M17 16V8" {...p} /></>)}
      {id === 'calendar' && (<><path d="M3 5h14v12H3zM3 9h14M7 3v4M13 3v4" {...p} /></>)}
      {id === 'deals' && (<><path d="M3 10h3M8 10h3M13 10h4M6 7v6M11 7v6" {...p} /></>)}
      {id === 'campaigns' && (<><path d="M3 17V3M3 5h12l-3 4 3 4H3" {...p} /></>)}
      {id === 'team' && (<><circle cx={7} cy={7} r={2.5} {...p} /><circle cx={14} cy={8} r={2} {...p} /><path d="M2 16c1-3 3-4 5-4s4 1 5 4M12 15c.5-2 1.5-3 3-3s2.5 1 3 3" {...p} /></>)}
      {id === 'more' && (<><path d="M4 6h12M4 10h12M4 14h12" {...p} /></>)}
    </svg>
  );
}

function Help({ m }: { m: Mock }) {
  return (
    <span className={s.helpWrap}>
      <button className={s.help} aria-expanded={m.help} aria-label="What am I looking at" onClick={() => m.setHelp(!m.help)}>?</button>
      {m.help && <span className={s.helpPop} role="note">{HELP[m.section]}</span>}
    </span>
  );
}

// Live readout strip: the only header each screen has.
function Strip({ m, items }: { m: Mock; items: { k: string; v: string | number; on?: () => void }[] }) {
  const [clock, setClock] = useState('4:12');
  useEffect(() => {
    const t = () => { const d = new Date(); setClock(`${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`); };
    t();
    const i = window.setInterval(t, 15000);
    return () => window.clearInterval(i);
  }, []);
  return (
    <div className={s.strip}>
      {items.map((it) => (
        <button key={it.k} className={s.read} onClick={it.on} tabIndex={it.on ? 0 : -1}>
          <span className={s.k}>{it.k}</span>
          <span className={s.v}>{it.v}</span>
        </button>
      ))}
      <span className={s.clock}>{clock}</span>
      <Help m={m} />
    </div>
  );
}

function Brackets({ x, y, r = 16, color = P.sun }: { x: number; y: number; r?: number; color?: string }) {
  const l = 7;
  const d = [
    `M ${x - r} ${y - r + l} V ${y - r} H ${x - r + l}`,
    `M ${x + r - l} ${y - r} H ${x + r} V ${y - r + l}`,
    `M ${x + r} ${y + r - l} V ${y + r} H ${x + r - l}`,
    `M ${x - r + l} ${y + r} H ${x - r} V ${y + r - l}`,
  ].join(' ');
  return <path d={d} fill="none" stroke={color} strokeWidth={2.5} className={s.brackets} />;
}

// ---------------------------------------------------------------------------
// Canvass

function DoorMark({ d, sel, hidden, onTap, fresh }: { d: Door; sel: boolean; hidden: boolean; onTap: () => void; fresh: boolean }) {
  const size = 14;
  const active = d.street === ACTIVE_STREET || d.today;
  return (
    <g className={s.door} data-door={d.id} onClick={onTap} role="button" aria-label={`${d.num} ${d.street}`} opacity={hidden ? 0.08 : active ? 1 : 0.4}>
      <rect x={d.x - 17} y={d.y - 17} width={34} height={34} fill="transparent" />
      {d.result ? (
        <rect x={d.x - size / 2} y={d.y - size / 2} width={size} height={size} fill={RESULT_COLOR[d.result]} className={fresh ? s.fresh : undefined} />
      ) : (
        <rect x={d.x - size / 2 + 0.75} y={d.y - size / 2 + 0.75} width={size - 1.5} height={size - 1.5} fill={P.ink} stroke={P.subtle} strokeWidth={1.5} />
      )}
      {d.result === 'dnk' && <path d={`M ${d.x - 7} ${d.y + 7} L ${d.x + 7} ${d.y - 7}`} stroke={P.ink} strokeWidth={2} />}
      {sel && <Brackets x={d.x} y={d.y} />}
    </g>
  );
}

function Scrubber({ m, lo, hi }: { m: Mock; lo: number; hi: number }) {
  // One tick per door on the active street, in walking order. The window shows what's on screen.
  const n = m.street.length;
  const inView = m.street.map((d) => d.x >= lo && d.x <= hi);
  const first = inView.indexOf(true);
  const last = inView.lastIndexOf(true);
  return (
    <div className={s.scrub} aria-label="Doors on this street">
      <div className={s.scrubWin} hidden={first === 0 && last === n - 1} style={{ left: `${(first / n) * 100}%`, width: `${((last - first + 1) / n) * 100}%` }} />
      {m.street.map((d) => (
        <button
          key={d.id}
          className={s.tick}
          data-on={d.result ? '1' : '0'}
          data-sel={m.selectedId === d.id ? '1' : '0'}
          style={d.result ? { background: RESULT_COLOR[d.result] } : undefined}
          onClick={() => m.setSelectedId(d.id)}
          aria-label={`${d.num}`}
        />
      ))}
    </div>
  );
}

function Legend({ m }: { m: Mock }) {
  return (
    <div className={s.legend}>
      {RESULTS.map((r) => (
        <button key={r.id} className={s.seg} data-off={m.hidden.has(r.id) ? '1' : '0'} onClick={() => m.toggleLayer(r.id)} aria-pressed={!m.hidden.has(r.id)} title={r.label}>
          <span className={s.segN}>{m.counts[r.id]}</span>
          <span className={s.segBar} style={{ background: r.color }} />
          <span className={s.segK}>{r.code}</span>
        </button>
      ))}
    </div>
  );
}

function ResultRow<T extends string>({ items, onCommit }: { items: { id: T; code: string; label: string; hold: boolean; color?: string }[]; onCommit: (id: T) => void }) {
  const { holding, progress, bind } = useHold((k) => onCommit(k as T));
  return (
    <div className={s.results} style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((r) => (
        <button key={r.id} className={s.res} {...bind(r.id, r.hold)} title={r.hold ? `${r.label} (hold)` : r.label}>
          <span className={s.resSwatch} style={{ background: r.color ?? P.subtle }} />
          <span className={s.resCode}>{r.code}</span>
          {r.hold && (
            <svg className={s.ring} viewBox="0 0 24 24" aria-hidden>
              <circle cx={12} cy={12} r={10} fill="none" stroke={P.lineHi} strokeWidth={2} />
              <circle cx={12} cy={12} r={10} fill="none" stroke={P.sun} strokeWidth={2.5} strokeDasharray={62.8} strokeDashoffset={62.8 * (1 - (holding === r.id ? progress : 0))} transform="rotate(-90 12 12)" />
            </svg>
          )}
        </button>
      ))}
    </div>
  );
}

function KnockSheet({ m, d }: { m: Mock; d: Door }) {
  const addr = `${d.num} ${d.street}`;
  return (
    <section className={s.sheet} aria-label={addr}>
      <span className={s.reg} data-c="tl" /><span className={s.reg} data-c="tr" />
      <div className={s.sheetHead}>
        <button className={s.addr} data-addr onClick={(e) => m.openMaps(e, addr, d.lat, d.lng)}>{addr}</button>
        <button className={s.close} onClick={() => m.setSelectedId(null)} aria-label="Close">
          <svg viewBox="0 0 12 12" width={12} height={12}><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth={1.5} /></svg>
        </button>
      </div>
      <div className={s.facts}>
        <span>{d.owner}</span>
        <span className={s.num}>${d.bill}<small>/mo</small></span>
        <span className={s.num}>{d.attempts}<small>×</small></span>
        {d.result && <span className={s.num} style={{ color: RESULT_COLOR[d.result] }}>{RESULTS.find((r) => r.id === d.result)?.code} {d.lastAt}</span>}
      </div>
      <ResultRow items={RESULTS} onCommit={(r) => m.logDoor(d.id, r)} />
    </section>
  );
}

function Canvass({ m, desk }: { m: Mock; desk: boolean }) {
  const focus = m.selected ?? m.nextDoor;
  const cx = Math.max(210, Math.min(790, focus?.x ?? 500));
  const lo = desk ? 0 : cx - 210;
  const hi = desk ? 1000 : cx + 210;
  return (
    <div className={s.canvass}>
      <Strip
        m={m}
        items={[
          { k: 'Larkspur', v: `${m.streetDone}/${m.street.length}` },
          { k: 'NH', v: m.counts.nh },
          { k: 'SET', v: m.counts.set },
          { k: 'SLD', v: m.counts.sold },
        ]}
      />
      <div className={s.mapWrap}>
        <svg className={s.map} viewBox={desk ? '40 90 920 800' : '0 0 420 700'} preserveAspectRatio="xMidYMid slice">
          <g className={s.pan} style={desk ? undefined : { transform: `translate(${210 - cx}px, -150px)` }}>
            <BaseMap block={P.ink} road={P.surfaceHi} roadMajor={P.surfaceSub} park={P.surfaceSub} water={P.surface} label={P.muted} labelFont="var(--f-plex)" roadWidth={20} />
            <path d="M 96 120 L 944 120 L 944 880 L 96 880 Z" fill="none" stroke={P.lineHi} strokeDasharray="2 6" />
            {m.doors.map((d) => (
              <rect key={`lot-${d.id}`} x={d.x - 19} y={d.street === 'Quail Ct' ? d.y - 21 : d.y < (d.street === 'Ash St' ? 180 : 500) ? d.y - 52 : d.y - 18} width={38} height={d.street === 'Quail Ct' ? 42 : 70} fill="none" stroke={P.line} />
            ))}
            {m.doors.map((d) => (
              <DoorMark
                key={d.id}
                d={d}
                sel={m.selectedId === d.id}
                hidden={!!d.result && m.hidden.has(d.result)}
                fresh={m.justLogged === d.id}
                onTap={() => m.setSelectedId(d.id)}
              />
            ))}
            {!m.selected && m.nextDoor && <Brackets x={m.nextDoor.x} y={m.nextDoor.y} color={P.subtle} />}
          </g>
        </svg>
        <Ruler />
      </div>
      <div className={s.canvassFoot}>
        <Scrubber m={m} lo={lo} hi={hi} />
        <Legend m={m} />
      </div>
      {m.selected ? (
        <KnockSheet m={m} d={m.selected} />
      ) : (
        <div className={s.streetList}>
          <div className={s.slHead}><span>{ACTIVE_STREET}</span><span className={s.num}>{m.streetDone}/{m.street.length}</span></div>
          {m.street.map((d) => (
            <button key={d.id} className={s.slRow} data-next={m.nextDoor?.id === d.id ? '1' : '0'} onClick={() => m.setSelectedId(d.id)}>
              <span className={s.num}>{d.num}</span>
              <span className={s.slOwner}>{d.owner}</span>
              <span className={s.slRes} style={d.result ? { color: RESULT_COLOR[d.result] } : undefined}>{d.result ? RESULTS.find((r) => r.id === d.result)?.code : ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// A scale bar and north tick in the map corner, the one instrument detail on the map itself.
function Ruler() {
  return (
    <div className={s.ruler} aria-hidden>
      <svg viewBox="0 0 120 18" width={120} height={18}>
        <path d="M1 4v10M30 9v5M60 4v10M90 9v5M119 4v10M1 14h118" stroke={P.subtle} fill="none" />
      </svg>
      <span>100 ft</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialer

function AttemptCells({ h }: { h: (string | null)[] }) {
  return (
    <span className={s.cells}>
      {h.map((x, i) => (
        <span key={i} className={s.cell} data-k={x ?? 'none'} title={x ? CALL_RESULTS.find((c) => c.id === x)?.label : undefined} />
      ))}
    </span>
  );
}

function Dialer({ m, desk }: { m: Mock; desk: boolean }) {
  const { lead, call } = m;
  useEffect(() => {
    if (!desk) return;
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (call === 'idle' && (e.key === 'j' || e.key === 'k')) {
        m.setActiveIdx(Math.max(0, Math.min(m.queue.length - 1, m.activeIdx + (e.key === 'j' ? 1 : -1))));
      } else if (e.key === 'Enter') {
        if (call === 'idle') m.dial();
        else if (call === 'live' || call === 'ringing') m.hangUp();
      } else if (call === 'wrap' && /^[1-7]$/.test(e.key)) {
        const r = CALL_RESULTS[+e.key - 1];
        if (!r.hold) m.logCall(r.id);
      } else if (call === 'live' && e.key === ' ') {
        e.preventDefault();
        m.nextStep();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [desk, call, m]);

  const live = call !== 'idle';
  return (
    <div className={s.dialer} data-live={live ? '1' : '0'}>
      <Strip
        m={m}
        items={[
          { k: 'Q', v: m.callStats.queued },
          { k: 'CONN', v: m.callStats.connected },
          { k: 'AVG', v: fmtSecs(m.callStats.avg) },
          { k: 'BK', v: m.callStats.booked },
        ]}
      />
      <div className={s.dialBody}>
        <ol className={s.queue} data-hide={live && !desk ? '1' : '0'}>
          {m.queue.map((l, i) => (
            <li key={l.id}>
              <button className={s.qRow} data-active={i === m.activeIdx ? '1' : '0'} onClick={() => call === 'idle' && m.setActiveIdx(i)}>
                <span className={s.qPos}>{i + 1}</span>
                <span className={s.qName}>{l.name}<span className={s.qSub}>{l.town}</span></span>
                <span className={s.qBill}>${l.bill}</span>
                <AttemptCells h={l.history} />
              </button>
            </li>
          ))}
          {m.done.length > 0 && <li className={s.qDoneHead}>Logged <span>{m.done.length}</span></li>}
          {m.done.map((d) => (
            <li key={d.id} className={s.qDone}>
              <span>{d.name}</span>
              <span className={s.num}>{CALL_RESULTS.find((c) => c.id === d.result)?.code}</span>
            </li>
          ))}
        </ol>
        {lead && (
          <section className={s.readout} data-state={call}>
            <span className={s.reg} data-c="tl" /><span className={s.reg} data-c="tr" />
            <div className={s.roName}>{lead.name}</div>
            <button className={s.roAddr} data-addr onClick={(e) => { const g = geoForId(lead.id); m.openMaps(e, lead.address, g.lat, g.lng); }}>{lead.address}, {lead.town}</button>
            <div className={s.roFacts}>
              <span className={s.num}>${lead.bill}<small>/mo</small></span>
              <span>{lead.utility}</span>
              <AttemptCells h={lead.history} />
            </div>
            <div className={s.timer} aria-live="polite">{call === 'ringing' ? 'ringing' : fmtSecs(m.secs)}</div>
            <div className={s.secTicks} aria-hidden>
              {Array.from({ length: 60 }, (_, i) => (
                <span key={i} data-on={call === 'live' && i < m.secs % 60 ? '1' : '0'} data-five={i % 5 === 0 ? '1' : '0'} />
              ))}
            </div>
            <button
              data-dial
              className={s.number}
              data-state={call}
              onClick={() => (call === 'idle' ? m.dial() : call === 'wrap' ? undefined : m.hangUp())}
              aria-label={call === 'idle' ? `Call ${lead.phone}` : 'Hang up'}
            >
              {lead.phone}
            </button>
            {call === 'live' && (
              <button className={s.script} onClick={m.nextStep}>
                <span className={s.stepN}>{String(m.step + 1).padStart(2, '0')}/{String(SCRIPT.length).padStart(2, '0')}</span>
                <span className={s.stepRule}><span style={{ width: `${((m.step + 1) / SCRIPT.length) * 100}%` }} /></span>
                <span className={s.stepLine}>{SCRIPT[m.step]}</span>
              </button>
            )}
            {call === 'wrap' && (
              <div className={s.wrap}>
                <ResultRow
                  items={CALL_RESULTS.map((c) => ({ ...c, color: c.id === 'bk' ? P.good : c.id === 'dnc' || c.id === 'bad' ? P.behind : c.id === 'cb' ? P.watch : c.id === 'ni' ? P.pinOrange : P.muted }))}
                  onCommit={(id) => m.logCall(id)}
                />
              </div>
            )}
            {desk && (
              <div className={s.keys}>
                {call === 'idle' && <><kbd>Enter</kbd> call {lead.name.split(' ')[0]}<kbd>J</kbd><kbd>K</kbd> move</>}
                {(call === 'live' || call === 'ringing') && <><kbd>Enter</kbd> hang up<kbd>Space</kbd> next line</>}
                {call === 'wrap' && <><kbd>1</kbd>to<kbd>7</kbd> log, hold for BK and DNC</>}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Today, My day

function Gauge({ done, goal, pace }: { done: number; goal: number; pace: number }) {
  const max = 100;
  return (
    <div className={s.gauge} aria-label={`${done} of ${goal} doors`}>
      <div className={s.gaugeTicks}>
        {Array.from({ length: max / 5 + 1 }, (_, i) => (
          <span key={i} style={{ left: `${(i * 5 / max) * 100}%` }} data-major={i % 4 === 0 ? '1' : '0'}>
            {i % 4 === 0 && <em>{i * 5}</em>}
          </span>
        ))}
      </div>
      <div className={s.gaugeFill} style={{ width: `${(done / max) * 100}%` }} />
      <div className={s.gaugeLine} style={{ left: `${(goal / max) * 100}%` }}><em>Goal {goal}</em></div>
      <div className={s.gaugePace} style={{ left: `${(pace / max) * 100}%` }}><em>Pace {pace}</em></div>
    </div>
  );
}

function Today({ m }: { m: Mock }) {
  const doorsToday = repDoors(REPS[0]) + Object.values(m.counts).reduce((a, b) => a + b, 0) - 14;
  return (
    <div className={s.page}>
      <Strip m={m} items={[{ k: 'Doors', v: doorsToday }, { k: 'Sets', v: 3 + m.counts.set - 2 }, { k: 'CB', v: ME.callbacks }]} />
      <div className={s.pageBody}>
        <p className={s.sentence}>
          <button className={s.token} onClick={() => m.setSection('calendar')}>3 visits</button> and{' '}
          <button className={s.token} onClick={() => m.setSection('canvass')}>{ME.goal - doorsToday} doors</button> left.
          Next is <button className={s.token} onClick={() => m.setSection('calendar')}>{ME.next.time} {ME.next.name}</button> at{' '}
          <button className={s.token} onClick={(e) => { const g = geoForId('a1'); m.openMaps(e, ME.next.address, g.lat, g.lng); }}>{ME.next.address}</button>.
        </p>
        <p className={s.sentence2}>
          <button className={s.token} onClick={() => m.setSection('dialer')}>{ME.callbacks} callbacks</button> due before 6.
        </p>
        <Gauge done={doorsToday} goal={ME.goal} pace={68} />
        <div className={s.dayCells} style={{ marginTop: 48 }}>
          <HourCells hours={REPS[0].hours} sets={REPS[0].setHours} />
          <span className={s.hourLabels}>{HOUR_LABELS.map((h) => <span key={h}>{h}</span>)}</span>
        </div>
      </div>
    </div>
  );
}

function HourCells({ hours, sets, now = 6, scale = 15 }: { hours: number[]; sets: number[]; now?: number; scale?: number }) {
  return (
    <span className={s.hours}>
      {hours.map((h, i) => (
        <span key={i} className={s.hour} data-now={i === now ? '1' : '0'} data-future={h < 0 ? '1' : '0'} title={h >= 0 ? `${h} doors` : undefined}>
          {h > 0 && <span className={s.hourFill} style={{ height: `${Math.min(1, h / scale) * 100}%` }} />}
          {sets.filter((x) => x === i).map((_, k) => <span key={k} className={s.setDot} style={{ left: 3 + k * 7 }} />)}
        </span>
      ))}
    </span>
  );
}

function Day({ m }: { m: Mock }) {
  const me = REPS[0];
  const log = m.doors.filter((d) => d.today && d.result).sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1)).slice(0, 12);
  return (
    <div className={s.page}>
      <Strip m={m} items={[{ k: 'Doors', v: repDoors(me) }, { k: 'Talks', v: me.talks }, { k: 'Sets', v: me.setHours.length }]} />
      <div className={s.pageBody}>
        <div className={s.dayCells}>
          <HourCells hours={me.hours} sets={me.setHours} />
          <span className={s.hourLabels}>{HOUR_LABELS.map((h) => <span key={h}>{h}</span>)}</span>
        </div>
        <h2 className={s.groupHead}>Logged <span className={s.num}>{log.length}</span></h2>
        <ul className={s.plain}>
          {log.map((d) => (
            <li key={d.id} className={s.logRow}>
              <span className={s.num}>{d.lastAt}</span>
              <button className={s.addrInline} onClick={(e) => m.openMaps(e, `${d.num} ${d.street}`, d.lat, d.lng)}>{d.num} {d.street}</button>
              <span className={s.logRes} style={{ color: RESULT_COLOR[d.result!] }}>{RESULTS.find((r) => r.id === d.result)?.code}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Team

function Team({ m }: { m: Mock }) {
  const ranked = [...REPS].sort((a, b) => b.setHours.length - a.setHours.length || repDoors(b) - repDoors(a));
  const total = REPS.reduce((a, r) => a + repDoors(r), 0);
  const sets = REPS.reduce((a, r) => a + r.setHours.length, 0);
  return (
    <div className={s.page}>
      <Strip m={m} items={[{ k: 'Doors', v: total }, { k: 'Sets', v: sets }, { k: 'Out', v: `${REPS.length}/9` }]} />
      <div className={s.pageBody}>
        <div className={s.teamHead}>
          <span />
          <span className={s.hourLabels}>{HOUR_LABELS.map((h) => <span key={h}>{h}</span>)}</span>
        </div>
        <ul className={s.plain}>
          {ranked.map((r) => (
            <li key={r.id} className={s.repRow}>
              <div className={s.repLine}>
                <span className={s.repName}>{r.name}</span>
                <span className={s.repNums}>
                  <span className={s.num}>{repDoors(r)}</span>
                  <span className={s.num} data-strong="1">{r.setHours.length}</span>
                </span>
              </div>
              <HourCells hours={r.hours} sets={r.setHours} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Campaigns: one square per door; stepping the funnel re-sorts them.

function Campaigns({ m, desk }: { m: Mock; desk: boolean }) {
  const [cid, setCid] = useState(CAMPAIGNS[0].id);
  const [stage, setStage] = useState(2);
  const c = CAMPAIGNS.find((x) => x.id === cid)!;
  const cols = desk ? 48 : 28;
  const cell = desk ? 11 : 12;
  const order = useMemo(() => {
    // Stable shuffle so squares start scattered and regroup on each step.
    const idx = Array.from({ length: c.knocked }, (_, i) => i);
    let seed = c.knocked;
    for (let i = idx.length - 1; i > 0; i--) {
      seed = (seed * 9301 + 49297) % 233280;
      const j = Math.floor((seed / 233280) * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx;
  }, [c.knocked]);
  const reach = c[FUNNEL[stage].key];
  const rows = Math.ceil(c.knocked / cols);
  // Reached squares pack to the front in their scattered order; the rest follow.
  const positions = useMemo(() => {
    let a = 0;
    let b = reach;
    return order.map((o) => (o < reach ? a++ : b++));
  }, [order, reach]);
  return (
    <div className={s.page}>
      <Strip m={m} items={[{ k: 'Spend', v: money(CAMPAIGNS.reduce((a, x) => a + x.spend, 0)) }, { k: 'Sold', v: CAMPAIGNS.reduce((a, x) => a + x.sold, 0) }]} />
      <div className={s.pageBody}>
        <ul className={s.plain}>
          {CAMPAIGNS.map((x) => (
            <li key={x.id}>
              <button className={s.campRow} data-active={x.id === cid ? '1' : '0'} onClick={() => setCid(x.id)}>
                <span className={s.campName}>{x.name}</span>
                <span className={s.leader} />
                <span className={s.num}>{money(costPerSale(x))}<small>/sale</small></span>
              </button>
            </li>
          ))}
        </ul>
        <div className={s.funnel}>
          {FUNNEL.map((f, i) => (
            <button key={f.key} className={s.fStep} data-active={i === stage ? '1' : '0'} onClick={() => setStage(i)}>
              <span className={s.num}>{c[f.key]}</span>
              <span>{f.label}</span>
            </button>
          ))}
        </div>
        <svg className={s.units} viewBox={`0 0 ${cols * cell} ${rows * cell}`} style={{ maxWidth: cols * cell }}>
          {order.map((o, i) => {
            const pos = positions[i];
            const x = (pos % cols) * cell;
            const y = Math.floor(pos / cols) * cell;
            return <rect key={i} width={cell - 3} height={cell - 3} fill={o < reach ? P.sun : P.surfaceHi} style={{ transform: `translate(${x}px, ${y}px)` }} className={s.unit} />;
          })}
        </svg>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Deals: stage strip with elbow connectors down to grouped rows.

function Deals({ m, desk }: { m: Mock; desk: boolean }) {
  const [stage, setStage] = useState<string>('permit');
  const groups = STAGES.map((st) => ({ ...st, rows: DEALS.filter((d) => d.stage === st.id) }));
  return (
    <div className={s.page}>
      <Strip m={m} items={[{ k: 'Open', v: DEALS.length }, { k: 'Signed', v: money(DEALS.reduce((a, d) => a + d.value, 0)) }]} />
      <div className={s.pageBody}>
        <div className={s.stages}>
          {groups.map((g) => (
            <button key={g.id} className={s.stage} data-active={g.id === stage ? '1' : '0'} onClick={() => setStage(g.id)}>
              <span className={s.stageNode} />
              <span>{g.label}</span>
              <span className={s.num}>{g.rows.length}</span>
            </button>
          ))}
        </div>
        <div className={s.stageCols} data-desk={desk ? '1' : '0'}>
          {groups.filter((g) => desk || g.id === stage).map((g) => (
            <div key={g.id} className={s.stageCol}>
              <span className={s.elbow} aria-hidden />
              {g.rows.map((d) => (
                <div key={d.id} className={s.dealRow}>
                  <div className={s.dealTop}>
                    <span className={s.dealName}>{d.name}</span>
                    <span className={s.num}>{d.value ? `${d.kw.toFixed(1)}kW` : ''}</span>
                  </div>
                  <div className={s.dealSub}>
                    <button className={s.addrInline} onClick={(e) => { const g2 = geoForId(d.id); m.openMaps(e, d.address, g2.lat, g2.lng); }}>{d.address}</button>
                    <span className={s.num} data-late={d.days > 20 ? '1' : '0'}>{d.days}d</span>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Calendar: closers as columns on a time ruler. Tap an open visit, then a column.

function Calendar({ m }: { m: Mock }) {
  const H0 = 10;
  const H1 = 20;
  const open = m.appts.filter((a) => !a.closer);
  return (
    <div className={s.page}>
      <Strip m={m} items={[{ k: 'Visits', v: m.appts.length }, { k: 'Open', v: open.length }]} />
      <div className={s.pageBody}>
        {open.length > 0 && (
          <div className={s.openTray}>
            {open.map((a) => (
              <button key={a.id} className={s.openAppt} data-picked={m.pickedAppt === a.id ? '1' : '0'} onClick={() => m.setPickedAppt(m.pickedAppt === a.id ? null : a.id)}>
                <span className={s.num}>{fmtHour(a.start)}</span> {a.name}
              </button>
            ))}
          </div>
        )}
        <div className={s.cal}>
          <div className={s.calRuler}>
            {Array.from({ length: H1 - H0 + 1 }, (_, i) => (
              <span key={i} style={{ top: `${(i / (H1 - H0)) * 100}%` }}>{((H0 + i - 1) % 12) + 1}</span>
            ))}
          </div>
          {CLOSERS.map((c) => (
            <button key={c.id} className={s.calCol} data-target={m.pickedAppt ? '1' : '0'} onClick={() => m.assign(c.id)} aria-label={`Give to ${c.name}`}>
              <span className={s.calHead}>{c.initials}</span>
              {m.appts.filter((a) => a.closer === c.id).map((a) => (
                <span key={a.id} className={s.calAppt} data-state={a.state} style={{ top: `${((a.start - H0) / (H1 - H0)) * 100}%` }}>
                  <span className={s.num}>{fmtHour(a.start)}</span> {a.name}
                </span>
              ))}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shell

const DIAL: Section[] = ['today', 'canvass', 'dialer', 'day'];
const SUBS: Partial<Record<Section, string[]>> = {
  canvass: ['Larkspur', 'Quail', 'Ash'],
  dialer: ['Queue', 'Callbacks'],
  team: ['Live', 'Week'],
  campaigns: ['Maple Ridge', 'Green Valley'],
};

export default function Theodolite() {
  const m = useMock('canvass');
  const desk = useIsDesktop();
  const [more, setMore] = useState(false);
  const go = (id: Section) => { m.setSection(id); m.setHelp(false); setMore(false); };

  let view: React.ReactNode = null;
  if (m.section === 'canvass') view = <Canvass m={m} desk={desk} />;
  if (m.section === 'dialer') view = <Dialer m={m} desk={desk} />;
  if (m.section === 'today') view = <Today m={m} />;
  if (m.section === 'day') view = <Day m={m} />;
  if (m.section === 'team') view = <Team m={m} />;
  if (m.section === 'campaigns') view = <Campaigns m={m} desk={desk} />;
  if (m.section === 'deals') view = <Deals m={m} desk={desk} />;
  if (m.section === 'calendar') view = <Calendar m={m} />;

  const next = m.nextDoor;
  return (
    <div className={s.root}>
      {desk && (
        <header className={s.mast}>
          <div className={s.mastCell} data-k="brand">
            <span className={s.brand}>Plot</span>
          </div>
          <div className={s.mastCell}>
            <span>Maple Ridge</span>
            <span className={s.mastSub}>Thu 11 Dec</span>
          </div>
          <div className={s.mastCell} data-k="live">
            <span className={s.num}>318</span><span className={s.mastSub}>doors</span>
            <span className={s.num}>11</span><span className={s.mastSub}>sets</span>
            <span className={s.num}>2</span><span className={s.mastSub}>sold</span>
          </div>
          <nav className={s.mastNav}>
            {SECTIONS.map((x) => (
              <div key={x.id} className={s.mastSec} data-active={m.section === x.id ? '1' : '0'}>
                <button onClick={() => go(x.id)} className={s.mastBtn} data-nav={x.id}>
                  <Glyph id={x.id} />
                  <span>{x.label}</span>
                </button>
                {SUBS[x.id] && <span className={s.mastSubs}>{SUBS[x.id]!.join('  ')}</span>}
              </div>
            ))}
          </nav>
        </header>
      )}
      <main className={s.main}>{view}</main>
      {!desk && (
        <>
          {more && (
            <div className={s.moreScrim} onClick={() => setMore(false)}>
              <ul className={s.moreList} onClick={(e) => e.stopPropagation()}>
                {SECTIONS.filter((x) => !DIAL.includes(x.id)).map((x) => (
                  <li key={x.id}>
                    <button onClick={() => go(x.id)} data-nav={x.id} data-active={m.section === x.id ? '1' : '0'}>
                      <Glyph id={x.id} />
                      <span>{x.label}</span>
                      <span className={s.num}>
                        {x.id === 'calendar' ? m.appts.length : x.id === 'deals' ? DEALS.length : x.id === 'campaigns' ? CAMPAIGNS.length : REPS.length}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <nav className={s.dock}>
            <div className={s.dial}>
              {DIAL.map((id) => (
                <button key={id} data-nav={id} onClick={() => go(id)} data-active={m.section === id ? '1' : '0'} aria-label={SECTIONS.find((x) => x.id === id)?.label}>
                  <Glyph id={id} />
                </button>
              ))}
              <button data-nav="more" onClick={() => setMore(!more)} data-active={!DIAL.includes(m.section) ? '1' : '0'} aria-label="More sections" aria-expanded={more}>
                <Glyph id="more" />
              </button>
            </div>
            {m.section === 'canvass' && next && (
              <button className={s.dockNext} onClick={() => m.setSelectedId(next.id)}>
                <span className={s.num}>{next.num}</span>
                <span className={s.dockSub}>{next.street.split(' ')[0]}</span>
              </button>
            )}
            {m.section === 'dialer' && m.lead && m.call === 'idle' && (
              <button className={s.dockNext} onClick={m.dial}>
                <span>{m.lead.name.split(' ')[1]}</span>
                <span className={s.dockSub}>{m.lead.due}</span>
              </button>
            )}
            {m.section !== 'canvass' && m.section !== 'dialer' && (
              <button className={s.dockNext} onClick={() => go('canvass')}>
                <span className={s.num}>{ME.next.time}</span>
                <span className={s.dockSub}>{ME.next.name}</span>
              </button>
            )}
          </nav>
        </>
      )}
      <MapsChooser target={m.maps} onClose={() => m.setMaps(null)} />
    </div>
  );
}
