'use client';

// Field Desk / Canvass
// Schematic street map of one neighborhood. Pins take the color of the last
// door result. Tap a home to log a knock, capture contact info, or book a visit
// from the door. Undo removes your last knock. Door results are editable by admins.

import { useMemo, useState } from 'react';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBButton, BBCard, BBChip, BBTable } from '../reporting/primitives';
import { newId, useField } from './FieldStore';
import BookVisitForm from './BookVisitForm';
import { Drawer, Empty, Label, Muted, Mono, SectionHeader, Segmented, Select, Toast, inputStyle, useToast } from './ui';
import { CANVASS_STREETS, DOOR_SETTERS, HOMES, dayKey, nameOf } from '../../../lib/sales-ops/field/mock-data';
import { timeOf } from '../../../lib/sales-ops/field/labels';
import type { DoorAction, DoorStatus, Home, Knock } from '../../../lib/sales-ops/field/types';
import { useIsNarrow } from '../useBreakpoint';

const LOT_W = 92;
const LOT_H = 56;
const STREET_H = 26;
const PAD_X = 34;
const BAND_H = LOT_H * 2 + STREET_H + 22;
const MAP_W = PAD_X * 2 + LOT_W * 9;
const MAP_H = BAND_H * CANVASS_STREETS.length;

const PALETTE = ['#8A94A6', '#E8A317', '#C62828', '#2e9bd6', '#2E7D32', '#6D7F99', '#B45309', '#0B1220', '#00897B', '#C2185B', '#0056B8', '#7B4F00'];

const ACTION_LABEL: Record<DoorAction, string> = {
  none: 'Just log it',
  capture: 'Ask for name and phone',
  book: 'Book a visit',
  block: 'Never knock again',
};

export default function CanvassView() {
  const { state, update, today } = useField();
  const narrow = useIsNarrow();
  const [rep, setRep] = useState(DOOR_SETTERS[0].id);
  const [homeId, setHomeId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [street, setStreet] = useState(0);
  const [toast, showToast] = useToast();

  const statusById = useMemo(() => new Map(state.doorStatuses.map(s => [s.id, s])), [state.doorStatuses]);

  // Latest knock per home, and how many times each home was knocked.
  const latest = useMemo(() => {
    const m = new Map<string, Knock>();
    const n = new Map<string, number>();
    for (const k of [...state.knocks].sort((a, b) => a.at.localeCompare(b.at))) {
      m.set(k.homeId, k);
      n.set(k.homeId, (n.get(k.homeId) ?? 0) + 1);
    }
    return { m, n };
  }, [state.knocks]);

  function pinFor(h: Home) {
    const k = latest.m.get(h.id);
    return { color: k ? statusById.get(k.statusId)?.color ?? '#FFFFFF' : null, count: latest.n.get(h.id) ?? 0 };
  }

  const tKey = dayKey(today);
  const todayKnocks = state.knocks.filter(k => dayKey(new Date(k.at)) === tKey);

  const perRep = DOOR_SETTERS.map(u => {
    const ks = todayKnocks.filter(k => k.repId === u.id);
    return {
      u,
      doors: ks.length,
      contacts: ks.filter(k => statusById.get(k.statusId)?.countsAsContact).length,
      booked: ks.filter(k => statusById.get(k.statusId)?.action === 'book').length,
    };
  }).sort((a, b) => b.doors - a.doors);

  const myLast = [...state.knocks].filter(k => k.repId === rep && k.id.startsWith('kn-')).sort((a, b) => b.at.localeCompare(a.at))[0];

  function undo() {
    if (!myLast) return;
    update(s => ({
      ...s,
      knocks: s.knocks.filter(k => k.id !== myLast.id),
      appointments: myLast.apptId ? s.appointments.filter(a => a.id !== myLast.apptId) : s.appointments,
    }));
    showToast(`Removed ${statusById.get(myLast.statusId)?.label ?? 'knock'} at ${HOMES.find(h => h.id === myLast.homeId)?.number ?? ''}`);
  }

  const knocked = new Set(state.knocks.map(k => k.homeId)).size;
  const home = homeId ? HOMES.find(h => h.id === homeId) ?? null : null;

  return (
    <div>
      <SectionHeader
        label="Canvass"
        sub={`Gilbert south · ${knocked} of ${HOMES.length} homes knocked in this area`}
        right={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Muted>Knocking as</Muted>
            <Select ariaLabel="Knocking as" value={rep} onChange={setRep} options={DOOR_SETTERS.filter(u => u.status === 'active').map(u => ({ id: u.id, label: u.name }))} />
            <BBButton variant="ghost" small onClick={undo} disabled={!myLast}>Undo last knock</BBButton>
          </div>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1fr) 300px', gap: 16, alignItems: 'start' }}>
        <BBCard title="Map" titleRight={<Muted>Tap a home</Muted>} noPad>
          {narrow ? (
            <div style={{ background: '#EEF1EA' }}>
              <div style={{ padding: '8px 10px 0' }}>
                <Segmented<string>
                  options={CANVASS_STREETS.map((st, i) => ({ id: String(i), label: st.replace(/ (Dr|Ln|Way|Ct)$/, '') }))}
                  value={String(street)}
                  onChange={v => setStreet(Number(v))}
                />
              </div>
              <StreetStrip row={street} pin={pinFor} selected={homeId} onPick={setHomeId} />
            </div>
          ) : (
          <div style={{ background: '#EEF1EA', overflowX: 'auto' }}>
            <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label="Neighborhood map">
              {CANVASS_STREETS.map((street, row) => {
                const y0 = row * BAND_H + 10;
                const sy = y0 + LOT_H;
                return (
                  <g key={street}>
                    <rect x={0} y={sy} width={MAP_W} height={STREET_H} fill="#D9DEE7" />
                    <line x1={0} x2={MAP_W} y1={sy + STREET_H / 2} y2={sy + STREET_H / 2} stroke="#FFFFFF" strokeWidth={1.5} strokeDasharray="10 8" />
                    <text x={10} y={sy + STREET_H / 2 + 4} fontSize={11} fontFamily={BIGBOARD.fontSans} fill={BIGBOARD.inkBody} fontWeight={700}>{street}</text>
                  </g>
                );
              })}
              {HOMES.map(h => {
                const y0 = h.row * BAND_H + 10;
                const x = PAD_X + h.slot * LOT_W;
                const y = h.side === 0 ? y0 : y0 + LOT_H + STREET_H;
                const k = latest.m.get(h.id);
                const st = k ? statusById.get(k.statusId) : undefined;
                const color = st?.color ?? '#FFFFFF';
                const sel = h.id === homeId;
                const count = latest.n.get(h.id) ?? 0;
                const cx = x + LOT_W / 2;
                const cy = h.side === 0 ? y + LOT_H / 2 - 2 : y + LOT_H / 2 + 2;
                return (
                  <g key={h.id} onClick={() => setHomeId(h.id)} style={{ cursor: 'pointer' }}>
                    <rect x={x + 4} y={y + 4} width={LOT_W - 8} height={LOT_H - 8} rx={4} fill="#FFFFFF" stroke={sel ? BIGBOARD.accent : BIGBOARD.lineHi} strokeWidth={sel ? 2.5 : 1} />
                    <circle cx={cx} cy={cy} r={12} fill={color} stroke={k ? 'rgba(0,0,0,0.15)' : BIGBOARD.inkMuted} strokeWidth={k ? 1 : 1.5} strokeDasharray={k ? undefined : '3 3'} />
                    {count > 1 && <text x={cx} y={cy + 4} textAnchor="middle" fontSize={11} fontFamily={BIGBOARD.fontMono} fontWeight={700} fill="#FFFFFF">{count}</text>}
                    <text x={x + 10} y={h.side === 0 ? y + 16 : y + LOT_H - 9} fontSize={10} fontFamily={BIGBOARD.fontMono} fill={BIGBOARD.inkSubtle}>{h.number}</text>
                  </g>
                );
              })}
            </svg>
          </div>
          )}
          <div style={{ padding: '10px 14px', display: 'flex', gap: 12, flexWrap: 'wrap', borderTop: `1px solid ${BIGBOARD.line}` }}>
            <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 12, color: BIGBOARD.inkBody }}>
              <span style={{ width: 11, height: 11, borderRadius: 999, border: `1.5px dashed ${BIGBOARD.inkMuted}` }} />Not knocked
            </span>
            {state.doorStatuses.filter(s => s.visible).map(s => (
              <span key={s.id} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 12, color: BIGBOARD.inkBody }}>
                <span style={{ width: 11, height: 11, borderRadius: 999, background: s.color }} />{s.label}
              </span>
            ))}
          </div>
        </BBCard>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <BBCard title="Knocks today" titleRight={<Mono style={{ fontSize: 13 }}>{todayKnocks.length}</Mono>} noPad>
            <BBTable
              compact
              headers={[{ label: 'Rep', align: 'left' }, { label: 'Doors', mono: true }, { label: 'Talked', mono: true }, { label: 'Booked', mono: true }]}
              rows={perRep.map(r => ({
                cells: [
                  <span key="n" style={{ fontWeight: r.u.id === rep ? 700 : 400 }}>{r.u.name}</span>,
                  r.doors, r.contacts, r.booked,
                ],
              }))}
            />
          </BBCard>
          <BBCard title="Door results" titleRight={<BBButton small variant="ghost" onClick={() => setEditing(true)}>Edit list</BBButton>}>
            <div style={{ fontSize: 13, color: BIGBOARD.inkBody, lineHeight: 1.5 }}>
              The buttons a rep sees at the door. Admins set the name, pin color and what each one does. Changes show up on every phone right away.
            </div>
          </BBCard>
        </div>
      </div>

      {home && (
        <HomeDrawer
          home={home}
          rep={rep}
          knocks={state.knocks.filter(k => k.homeId === home.id).sort((a, b) => b.at.localeCompare(a.at))}
          statuses={state.doorStatuses}
          onClose={() => setHomeId(null)}
          onLogged={msg => { showToast(msg); setHomeId(null); }}
        />
      )}
      {editing && <StatusEditor onClose={() => setEditing(false)} />}
      <Toast text={toast} />
    </div>
  );
}

// Phone layout: one street at a time, running top to bottom, with big tap targets.
function StreetStrip({
  row, pin, selected, onPick,
}: {
  row: number;
  pin: (h: Home) => { color: string | null; count: number };
  selected: string | null;
  onPick: (id: string) => void;
}) {
  const W = 360;
  const ROAD = 34;
  const LW = (W - ROAD - 16) / 2;
  const LH = 58;
  const homes = HOMES.filter(h => h.row === row);
  const H = LH * 9 + 16;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ display: 'block', width: '100%', height: 'auto' }} role="img" aria-label={`${CANVASS_STREETS[row]} homes`}>
      <rect x={8 + LW} y={0} width={ROAD} height={H} fill="#D9DEE7" />
      <line x1={8 + LW + ROAD / 2} x2={8 + LW + ROAD / 2} y1={0} y2={H} stroke="#fff" strokeWidth={1.5} strokeDasharray="10 8" />
      {homes.map(h => {
        const x = h.side === 0 ? 8 : 8 + LW + ROAD;
        const y = 8 + h.slot * LH;
        const p = pin(h);
        const sel = selected === h.id;
        const cx = h.side === 0 ? x + LW - 26 : x + 26;
        return (
          <g key={h.id} onClick={() => onPick(h.id)} style={{ cursor: 'pointer' }}>
            <rect x={x + 3} y={y + 3} width={LW - 6} height={LH - 6} rx={5} fill="#fff" stroke={sel ? BIGBOARD.accent : BIGBOARD.lineHi} strokeWidth={sel ? 2.5 : 1} />
            <circle cx={cx} cy={y + LH / 2} r={13} fill={p.color ?? '#fff'} stroke={p.color ? 'rgba(0,0,0,0.15)' : BIGBOARD.inkMuted} strokeWidth={1.5} strokeDasharray={p.color ? undefined : '3 3'} />
            {p.count > 1 && <text x={cx} y={y + LH / 2 + 4} textAnchor="middle" fontSize={11} fontFamily={BIGBOARD.fontMono} fontWeight={700} fill="#fff">{p.count}</text>}
            <text x={h.side === 0 ? x + 12 : x + LW - 12} textAnchor={h.side === 0 ? 'start' : 'end'} y={y + LH / 2 + 5} fontSize={15} fontFamily={BIGBOARD.fontMono} fill={BIGBOARD.ink} fontWeight={700}>{h.number}</text>
          </g>
        );
      })}
    </svg>
  );
}

function HomeDrawer({
  home, rep, knocks, statuses, onClose, onLogged,
}: {
  home: Home;
  rep: string;
  knocks: Knock[];
  statuses: DoorStatus[];
  onClose: () => void;
  onLogged: (msg: string) => void;
}) {
  const { update, state } = useField();
  const [pending, setPending] = useState<DoorStatus | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const statusById = new Map(statuses.map(s => [s.id, s]));
  const blocked = knocks.some(k => statusById.get(k.statusId)?.action === 'block');
  const captured = knocks.find(k => k.contactName);

  function log(st: DoorStatus, extra: Partial<Knock> = {}) {
    const knock: Knock = { id: newId('kn'), homeId: home.id, statusId: st.id, repId: rep, at: new Date().toISOString(), ...extra };
    update(s => ({ ...s, knocks: [...s.knocks, knock] }));
    onLogged(`${st.label} logged at ${home.number} ${home.street}`);
  }

  function tap(st: DoorStatus) {
    if (st.action === 'none') log(st);
    else setPending(st);
  }

  const address = `${home.number} ${home.street}`;

  return (
    <Drawer title={address} sub={`${home.city}, AZ ${home.zip} · ${knocks.length} knock${knocks.length === 1 ? '' : 's'}`} onClose={onClose}>
      {blocked && (
        <div style={{ background: BIGBOARD.chipBg.bad, color: BIGBOARD.chipText.bad, padding: '8px 12px', borderRadius: BIGBOARD.radius, fontSize: 13, marginBottom: 12 }}>
          This home is marked do not knock. Leave it alone.
        </div>
      )}
      {home.hasSolar && <div style={{ marginBottom: 10 }}><BBChip variant="warn">Panels seen on roof</BBChip></div>}

      {!pending && (
        <>
          <Label>What happened at the door</Label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginBottom: 18 }}>
            {statuses.filter(s => s.visible).map(s => (
              <button
                key={s.id}
                type="button"
                disabled={blocked}
                onClick={() => tap(s)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '12px 10px', minHeight: 48,
                  border: `1px solid ${BIGBOARD.lineHi}`, borderLeft: `5px solid ${s.color}`, borderRadius: BIGBOARD.radius,
                  background: BIGBOARD.surface, color: BIGBOARD.ink, fontFamily: BIGBOARD.fontSans, fontSize: 14, fontWeight: 600,
                  textAlign: 'left', cursor: blocked ? 'not-allowed' : 'pointer', opacity: blocked ? 0.5 : 1,
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        </>
      )}

      {pending?.action === 'capture' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
          <div style={{ fontWeight: 700 }}>{pending.label}</div>
          <div><Label>Name</Label><input value={name} onChange={e => setName(e.target.value)} style={inputStyle} placeholder="Homeowner name" /></div>
          <div><Label>Phone</Label><input value={phone} onChange={e => setPhone(e.target.value)} style={inputStyle} inputMode="tel" placeholder="(480) 555-0100" /></div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <BBButton variant="ghost" onClick={() => setPending(null)}>Back</BBButton>
            <BBButton disabled={!name.trim()} onClick={() => log(pending, { contactName: name.trim(), contactPhone: phone.trim() })}>Save</BBButton>
          </div>
        </div>
      )}

      {pending?.action === 'block' && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 14, marginBottom: 12 }}>Mark this home so nobody on any team knocks it again?</div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <BBButton variant="ghost" onClick={() => setPending(null)}>Back</BBButton>
            <BBButton variant="destructive" onClick={() => log(pending)}>Mark do not knock</BBButton>
          </div>
        </div>
      )}

      {pending?.action === 'book' && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Book a visit from the door</div>
          <Muted>Tagged as a door set for {nameOf(rep)}.</Muted>
          <div style={{ height: 10 }} />
          <div><Label>Homeowner</Label><input value={name || captured?.contactName || home.ownerName} onChange={e => setName(e.target.value)} style={inputStyle} /></div>
          <div style={{ height: 10 }} />
          <BookVisitForm
            campaignId={home.campaignId}
            onCancel={() => setPending(null)}
            onBook={({ start, notes }) => {
              const apptId = newId('apn');
              update(s => ({
                ...s,
                appointments: [...s.appointments, {
                  id: apptId,
                  homeowner: (name || captured?.contactName || home.ownerName).trim(),
                  phone: captured?.contactPhone || '',
                  address: `${home.number} E ${home.street}`,
                  city: home.city,
                  zone: 'east',
                  campaignId: home.campaignId,
                  setterId: rep,
                  source: 'door',
                  closerId: null,
                  start,
                  createdAt: new Date().toISOString(),
                  state: 'open',
                  utility: 'SRP',
                  monthlyBill: 0,
                  hasBattery: false,
                  notes,
                }],
              }));
              log(pending, { apptId });
            }}
          />
        </div>
      )}

      <Label>History at this home</Label>
      {knocks.length === 0 ? <Empty>No one has knocked here yet.</Empty> : (
        <div style={{ border: `1px solid ${BIGBOARD.line}`, borderRadius: BIGBOARD.radius }}>
          {knocks.map(k => {
            const st = statusById.get(k.statusId);
            return (
              <div key={k.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px', borderBottom: `1px solid ${BIGBOARD.lineLight}`, fontSize: 13 }}>
                <span style={{ width: 10, height: 10, borderRadius: 999, background: st?.color ?? '#ccc', flexShrink: 0 }} />
                <span style={{ fontWeight: 600 }}>{st?.label ?? 'Removed result'}</span>
                {k.contactName && <Muted>{k.contactName}</Muted>}
                <span style={{ marginLeft: 'auto', color: BIGBOARD.inkSubtle, whiteSpace: 'nowrap' }}>{nameOf(k.repId).split(' ')[0]} · {timeOf(k.at)}</span>
              </div>
            );
          })}
        </div>
      )}
      <div style={{ marginTop: 14, fontSize: 12, color: BIGBOARD.inkSubtle }}>
        Owner on record: {home.ownerName}. {state.dnc.length} households are on the do-not-contact list company wide.
      </div>
    </Drawer>
  );
}

function StatusEditor({ onClose }: { onClose: () => void }) {
  const { state, update } = useField();
  const list = state.doorStatuses;

  function patch(id: string, p: Partial<DoorStatus>) {
    update(s => ({ ...s, doorStatuses: s.doorStatuses.map(d => d.id === id ? { ...d, ...p } : d) }));
  }
  function move(i: number, dir: -1 | 1) {
    update(s => {
      const arr = [...s.doorStatuses];
      const j = i + dir;
      if (j < 0 || j >= arr.length) return s;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { ...s, doorStatuses: arr };
    });
  }
  function add() {
    update(s => ({ ...s, doorStatuses: [...s.doorStatuses, { id: newId('ds'), label: 'New result', color: '#00897B', action: 'none', countsAsContact: true, visible: true }] }));
  }

  return (
    <Drawer title="Door results" sub="Order here is the order reps see." onClose={onClose} footer={<BBButton onClick={add}>Add a result</BBButton>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {list.map((d, i) => (
          <div key={d.id} style={{ border: `1px solid ${BIGBOARD.lineHi}`, borderLeft: `5px solid ${d.color}`, borderRadius: BIGBOARD.radius, padding: 10, opacity: d.visible ? 1 : 0.6 }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input aria-label="Name" value={d.label} onChange={e => patch(d.id, { label: e.target.value })} style={{ ...inputStyle, fontSize: 14, padding: '6px 8px' }} />
              <BBButton small variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">Up</BBButton>
              <BBButton small variant="ghost" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Move down">Down</BBButton>
            </div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', margin: '8px 0' }}>
              {PALETTE.map(c => (
                <button key={c} type="button" aria-label={`Color ${c}`} onClick={() => patch(d.id, { color: c })}
                  style={{ width: 22, height: 22, borderRadius: 999, background: c, border: d.color === c ? `2px solid ${BIGBOARD.ink}` : '2px solid transparent', outline: d.color === c ? '2px solid #fff' : 'none', outlineOffset: -4, cursor: 'pointer' }} />
              ))}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
              <Select ariaLabel="What it does" value={d.action} onChange={v => patch(d.id, { action: v })} options={(Object.keys(ACTION_LABEL) as DoorAction[]).map(a => ({ id: a, label: ACTION_LABEL[a] }))} style={{ fontSize: 13, padding: '4px 8px' }} />
              <label style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                <input type="checkbox" checked={d.countsAsContact} onChange={e => patch(d.id, { countsAsContact: e.target.checked })} /> Counts as talked
              </label>
              <label style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                <input type="checkbox" checked={d.visible} onChange={e => patch(d.id, { visible: e.target.checked })} /> Show to reps
              </label>
            </div>
          </div>
        ))}
      </div>
    </Drawer>
  );
}
