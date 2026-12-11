'use client';

import { useRef, useState } from 'react';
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
  RESULT_COLOR,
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
  type Lead,
  type Result,
  type Section,
} from '../_shared/data';
import { fmtSecs, useHold, useIsDesktop, useMock, type Mock } from '../_shared/useMock';
import s from './way.module.css';

// Section colors come from the live palette: status and pin colors, nothing new.
const SEC_COLOR: Record<Section, string> = {
  today: P.good,
  day: P.good,
  calendar: P.good,
  canvass: P.sun,
  dialer: P.pinBlue,
  deals: P.pinViolet,
  campaigns: P.pinViolet,
  team: P.subtle,
};
const SEC_WORD: Record<Section, string> = {
  today: 'Today',
  canvass: 'Doors',
  dialer: 'Calls',
  day: 'Day',
  calendar: 'Visits',
  deals: 'Deals',
  campaigns: 'Areas',
  team: 'Team',
};
const SOURCE_COLOR: Record<Lead['source'], string> = { door: P.sun, web: P.pinBlue, referral: P.pinViolet };

const HELP: Record<Section, string> = {
  today: 'Tap any number or underlined item to open it.',
  canvass: 'Shapes match results: dot not home, circle talked, square set, star sold, diamond do not knock. Tap a result in the strip to hide it. Set, Sold and Do not knock need a hold.',
  dialer: 'Tap the number to call and again to hang up. Tap the script to move on. The left bar is where the lead came from: yellow door, blue web, violet referral.',
  day: 'Each cell is an hour. Fill is doors, a dot is a set.',
  calendar: 'Tap an open visit, then a closer column to hand it over.',
  deals: 'Days is time in the current stage. Red means stuck.',
  campaigns: 'Each area is sized by spend. Cost per sale sits in the corner.',
  team: 'The thick bar is sets against the leader, the thin line is doors. Cells are hours; fill is doors, a green square is a set.',
};

// Sign-shaped result marker.
function Sign({ r, size = 18, color }: { r: Result | CallResult | null; size?: number; color?: string }) {
  const c = color ?? (r && r in RESULT_COLOR ? RESULT_COLOR[r as Result] : P.subtle);
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden className={s.sign}>
      {(r === 'nh' || r === 'na' || r === 'vm') && <circle cx={10} cy={10} r={4.5} fill={c} />}
      {(r === 'talk' || r === 'cb') && <circle cx={10} cy={10} r={7.5} fill={c} />}
      {(r === 'set' || r === 'bk') && <rect x={3} y={3} width={14} height={14} fill={c} />}
      {r === 'sold' && <path d="M10 1.5l2.5 5.3 5.8.7-4.3 4 1.2 5.8L10 14.4l-5.2 2.9 1.2-5.8-4.3-4 5.8-.7z" fill={c} />}
      {(r === 'dnk' || r === 'dnc' || r === 'bad' || r === 'ni') && <path d="M10 1.5L18.5 10 10 18.5 1.5 10z" fill={c} />}
      {r === null && <rect x={4} y={4} width={12} height={12} fill="none" stroke={c} strokeWidth={2} />}
    </svg>
  );
}

function Help({ m, onColor = false }: { m: Mock; onColor?: boolean }) {
  return (
    <span className={s.helpWrap}>
      <button className={s.help} data-on-color={onColor ? '1' : '0'} aria-expanded={m.help} aria-label="What am I looking at" onClick={(e) => { e.stopPropagation(); m.setHelp(!m.help); }}>?</button>
      {m.help && <span className={s.helpPop} role="note">{HELP[m.section]}</span>}
    </span>
  );
}

// Result blocks: big, colored and shape-coded. Hold ones fill left to right.
function Blocks<T extends string>({ items, onCommit, colorOf }: { items: { id: T; code: string; label: string; hold: boolean }[]; onCommit: (id: T) => void; colorOf: (id: T) => string }) {
  const { holding, progress, bind } = useHold((k) => onCommit(k as T));
  return (
    <div className={s.blocks} style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((r) => (
        <button key={r.id} className={s.block} {...bind(r.id, r.hold)} title={r.hold ? `${r.label}, hold` : r.label} aria-label={r.label}>
          <Sign r={r.id as Result} size={22} color={P.ink} />
          <span className={s.blockCode}>{r.code}</span>
          <span className={s.blockBg} style={{ background: colorOf(r.id) }} />
          {r.hold && <span className={s.blockFill} style={{ transform: `scaleX(${holding === r.id ? progress : 0})` }} />}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Canvass

function DoorSlab({ m, d }: { m: Mock; d: Door }) {
  const addr = `${d.num} ${d.street}`;
  return (
    <section className={s.slab} style={{ background: SEC_COLOR.canvass }} aria-label={addr}>
      <div className={s.slabTop}>
        <button className={s.slabAddr} data-addr onClick={(e) => m.openMaps(e, addr, d.lat, d.lng)}>
          <span className={s.slabNum}>{d.num}</span> {d.street.split(' ')[0]}
        </button>
        <button className={s.slabClose} onClick={() => m.setSelectedId(null)} aria-label="Close">
          <svg viewBox="0 0 12 12" width={14} height={14}><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth={2} /></svg>
        </button>
      </div>
      <div className={s.slabSub}>
        {d.owner}<span>${d.bill}/mo</span>{d.attempts > 0 && <span>{d.attempts}x</span>}
      </div>
      <Blocks items={RESULTS} onCommit={(r) => m.logDoor(d.id, r)} colorOf={(r) => RESULT_COLOR[r]} />
    </section>
  );
}

function Canvass({ m, desk }: { m: Mock; desk: boolean }) {
  const focus = m.selected ?? m.nextDoor;
  const cx = Math.max(220, Math.min(780, focus?.x ?? 500));
  return (
    <div className={s.canvass}>
      <div className={s.mapWrap}>
        <svg className={s.map} viewBox={desk ? '40 90 920 820' : '0 0 440 640'} preserveAspectRatio="xMidYMid slice">
          <g className={s.pan} style={desk ? undefined : { transform: `translate(${220 - cx}px, -190px)` }}>
            <BaseMap block={P.surface} road={P.ink} roadMajor={P.ink} park={P.surfaceSub} water={P.surfaceHi} label={P.muted} labelFont="var(--f-barlow)" roadWidth={24} />
            {m.doors.map((d) => {
              const hid = !!d.result && m.hidden.has(d.result);
              const sel = m.selectedId === d.id;
              return (
                <g key={d.id} data-door={d.id} transform={`translate(${d.x - 11} ${d.y - 11})`} onClick={() => m.setSelectedId(d.id)} style={{ cursor: 'pointer' }} opacity={hid ? 0.1 : d.street === 'Ash St' ? 0.45 : 1}>
                  <rect x={-6} y={-6} width={34} height={34} fill="transparent" />
                  {sel && <rect x={-5} y={-5} width={32} height={32} fill={P.sun} />}
                  <Sign r={d.result} size={22} color={sel ? P.ink : undefined} />
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      <div className={s.canvassSide}>
        <div className={s.legend}>
          {RESULTS.map((r) => (
            <button key={r.id} className={s.legSeg} data-off={m.hidden.has(r.id) ? '1' : '0'} onClick={() => m.toggleLayer(r.id)} aria-pressed={!m.hidden.has(r.id)} title={r.label}>
              <Sign r={r.id} size={16} />
              <span>{m.counts[r.id]}</span>
            </button>
          ))}
        </div>
        <div className={s.ticks}>
          {m.street.map((d) => (
            <button key={d.id} className={s.tk} data-sel={m.selectedId === d.id ? '1' : '0'} style={{ background: d.result ? RESULT_COLOR[d.result] : undefined }} onClick={() => m.setSelectedId(d.id)} aria-label={`${d.num}`} />
          ))}
        </div>
        <ol className={s.upNext}>
          {m.street.filter((d) => !d.result && d.id !== m.selectedId).slice(0, 9).map((d) => (
            <li key={d.id}>
              <button onClick={() => m.setSelectedId(d.id)}>
                <b>{d.num}</b>
                <span>{d.owner}</span>
                <em>${d.bill}</em>
              </button>
            </li>
          ))}
        </ol>
        {m.selected ? (
          <DoorSlab m={m} d={m.selected} />
        ) : (
          m.nextDoor && (
            <button className={s.nextSlab} onClick={() => m.setSelectedId(m.nextDoor!.id)}>
              <span className={s.nextNum}>{m.nextDoor.num}</span>
              <span className={s.nextSt}>{m.nextDoor.street.split(' ')[0]}</span>
              <span className={s.nextOwner}>{m.nextDoor.owner}</span>
            </button>
          )
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialer

const CALL_COLOR: Record<CallResult, string> = { na: P.muted, vm: P.subtle, cb: P.watch, ni: P.pinOrange, bk: P.good, bad: P.behind, dnc: P.behind };

function Dialer({ m, desk }: { m: Mock; desk: boolean }) {
  const { lead, call } = m;
  const live = call !== 'idle';
  return (
    <div className={s.dialer} data-live={live ? '1' : '0'}>
      {lead && (
        <section className={s.callSlab} style={{ background: SEC_COLOR.dialer }} data-state={call}>
          <div className={s.callName}>{lead.name}</div>
          <button className={s.callAddr} data-addr onClick={(e) => { const g = geoForId(lead.id); m.openMaps(e, `${lead.address}, ${lead.town}`, g.lat, g.lng); }}>
            {lead.address}, {lead.town}
          </button>
          <div className={s.callFacts}><b>${lead.bill}</b>/mo<span>{lead.utility}</span>
            <span className={s.hist}>{lead.history.map((h, i) => <Sign key={i} r={h} size={12} color={h ? P.ink : 'rgba(13,16,35,0.35)'} />)}</span>
          </div>
          {live && <div className={s.callTimer}>{call === 'ringing' ? 'Ringing' : fmtSecs(m.secs)}</div>}
          <button
            data-dial
            className={s.callNumber}
            data-state={call}
            onClick={() => (call === 'idle' ? m.dial() : call === 'wrap' ? undefined : m.hangUp())}
            aria-label={call === 'idle' ? `Call ${lead.phone}` : 'Hang up'}
          >
            <span className={s.callIcon} aria-hidden>
              {call === 'idle' ? (
                <svg viewBox="0 0 20 20" width={22} height={22}><path d="M4 3h4l1.5 4-2.5 1.5a9 9 0 0 0 4.5 4.5L13 10.5l4 1.5v4h-2A13 13 0 0 1 2 5V3z" fill="currentColor" /></svg>
              ) : (
                <svg viewBox="0 0 20 20" width={22} height={22}><rect x={4} y={4} width={12} height={12} fill="currentColor" /></svg>
              )}
            </span>
            {lead.phone}
          </button>
          {call === 'live' && (
            <button className={s.script} onClick={m.nextStep}>
              <span className={s.stepTop}>
                <span className={s.stepN}>{String(m.step + 1).padStart(2, '0')}/{String(SCRIPT.length).padStart(2, '0')}</span>
                <span className={s.stepRule}><span style={{ width: `${((m.step + 1) / SCRIPT.length) * 100}%` }} /></span>
              </span>
              <span className={s.stepLine}>{SCRIPT[m.step]}</span>
            </button>
          )}
          {call === 'wrap' && <Blocks items={CALL_RESULTS} onCommit={(r) => m.logCall(r)} colorOf={(r) => CALL_COLOR[r]} />}
        </section>
      )}
      {(!live || desk) && (
        <ol className={s.queue}>
          {m.queue.map((l, i) => (
            <li key={l.id}>
              <button className={s.qRow} data-active={i === m.activeIdx ? '1' : '0'} onClick={() => call === 'idle' && m.setActiveIdx(i)} style={{ borderLeftColor: SOURCE_COLOR[l.source] }}>
                <span className={s.qDue}>{l.due}</span>
                <span className={s.qName}>{l.name}<small>{l.town}</small></span>
                <span className={s.qBill}>${l.bill}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function HourStrip({ hours, sets, color = P.subtle }: { hours: number[]; sets: number[]; color?: string }) {
  return (
    <span className={s.hours}>
      {hours.map((h, i) => (
        <span key={i} className={s.hour} data-now={i === 6 ? '1' : '0'}>
          {h > 0 && <span style={{ height: `${Math.min(1, h / 15) * 100}%`, background: color }} />}
          {sets.includes(i) && <i />}
        </span>
      ))}
    </span>
  );
}

function Team() {
  const ranked = [...REPS].sort((a, b) => b.setHours.length - a.setHours.length || repDoors(b) - repDoors(a));
  const top = ranked[0].setHours.length;
  const topDoors = Math.max(...REPS.map(repDoors));
  return (
    <div className={s.pageBody}>
      <ol className={s.team}>
        {ranked.map((r) => (
          <li key={r.id} className={s.rep}>
            <div className={s.repTop}>
              <span className={s.repName}>{r.name}</span>
              <span className={s.repSets}>{r.setHours.length}</span>
            </div>
            <div className={s.repBar}><span style={{ width: `${(r.setHours.length / top) * 100}%` }} /><em style={{ width: `${(repDoors(r) / topDoors) * 100}%` }} /></div>
            <HourStrip hours={r.hours} sets={r.setHours} />
          </li>
        ))}
      </ol>
      <div className={s.hourLabels}>{HOUR_LABELS.map((h) => <span key={h}>{h}</span>)}</div>
    </div>
  );
}

function Campaigns() {
  const [cid, setCid] = useState(CAMPAIGNS[0].id);
  const c = CAMPAIGNS.find((x) => x.id === cid)!;
  return (
    <div className={s.pageBody}>
      <div className={s.fields}>
        {[...CAMPAIGNS].sort((a, b) => b.spend - a.spend).map((x) => (
          <button key={x.id} className={s.field} data-on={x.id === cid ? '1' : '0'} style={{ flexGrow: x.spend }} onClick={() => setCid(x.id)}>
            <span className={s.fieldCost}>{money(costPerSale(x))}</span>
            <span className={s.fieldName}>{x.name}</span>
            <span className={s.fieldSpend}>{money(x.spend)}</span>
          </button>
        ))}
      </div>
      <div className={s.funnel}>
        {FUNNEL.map((f) => (
          <div key={f.key} className={s.fRow}>
            <span className={s.fN}>{c[f.key]}</span>
            <span className={s.fBar}><span style={{ width: `${Math.max(0.6, (c[f.key] / c.knocked) * 100)}%` }} /></span>
            <span className={s.fL}>{f.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Today({ m }: { m: Mock }) {
  const doors = repDoors(REPS[0]);
  return (
    <div className={s.today}>
      <div className={s.pageBodyStatic}>
        <div className={s.bigThree}>
          <button onClick={() => m.setSection('canvass')}><b>{doors}</b><span>doors</span></button>
          <button onClick={() => m.setSection('calendar')}><b>3</b><span>visits</span></button>
          <button onClick={() => m.setSection('dialer')}><b>{ME.callbacks}</b><span>callbacks</span></button>
        </div>
        <p className={s.sentence}>
          <button className={s.tok} onClick={() => m.setSection('canvass')}>{ME.goal - doors} doors</button> to goal.
        </p>
        <HourStrip hours={REPS[0].hours} sets={REPS[0].setHours} color={P.good} />
        <div className={s.hourLabels}>{HOUR_LABELS.map((h) => <span key={h}>{h}</span>)}</div>
        <ol className={s.queue} style={{ marginTop: 24 }}>
          {m.queue.slice(0, ME.callbacks).map((l) => (
            <li key={l.id}>
              <button className={s.qRow} onClick={() => m.setSection('dialer')} style={{ borderLeftColor: SOURCE_COLOR[l.source] }}>
                <span className={s.qDue}>{l.due}</span>
                <span className={s.qName}>{l.name}<small>{l.town}</small></span>
                <span className={s.qBill}>${l.bill}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <section className={s.visitSlab} style={{ background: SEC_COLOR.today }}>
        <span className={s.visitTime}>{ME.next.time}</span>
        <span className={s.visitName}>{ME.next.name}</span>
        <button className={s.slabAddr} data-addr onClick={(e) => { const g = geoForId('a1'); m.openMaps(e, ME.next.address, g.lat, g.lng); }}>{ME.next.address}</button>
      </section>
    </div>
  );
}

function Day({ m }: { m: Mock }) {
  const me = REPS[0];
  const log = m.doors.filter((d) => d.today && d.result).sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1)).slice(0, 12);
  return (
    <div className={s.pageBody}>
      <HourStrip hours={me.hours} sets={me.setHours} color={P.good} />
      <div className={s.hourLabels}>{HOUR_LABELS.map((h) => <span key={h}>{h}</span>)}</div>
      <ol className={s.log}>
        {log.map((d) => (
          <li key={d.id}>
            <Sign r={d.result} size={16} />
            <button data-addr onClick={(e) => m.openMaps(e, `${d.num} ${d.street}`, d.lat, d.lng)}>{d.num} {d.street}</button>
            <span>{d.lastAt}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Deals({ m }: { m: Mock }) {
  const [stage, setStage] = useState<string>('permit');
  return (
    <div className={s.pageBody}>
      <div className={s.stages}>
        {STAGES.map((st) => (
          <button key={st.id} data-on={st.id === stage ? '1' : '0'} onClick={() => setStage(st.id)}>
            <b>{DEALS.filter((d) => d.stage === st.id).length}</b>
            <span>{st.label}</span>
          </button>
        ))}
      </div>
      <ol className={s.deals}>
        {DEALS.filter((d) => d.stage === stage).map((d) => (
          <li key={d.id} data-late={d.days > 20 ? '1' : '0'}>
            <span className={s.dDays}>{d.days}d</span>
            <span className={s.dName}>{d.name}
              <button data-addr onClick={(e) => { const g = geoForId(d.id); m.openMaps(e, d.address, g.lat, g.lng); }}>{d.address}</button>
            </span>
            <span className={s.dVal}>{d.value ? money(d.value) : ''}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const CLOSER_COLOR = [P.sun, P.pinBlue, P.pinViolet];

function Calendar({ m }: { m: Mock }) {
  const H0 = 10;
  const H1 = 20;
  const open = m.appts.filter((a) => !a.closer);
  return (
    <div className={s.pageBody}>
      {open.length > 0 && (
        <div className={s.openRow}>
          {open.map((a) => (
            <button key={a.id} data-picked={m.pickedAppt === a.id ? '1' : '0'} onClick={() => m.setPickedAppt(m.pickedAppt === a.id ? null : a.id)}>
              <b>{fmtHour(a.start)}</b> {a.name}
            </button>
          ))}
        </div>
      )}
      <div className={s.cal}>
        {CLOSERS.map((c, ci) => (
          <button key={c.id} className={s.calCol} data-target={m.pickedAppt ? '1' : '0'} onClick={() => m.assign(c.id)} style={{ borderTopColor: CLOSER_COLOR[ci] }}>
            <span className={s.calHead}>{c.name.split(' ')[0]}</span>
            {m.appts.filter((a) => a.closer === c.id).map((a) => (
              <span key={a.id} className={s.calAppt} style={{ top: `calc(40px + ${((a.start - H0) / (H1 - H0)) * 100}% * 0.9)`, background: CLOSER_COLOR[ci] }}>
                <b>{fmtHour(a.start)}</b> {a.name}
              </span>
            ))}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shell: a color band on phone, a color rail on desktop.

const ORDER: Section[] = SECTIONS.map((x) => x.id);

export default function Wayfinding() {
  const m = useMock('canvass');
  const desk = useIsDesktop();
  const [list, setList] = useState(false);
  const [wipe, setWipe] = useState<{ color: string; k: number } | null>(null);
  const x0 = useRef<number | null>(null);
  const color = SEC_COLOR[m.section];

  const go = (id: Section) => {
    if (id === m.section) { setList(false); return; }
    setWipe((w) => ({ color: SEC_COLOR[id], k: (w?.k ?? 0) + 1 }));
    m.setSection(id);
    m.setHelp(false);
    m.setSelectedId(null);
    setList(false);
  };
  const step = (d: number) => go(ORDER[(ORDER.indexOf(m.section) + d + ORDER.length) % ORDER.length]);

  const live: Record<Section, string> = {
    today: `${ME.next.time}`,
    canvass: `${m.streetDone}/${m.street.length}`,
    dialer: `${m.queue.length}`,
    day: `${repDoors(REPS[0])}`,
    calendar: `${m.appts.length}`,
    deals: `${DEALS.length}`,
    campaigns: `${CAMPAIGNS.reduce((a, c) => a + c.sold, 0)}`,
    team: `${REPS.reduce((a, r) => a + r.setHours.length, 0)}`,
  };

  let view: React.ReactNode = null;
  if (m.section === 'canvass') view = <Canvass m={m} desk={desk} />;
  if (m.section === 'dialer') view = <Dialer m={m} desk={desk} />;
  if (m.section === 'today') view = <Today m={m} />;
  if (m.section === 'day') view = <Day m={m} />;
  if (m.section === 'team') view = <Team />;
  if (m.section === 'campaigns') view = <Campaigns />;
  if (m.section === 'deals') view = <Deals m={m} />;
  if (m.section === 'calendar') view = <Calendar m={m} />;

  return (
    <div className={s.root} style={{ ['--sec' as string]: color }}>
      {desk ? (
        <nav className={s.rail}>
          <span className={s.railBrand}>Plot</span>
          {SECTIONS.map((x) => (
            <button key={x.id} data-nav={x.id} className={s.railItem} data-on={m.section === x.id ? '1' : '0'} onClick={() => go(x.id)} style={{ ['--c' as string]: SEC_COLOR[x.id] }}>
              <span className={s.railSwatch} />
              <span className={s.railLabel}>{x.label}</span>
            </button>
          ))}
        </nav>
      ) : null}
      <div className={s.body}>
        <header
          className={s.band}
          onPointerDown={(e) => { x0.current = e.clientX; }}
          onPointerUp={(e) => {
            if (x0.current == null) return;
            const dx = e.clientX - x0.current;
            x0.current = null;
            if (!desk && Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
          }}
        >
          {wipe && <span key={wipe.k} className={s.wipe} style={{ background: wipe.color }} />}
          <button className={s.bandName} onClick={() => !desk && setList(!list)} aria-expanded={list} data-nav={desk ? undefined : 'more'}>
            {SEC_WORD[m.section]}
          </button>
          <span className={s.bandLive}>{live[m.section]}</span>
          <Help m={m} onColor />
        </header>
        <main className={s.main}>{view}</main>
      </div>
      {list && !desk && (
        <div className={s.secList}>
          {SECTIONS.map((x) => (
            <button key={x.id} data-nav={x.id} style={{ background: SEC_COLOR[x.id] }} data-on={m.section === x.id ? '1' : '0'} onClick={() => go(x.id)}>
              <span>{SEC_WORD[x.id]}</span>
              <b>{live[x.id]}</b>
            </button>
          ))}
        </div>
      )}
      <MapsChooser target={m.maps} onClose={() => m.setMaps(null)} />
    </div>
  );
}
