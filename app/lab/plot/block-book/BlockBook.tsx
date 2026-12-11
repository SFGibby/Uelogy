'use client';

import { useState } from 'react';
import BaseMap from '../_shared/BaseMap';
import MapsChooser from '../_shared/MapsChooser';
import {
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
  SCRIPT,
  SECTIONS,
  STAGES,
  costPerSale,
  fmtHour,
  geoForId,
  money,
  repDoors,
  type CallResult,
  type Door,
  type Result,
  type Section,
} from '../_shared/data';
import { fmtSecs, useHold, useIsDesktop, useMock, type Mock } from '../_shared/useMock';
import s from './book.module.css';

const HELP: Partial<Record<Section, string>> = {
  today: 'Underlined words open what they name. The address opens your maps app.',
  canvass: 'Odd numbers on the left, even on the right, the road between. Tap a house to mark it. Set, Sold and Do not knock need a hold.',
  dialer: 'Tap the number to call. During the call, tap the script to bring up the next line. Marks in yellow are follow-ups you just made.',
  day: 'Each cell is an hour. Fill is doors, a dot is a set.',
  calendar: 'Tap an open visit, then a closer, to hand it over.',
  deals: 'Numbers beside each stage are how many deals sit there. Days is time in that stage.',
  campaigns: 'Cost per sale is spend divided by sales. The cells are the last eight weeks of sales.',
  team: 'Ranked by sets, then doors. Cells are hours; fill is doors, a dot is a set.',
};

// Result marks: drawn, not colored. Only Sold gets the yellow, only Do not knock gets red.
export function Mark({ r, size = 18, attempts = 0, draw = false }: { r: Result | CallResult | null; size?: number; attempts?: number; draw?: boolean }) {
  const c = draw ? s.draw : undefined;
  return (
    <span className={s.mark} style={{ width: size, height: size }}>
      <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden>
        {(r === 'nh' || r === 'na') && <circle cx={10} cy={10} r={2.6} fill={P.text} />}
        {(r === 'talk' || r === 'vm') && <circle className={c} cx={10} cy={10} r={6.5} fill="none" stroke={P.text} strokeWidth={1.8} pathLength={1} />}
        {(r === 'set' || r === 'bk') && <rect className={c} x={4} y={4} width={12} height={12} fill={P.text} />}
        {r === 'sold' && <path className={c} d="M10 2.5l2.2 4.8 5.3.6-3.9 3.6 1.1 5.2L10 14.1l-4.7 2.6 1.1-5.2-3.9-3.6 5.3-.6z" fill={P.sun} />}
        {(r === 'dnk' || r === 'dnc' || r === 'bad') && <path className={c} d="M4 16L16 4" stroke={P.behind} strokeWidth={2.4} pathLength={1} />}
        {r === 'cb' && <path className={c} d="M10 3.5a6.5 6.5 0 1 0 6.5 6.5H10z" fill="none" stroke={P.text} strokeWidth={1.8} pathLength={1} />}
        {r === 'ni' && <path className={c} d="M4 10h12" stroke={P.text} strokeWidth={2} pathLength={1} />}
      </svg>
      {attempts > 1 && (r === 'nh' || r === 'na') && <sup className={s.markSup}>{attempts}</sup>}
    </span>
  );
}

function Title({ m, children, aside }: { m: Mock; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <header className={s.titleBar}>
      <h1 className={s.title}>{children}</h1>
      <div className={s.titleAside}>
        {aside}
        <span className={s.helpWrap}>
          <button className={s.help} aria-expanded={m.help} aria-label="What am I looking at" onClick={() => m.setHelp(!m.help)}>?</button>
          {m.help && <span className={s.helpPop} role="note">{HELP[m.section]}</span>}
        </span>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------------------
// Canvass: the street as a two-sided directory.

function HoldButtons<T extends string>({ items, onCommit, labels = true }: { items: { id: T; code: string; label: string; hold: boolean }[]; onCommit: (id: T) => void; labels?: boolean }) {
  const { holding, progress, bind } = useHold((k) => onCommit(k as T));
  return (
    <div className={s.marks} style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((r) => (
        <button key={r.id} className={s.markBtn} {...bind(r.id, r.hold)} title={r.hold ? `${r.label}, hold` : r.label}>
          <Mark r={r.id as Result} size={24} />
          {labels && <span className={s.markLabel}>{r.label}</span>}
          {r.hold && <span className={s.holdBar} style={{ transform: `scaleX(${holding === r.id ? progress : 0})` }} />}
        </button>
      ))}
    </div>
  );
}

function Sheet({ m, d }: { m: Mock; d: Door }) {
  const addr = `${d.num} ${d.street}`;
  return (
    <section className={s.sheet} aria-label={addr}>
      <span className={s.flap}>{d.num}</span>
      <button className={s.sheetClose} onClick={() => m.setSelectedId(null)} aria-label="Close">
        <svg viewBox="0 0 12 12" width={14} height={14}><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth={1.5} /></svg>
      </button>
      <button className={s.addr} data-addr onClick={(e) => m.openMaps(e, addr, d.lat, d.lng)}>{addr}</button>
      <div className={s.owner}>{d.owner}</div>
      <div className={s.sheetNums}>
        <span><b>${d.bill}</b> a month</span>
        <span><b>{d.attempts}</b> {d.attempts === 1 ? 'knock' : 'knocks'}</span>
        {d.lastAt && <span>last <b>{d.lastAt}</b></span>}
      </div>
      <HoldButtons items={RESULTS} onCommit={(r) => m.logDoor(d.id, r)} />
    </section>
  );
}

const STREETS = ['Larkspur Ln', 'Quail Ct', 'Ash St'];

function Canvass({ m, desk }: { m: Mock; desk: boolean }) {
  const [streetName, setStreetName] = useState(STREETS[0]);
  const [map, setMap] = useState(false);
  const doors = m.doors.filter((d) => d.street === streetName);
  const odd = doors.filter((d) => d.num % 2 === 1).sort((a, b) => a.num - b.num);
  const even = doors.filter((d) => d.num % 2 === 0).sort((a, b) => a.num - b.num);
  const done = doors.filter((d) => d.result).length;
  const nextId = doors.sort((a, b) => a.x - b.x || a.y - b.y).find((d) => !d.result)?.id;
  const rows = Math.max(odd.length, even.length);

  // Swipe sideways to change street.
  const [x0, setX0] = useState<number | null>(null);
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => setX0(e.touches[0].clientX),
    onTouchEnd: (e: React.TouchEvent) => {
      if (x0 == null) return;
      const dx = e.changedTouches[0].clientX - x0;
      const i = STREETS.indexOf(streetName);
      if (Math.abs(dx) > 60) setStreetName(STREETS[(i + (dx < 0 ? 1 : STREETS.length - 1)) % STREETS.length]);
      setX0(null);
    },
  };

  const cell = (d: Door | undefined, side: 'l' | 'r') =>
    d ? (
      <button
        key={d.id}
        className={s.house}
        data-side={side}
        data-next={d.id === nextId ? '1' : '0'}
        data-sel={m.selectedId === d.id ? '1' : '0'}
        data-door={d.id}
        onClick={() => m.setSelectedId(d.id)}
      >
        <span className={s.hnWrap}>
          <span className={s.hn}>{d.num}</span>
          <span className={s.hOwner}>{d.owner}</span>
        </span>
        <Mark r={d.result} size={20} attempts={d.attempts} draw={m.justLogged === d.id} />
      </button>
    ) : (
      <span className={s.house} data-empty="1" />
    );

  return (
    <div className={s.canvass}>
      <Title
        m={m}
        aside={
          <button className={s.mapToggle} onClick={() => setMap(!map)} aria-pressed={map} aria-label={map ? 'Show street' : 'Show map'}>
            {map ? (
              <svg viewBox="0 0 20 20" width={20} height={20}><path d="M3 4h5v12H3zM12 4h5v12h-5z" fill="none" stroke="currentColor" strokeWidth={1.5} /></svg>
            ) : (
              <svg viewBox="0 0 20 20" width={20} height={20}><path d="M2 5l5-2 6 2 5-2v12l-5 2-6-2-5 2z M7 3v12 M13 5v12" fill="none" stroke="currentColor" strokeWidth={1.5} /></svg>
            )}
          </button>
        }
      >
        {streetName.split(' ')[0]} <span className={s.frac}>{done}/{doors.length}</span>
      </Title>
      <div className={s.streetTicks}>
        {STREETS.map((st) => (
          <button key={st} data-on={st === streetName ? '1' : '0'} onClick={() => setStreetName(st)} aria-label={st}>
            {st.split(' ')[0]}
          </button>
        ))}
      </div>
      {map ? (
        <div className={s.mapWrap}>
          <svg viewBox={desk ? '60 100 900 800' : '80 260 520 640'} preserveAspectRatio="xMidYMid slice" className={s.map}>
            <BaseMap block={P.ink} road={P.surface} roadMajor={P.surface} park={P.surfaceSub} water={P.surface} label={P.muted} labelFont="var(--f-inter)" roadWidth={18} />
            {m.doors.map((d) => (
              <g key={d.id} transform={`translate(${d.x - 10} ${d.y - 10})`} onClick={() => m.setSelectedId(d.id)} style={{ cursor: 'pointer' }}>
                <rect width={20} height={20} fill="transparent" />
                {d.result ? (
                  <foreignObject width={20} height={20}><Mark r={d.result} size={20} /></foreignObject>
                ) : (
                  <circle cx={10} cy={10} r={3} fill="none" stroke={P.muted} />
                )}
                {m.selectedId === d.id && <rect x={-4} y={-4} width={28} height={28} fill="none" stroke={P.sun} strokeWidth={2} />}
              </g>
            ))}
          </svg>
        </div>
      ) : (
        <div className={s.strip} {...swipe}>
          <div className={s.grid} style={{ gridTemplateRows: `repeat(${rows}, auto)` }}>
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className={s.gridRow}>
                {cell(odd[i], 'l')}
                <span className={s.road} aria-hidden />
                {cell(even[i], 'r')}
              </div>
            ))}
          </div>
        </div>
      )}
      {m.selected ? (
        <Sheet m={m} d={m.selected} />
      ) : (
        <aside className={s.tally}>
          {RESULTS.map((r) => (
            <div key={r.id} className={s.tallyRow}>
              <b>{doors.filter((d) => d.result === r.id).length}</b>
              <Mark r={r.id} size={18} />
              <span>{r.label}</span>
            </div>
          ))}
          <div className={s.tallyRow} data-left="1">
            <b>{doors.length - done}</b>
            <Mark r={null} size={18} />
            <span>Left</span>
          </div>
        </aside>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialer: a timetable.

function Dialer({ m }: { m: Mock }) {
  const { lead, call } = m;
  const [follow, setFollow] = useState<{ id: string; due: string; name: string }[]>([]);
  const log = (r: CallResult) => {
    if (lead && r === 'cb') setFollow((f) => [{ id: lead.id + '-cb', due: '6:15', name: lead.name }, ...f]);
    m.logCall(r);
  };
  const rest = m.queue.filter((_, i) => i !== m.activeIdx);
  return (
    <div className={s.page}>
      <Title m={m} aside={<span className={s.titleNum}>{m.queue.length}</span>}>Calls</Title>
      <div className={s.pageBody}>
        {lead && (
          <section className={s.nextCall} data-state={call}>
            <div className={s.ncTop}>
              <span className={s.ncDue}>{call === 'idle' ? lead.due : call === 'ringing' ? '...' : fmtSecs(m.secs)}</span>
              <span className={s.ncHist}>{lead.history.map((h, i) => <Mark key={i} r={h} size={14} />)}</span>
            </div>
            <div className={s.ncName}>{lead.name}</div>
            <button className={s.ncAddr} data-addr onClick={(e) => { const g = geoForId(lead.id); m.openMaps(e, `${lead.address}, ${lead.town}`, g.lat, g.lng); }}>
              {lead.address}, {lead.town}
            </button>
            <div className={s.ncFacts}><b>${lead.bill}</b> a month on {lead.utility}</div>
            <button
              data-dial
              className={s.phone}
              data-state={call}
              onClick={() => (call === 'idle' ? m.dial() : call === 'wrap' ? undefined : m.hangUp())}
              aria-label={call === 'idle' ? `Call ${lead.phone}` : 'Hang up'}
            >
              {lead.phone}
            </button>
            {call === 'live' && (
              <button className={s.script} onClick={m.nextStep} aria-label="Next line">
                <span className={s.stepCount}>{m.step + 1}<sup>/{SCRIPT.length}</sup></span>
                {SCRIPT.map((line, i) => (
                  <span key={i} className={s.line} data-state={i < m.step ? 'past' : i === m.step ? 'now' : i === m.step + 1 ? 'next' : 'later'}>
                    {line}
                  </span>
                ))}
              </button>
            )}
            {call === 'wrap' && <HoldButtons items={CALL_RESULTS} onCommit={log} />}
          </section>
        )}
        <ol className={s.timetable}>
          {follow.map((f) => (
            <li key={f.id} className={s.tRow} data-follow="1">
              <span className={s.tDue}>{f.due}</span>
              <span className={s.tName}>{f.name}</span>
              <span className={s.tHist}><Mark r="cb" size={14} /></span>
            </li>
          ))}
          {rest.map((l) => (
            <li key={l.id}>
              <button className={s.tRow} onClick={() => call === 'idle' && m.setActiveIdx(m.queue.indexOf(l))}>
                <span className={s.tDue}>{l.due}</span>
                <span className={s.tName}>{l.name}<small>{l.town}</small></span>
                <span className={s.tHist}>{l.history.map((h, i) => <Mark key={i} r={h} size={12} />)}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function HourCells({ hours, sets }: { hours: number[]; sets: number[] }) {
  return (
    <span className={s.hours}>
      {hours.map((h, i) => (
        <span key={i} className={s.hour} data-now={i === 6 ? '1' : '0'} data-future={h < 0 ? '1' : '0'}>
          {h > 0 && <span className={s.hourFill} style={{ height: `${Math.min(1, h / 15) * 100}%` }} />}
          {sets.includes(i) && <span className={s.hourSet}>{sets.filter((x) => x === i).length > 1 ? sets.filter((x) => x === i).length : ''}</span>}
        </span>
      ))}
    </span>
  );
}

function Team({ m }: { m: Mock }) {
  const ranked = [...REPS].sort((a, b) => b.setHours.length - a.setHours.length || repDoors(b) - repDoors(a));
  return (
    <div className={s.page}>
      <Title m={m} aside={<span className={s.titleNum}>{REPS.reduce((a, r) => a + r.setHours.length, 0)}<sup>sets</sup></span>}>Team</Title>
      <div className={s.pageBody}>
        <div className={s.hourHead}><span /><span className={s.hourLabels}>{HOUR_LABELS.map((h) => <span key={h}>{h}</span>)}</span></div>
        <ol className={s.ranked}>
          {ranked.map((r, i) => (
            <li key={r.id} className={s.rank}>
              <span className={s.rankN}>{i + 1}</span>
              <span className={s.rankName}>{r.name}</span>
              <span className={s.rankNums}>
                <b>{r.setHours.length}</b>
                <span>{repDoors(r)}</span>
              </span>
              <HourCells hours={r.hours} sets={r.setHours} />
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Campaigns({ m }: { m: Mock }) {
  return (
    <div className={s.page}>
      <Title m={m} aside={<span className={s.titleNum}>{CAMPAIGNS.reduce((a, c) => a + c.sold, 0)}<sup>sold</sup></span>}>Campaigns</Title>
      <div className={s.pageBody}>
        {CAMPAIGNS.map((c) => (
          <section key={c.id} className={s.camp}>
            <div className={s.campHead}>
              <span className={s.campName}>{c.name}</span>
              <span className={s.campCost}>{money(costPerSale(c))}<sup>/sale</sup></span>
            </div>
            <p className={s.funnel}>
              {FUNNEL.map((f) => (
                <span key={f.key}><b>({c[f.key]})</b> {f.label.toLowerCase()} </span>
              ))}
            </p>
            <div className={s.weeks}>
              {c.weeks.map((w, i) => (
                <span key={i} className={s.week} data-n={w}>
                  {Array.from({ length: w }, (_, k) => <Mark key={k} r="sold" size={12} />)}
                </span>
              ))}
              <span className={s.spend}>{money(c.spend)}</span>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function Today({ m }: { m: Mock }) {
  const doors = repDoors(REPS[0]);
  return (
    <div className={s.page}>
      <Title m={m}>Thursday</Title>
      <div className={s.pageBody}>
        <p className={s.para}>
          <button className={s.tok} onClick={() => m.setSection('calendar')}>Three visits</button> today. The next is{' '}
          <button className={s.tok} onClick={() => m.setSection('calendar')}>{ME.next.name} at {ME.next.time}</button>,{' '}
          <button className={s.tok} data-addr onClick={(e) => { const g = geoForId('a1'); m.openMaps(e, ME.next.address, g.lat, g.lng); }}>{ME.next.address}</button>.
          You have <button className={s.tok} onClick={() => m.setSection('dialer')}>{ME.callbacks} callbacks</button> before six.
        </p>
        <div className={s.bigNums}>
          <button onClick={() => m.setSection('canvass')}><b>{doors}</b><span>doors</span></button>
          <button onClick={() => m.setSection('day')}><b>{REPS[0].setHours.length}</b><span>sets</span></button>
          <button onClick={() => m.setSection('canvass')}><b>{ME.goal - doors}</b><span>to go</span></button>
        </div>
      </div>
    </div>
  );
}

function Day({ m }: { m: Mock }) {
  const me = REPS[0];
  const log = m.doors.filter((d) => d.today && d.result).sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1)).slice(0, 14);
  return (
    <div className={s.page}>
      <Title m={m} aside={<span className={s.titleNum}>{repDoors(me)}<sup>doors</sup></span>}>My day</Title>
      <div className={s.pageBody}>
        <HourCells hours={me.hours} sets={me.setHours} />
        <span className={s.hourLabels} style={{ marginTop: 6 }}>{HOUR_LABELS.map((h) => <span key={h}>{h}</span>)}</span>
        <ol className={s.logList}>
          {log.map((d) => (
            <li key={d.id}>
              <span className={s.logT}>{d.lastAt}</span>
              <button data-addr className={s.logA} onClick={(e) => m.openMaps(e, `${d.num} ${d.street}`, d.lat, d.lng)}>{d.num} {d.street}</button>
              <Mark r={d.result} size={16} attempts={d.attempts} />
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Deals({ m }: { m: Mock }) {
  const [stage, setStage] = useState<string>('survey');
  const rows = DEALS.filter((d) => d.stage === stage);
  return (
    <div className={s.page}>
      <Title m={m} aside={<span className={s.titleNum}>{DEALS.length}</span>}>Deals</Title>
      <div className={s.pageBody}>
        <div className={s.stageWords}>
          {STAGES.map((st) => (
            <button key={st.id} data-on={st.id === stage ? '1' : '0'} onClick={() => setStage(st.id)}>
              {st.label}<sup>{DEALS.filter((d) => d.stage === st.id).length}</sup>
            </button>
          ))}
        </div>
        <ol className={s.dealList}>
          {rows.map((d) => (
            <li key={d.id}>
              <span className={s.dealVal}>{d.value ? money(d.value) : ''}</span>
              <span className={s.dealName}>{d.name}<button data-addr onClick={(e) => { const g = geoForId(d.id); m.openMaps(e, d.address, g.lat, g.lng); }}>{d.address}</button></span>
              <span className={s.dealDays} data-late={d.days > 20 ? '1' : '0'}>{d.days}d</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Calendar({ m }: { m: Mock }) {
  const hours = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
  return (
    <div className={s.page}>
      <Title m={m} aside={<span className={s.titleNum}>{m.appts.length}</span>}>Calendar</Title>
      <div className={s.pageBody}>
        <div className={s.calHead}>
          <span />
          {CLOSERS.map((c) => (
            <button key={c.id} className={s.calCloser} data-target={m.pickedAppt ? '1' : '0'} onClick={() => m.assign(c.id)}>{c.name.split(' ')[0]}</button>
          ))}
        </div>
        {hours.map((h) => {
          const open = m.appts.filter((a) => !a.closer && Math.floor(a.start) === h);
          return (
            <div key={h} className={s.calRow}>
              <span className={s.calH}>{fmtHour(h)}</span>
              {CLOSERS.map((c) => {
                const a = m.appts.find((x) => x.closer === c.id && Math.floor(x.start) === h);
                return (
                  <span key={c.id} className={s.calSlot}>
                    {a && <><b>{a.name}</b><small>{a.state === 'confirmed' ? 'confirmed' : a.state === 'sitting' ? 'in the home' : ''}</small></>}
                  </span>
                );
              })}
              {open.map((a) => (
                <button key={a.id} className={s.calOpen} data-picked={m.pickedAppt === a.id ? '1' : '0'} onClick={() => m.setPickedAppt(m.pickedAppt === a.id ? null : a.id)}>
                  {a.name}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

const BOTTOM: Section[] = ['today', 'canvass', 'dialer', 'day'];

export default function BlockBook() {
  const m = useMock('canvass');
  const desk = useIsDesktop();
  const [more, setMore] = useState(false);
  const [fade, setFade] = useState(0);
  const go = (id: Section) => { m.setSection(id); m.setHelp(false); m.setSelectedId(null); setMore(false); setFade((f) => f + 1); };

  const count: Partial<Record<Section, number>> = {
    canvass: m.street.length - m.streetDone,
    dialer: m.queue.length,
    calendar: m.appts.length,
    deals: DEALS.length,
    team: REPS.length,
    campaigns: CAMPAIGNS.length,
  };

  let view: React.ReactNode = null;
  if (m.section === 'canvass') view = <Canvass m={m} desk={desk} />;
  if (m.section === 'dialer') view = <Dialer m={m} />;
  if (m.section === 'today') view = <Today m={m} />;
  if (m.section === 'day') view = <Day m={m} />;
  if (m.section === 'team') view = <Team m={m} />;
  if (m.section === 'campaigns') view = <Campaigns m={m} />;
  if (m.section === 'deals') view = <Deals m={m} />;
  if (m.section === 'calendar') view = <Calendar m={m} />;

  return (
    <div className={s.root}>
      {desk && (
        <nav className={s.index}>
          <div className={s.brand}>Plot</div>
          <ul>
            {SECTIONS.map((x) => (
              <li key={x.id}>
                <button data-nav={x.id} className={s.indexItem} data-on={m.section === x.id ? '1' : '0'} onClick={() => go(x.id)}>
                  {x.label}
                  {count[x.id] != null && <sup>{count[x.id]}</sup>}
                </button>
                {m.section === x.id && x.id === 'canvass' && (
                  <span className={s.indexSub}>Larkspur, Quail, Ash</span>
                )}
                {m.section === x.id && x.id === 'dialer' && <span className={s.indexSub}>{ME.callbacks} callbacks due</span>}
              </li>
            ))}
          </ul>
          <div className={s.indexFoot}>Maple Ridge<br />Jace Holloway</div>
        </nav>
      )}
      <main className={s.main} key={fade}>{view}</main>
      {!desk && (
        <>
          {more && (
            <div className={s.moreScrim} onClick={() => setMore(false)}>
              <ul className={s.moreList} onClick={(e) => e.stopPropagation()}>
                {SECTIONS.filter((x) => !BOTTOM.includes(x.id)).map((x) => (
                  <li key={x.id}>
                    <button data-nav={x.id} onClick={() => go(x.id)} data-on={m.section === x.id ? '1' : '0'}>
                      {x.label}<sup>{count[x.id]}</sup>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <nav className={s.bottom}>
            {BOTTOM.map((id) => {
              const x = SECTIONS.find((y) => y.id === id)!;
              return (
                <button key={id} data-nav={id} data-on={m.section === id ? '1' : '0'} onClick={() => go(id)}>
                  {x.short}{count[id] != null && <sup>{count[id]}</sup>}
                </button>
              );
            })}
            <button data-nav="more" data-on={!BOTTOM.includes(m.section) ? '1' : '0'} onClick={() => setMore(!more)} aria-expanded={more}>
              More
            </button>
          </nav>
        </>
      )}
      <MapsChooser target={m.maps} onClose={() => m.setMaps(null)} />
    </div>
  );
}
