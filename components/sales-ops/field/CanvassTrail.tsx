'use client';

// Plot / Canvass: a rep's day
// For managers. Pick a rep and a day and see every door they logged that day
// in order, drawn on the map as one connected trail. Built only from logged
// knocks (where the home is and when the result was saved), not live GPS.

import { useMemo } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FCard } from './primitives';
import { Hint, Mono, Muted, Select } from './ui';
import { dayKey } from '../../../lib/sales-ops/field/mock-data';
import { timeOf } from '../../../lib/sales-ops/field/labels';
import { homeAddress } from '../../../lib/sales-ops/field/directions';
import type { DoorStatus, FieldState, Home, Knock } from '../../../lib/sales-ops/field/types';
import { isLive } from './CanvassRules';

export interface TrailPick { repId: string; day: string }
export interface TrailStop { k: Knock; h: Home }

export function trailStops(state: FieldState, pick: TrailPick): TrailStop[] {
  const homes = new Map(state.homes.map(h => [h.id, h]));
  return state.knocks
    .filter(k => isLive(k) && k.repId === pick.repId && dayKey(new Date(k.at)) === pick.day && homes.has(k.homeId))
    .sort((a, b) => a.at.localeCompare(b.at))
    .map(k => ({ k, h: homes.get(k.homeId)! }));
}

// Days this rep logged doors, newest first.
export function repDays(state: FieldState, repId: string): string[] {
  const s = new Set<string>();
  for (const k of state.knocks) if (isLive(k) && k.repId === repId) s.add(dayKey(new Date(k.at)));
  return [...s].sort().reverse();
}

function dayName(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function RepDayPanel({ state, pick, onPick, statusById, reps, onStop, onClose }: {
  state: FieldState;
  pick: TrailPick;
  onPick: (p: TrailPick) => void;
  statusById: Map<string, DoorStatus>;
  reps: Array<{ id: string; label: string }>;
  onStop: (s: TrailStop) => void;
  onClose: () => void;
}) {
  const stops = useMemo(() => trailStops(state, pick), [state, pick]);
  const days = useMemo(() => repDays(state, pick.repId), [state, pick.repId]);
  const dayOptions = (days.includes(pick.day) ? days : [pick.day, ...days]).map(d => ({ id: d, label: `${dayName(d)}${days.includes(d) ? '' : ' (no doors)'}` }));

  const first = stops[0];
  const last = stops[stops.length - 1];
  const hours = first && last ? (new Date(last.k.at).getTime() - new Date(first.k.at).getTime()) / 3_600_000 : 0;
  const perHour = stops.length > 1 && hours >= 0.1 ? (stops.length / hours).toFixed(1) : stops.length ? String(stops.length) : '0';
  const results = new Map<string, number>();
  for (const s of stops) results.set(s.k.statusId, (results.get(s.k.statusId) ?? 0) + 1);

  return (
    <FCard
      title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>Rep&apos;s day<Hint>Each dot is a door they logged, numbered in the order they saved it. The line joins them in time order. This comes from logged doors, not live location.</Hint></span>}
      titleRight={<button type="button" onClick={onClose} style={{ background: 'none', border: 0, color: FIELD.inkBody, fontSize: 13, textDecoration: 'underline', cursor: 'pointer', fontFamily: FIELD.fontSans }}>Done</button>}
      noPad
    >
      <div style={{ display: 'flex', gap: 8, padding: '10px 12px', flexWrap: 'wrap' }}>
        <Select ariaLabel="Rep" value={pick.repId} onChange={repId => onPick({ repId, day: repDays(state, repId)[0] ?? pick.day })} options={reps} style={{ fontSize: 13, padding: '5px 8px', flex: '1 1 140px' }} />
        <Select ariaLabel="Day" value={pick.day} onChange={day => onPick({ ...pick, day })} options={dayOptions} style={{ fontSize: 13, padding: '5px 8px', flex: '1 1 140px' }} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, padding: '0 12px 10px' }}>
        <Stat k="First door" v={first ? timeOf(first.k.at) : '--'} />
        <Stat k="Last door" v={last ? timeOf(last.k.at) : '--'} />
        <Stat k="Doors" v={String(stops.length)} />
        <Stat k="Per hour" v={perHour} />
      </div>
      {stops.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', padding: '0 12px 10px' }}>
          {[...results.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => {
            const st = statusById.get(id);
            return (
              <span key={id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: FIELD.inkBody }}>
                <span style={{ width: 8, height: 8, background: st?.color ?? FIELD.inkMuted }} />{st?.label ?? 'Removed result'} <Mono>{n}</Mono>
              </span>
            );
          })}
        </div>
      )}
      {stops.length === 0 ? <div style={{ padding: '0 12px 12px' }}><Muted>No doors logged that day.</Muted></div> : (
        <div style={{ maxHeight: 260, overflowY: 'auto', borderTop: `1px solid ${FIELD.line}` }}>
          {stops.map((s, i) => {
            const st = statusById.get(s.k.statusId);
            return (
              <button key={s.k.id} type="button" onClick={() => onStop(s)}
                style={{ width: '100%', display: 'grid', gridTemplateColumns: '22px 66px minmax(0, 1fr) auto', gap: 8, alignItems: 'baseline', padding: '7px 12px', background: 'none', border: 0, borderBottom: `1px solid ${FIELD.lineLight}`, color: FIELD.ink, fontFamily: FIELD.fontSans, fontSize: 13, textAlign: 'left', cursor: 'pointer' }}>
                <Mono style={{ color: FIELD.inkMuted }}>{i + 1}</Mono>
                <Mono style={{ color: FIELD.inkBody, fontSize: 12, whiteSpace: 'nowrap' }}>{timeOf(s.k.at)}</Mono>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{homeAddress(s.h)}</span>
                <span style={{ fontSize: 12, color: st?.color ?? FIELD.inkMuted, whiteSpace: 'nowrap' }}>{st?.label ?? 'Removed result'}</span>
              </button>
            );
          })}
        </div>
      )}
    </FCard>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <Mono style={{ fontSize: 16, color: FIELD.accent }}>{v}</Mono>
      <span style={{ fontSize: 11, color: FIELD.inkMuted, whiteSpace: 'nowrap' }}>{k}</span>
    </span>
  );
}
