'use client';

// Plot / Campaign map
// The campaign's shapes on the shared map, with every other campaign's shapes
// dimmed behind them. Adds a shape (tap corners), edits one (tap a corner to
// pick it, tap again to move it; tap off the corners to add one on the nearest
// side) and finds a place by ZIP, city or street. Homes inside the shapes are
// filled in: yellow when only this campaign has them, red when another
// campaign covers them too, teal when someone reached them this past year.
// Uses MapView through its props only.

import { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import MapView from './MapView';
import { Mono, Segmented, inputStyle } from './ui';
import { bounds, centroid, meters, type LngLat } from '../../../lib/sales-ops/field/geo';
import { DEMO_CENTER } from '../../../lib/sales-ops/field/demo-homes';
import type { Basemap, MapArea, MapFocus, MapPin, MapTap } from '../../../lib/sales-ops/field/map-provider';
import type { FieldState } from '../../../lib/sales-ops/field/types';
import { homesInRings, shapesOf, type Overlap, type Shape } from './CampaignRules';

export type EditMode = null | { kind: 'add'; pts: LngLat[] } | { kind: 'edit'; id: string; pts: LngLat[]; pick: number | null };

const OTHER_COLOR = '#8B91B5';
const SELF_COLOR = '#FAD646';
const REACHED_COLOR = '#2DD4BF';

function viewFor(rings: LngLat[][]): { center: LngLat; zoom: number } {
  const pts = rings.flat();
  const b = bounds(pts);
  if (!b) return { center: DEMO_CENTER, zoom: 15.5 };
  const [[w, s], [e, n]] = b;
  const span = Math.max(meters([w, s], [e, s]), meters([w, s], [w, n]), 50);
  const lat = (s + n) / 2;
  const z = Math.log2((156543 * Math.cos((lat * Math.PI) / 180) * 640) / (span * 1.5));
  return { center: centroid(pts), zoom: Math.max(9, Math.min(18, z)) };
}

// Distance in meters from p to the segment a-b, flat-earth at this scale.
function toSegment(p: LngLat, a: LngLat, b: LngLat): number {
  const k = Math.cos((p[1] * Math.PI) / 180);
  const ax = (a[0] - p[0]) * k, ay = a[1] - p[1], bx = (b[0] - p[0]) * k, by = b[1] - p[1];
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
  const x = ax + t * dx, y = ay + t * dy;
  return Math.sqrt(x * x + y * y) * 111_320;
}

// The shapes as they stand right now, counting an edit in progress.
export function liveRingsOf(shapes: Shape[], mode: EditMode): LngLat[][] {
  const rings = shapes.filter(s => !(mode?.kind === 'edit' && mode.id === s.id)).map(s => s.ring);
  if (mode && mode.pts.length >= 3) rings.push(mode.pts);
  return rings;
}

function tapPoint(t: MapTap): LngLat { return [t.lng, t.lat]; }

export function applyEditTap(mode: Extract<EditMode, { kind: 'edit' }>, p: LngLat): Extract<EditMode, { kind: 'edit' }> {
  const pts = mode.pts;
  if (mode.pick != null) {
    return { ...mode, pts: pts.map((c, i) => (i === mode.pick ? p : c)), pick: null };
  }
  const b = bounds(pts);
  const diag = b ? meters(b[0], b[1]) : 100;
  const near = Math.max(10, diag * 0.08);
  let best = -1, bestD = Infinity;
  pts.forEach((c, i) => { const d = meters(c, p); if (d < bestD) { bestD = d; best = i; } });
  if (best >= 0 && bestD <= near) return { ...mode, pick: best };
  // Off the corners: add a corner on the nearest side.
  let side = 0, sideD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = toSegment(p, pts[i], pts[(i + 1) % pts.length]);
    if (d < sideD) { sideD = d; side = i; }
  }
  const next = [...pts.slice(0, side + 1), p, ...pts.slice(side + 1)];
  return { ...mode, pts: next, pick: null };
}

interface Props {
  state: FieldState;
  selfId: string | null;
  shapes: Shape[];
  mode: EditMode;
  setMode: (m: EditMode) => void;
  overlap: Overlap;
  height: number | string;
}

export default function CampaignMap({ state, selfId, shapes, mode, setMode, overlap, height }: Props) {
  const [basemap, setBasemap] = useState<Basemap>('satellite');
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [q, setQ] = useState('');
  const [finding, setFinding] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [start] = useState(() => viewFor(shapes.map(s => s.ring)));

  const draftRing = mode?.pts ?? null;
  const liveRings = useMemo(() => liveRingsOf(shapes, mode), [shapes, mode]);

  const areas: MapArea[] = useMemo(() => {
    const out: MapArea[] = [];
    for (const c of state.campaigns) {
      if (c.id === selfId || c.status === 'done') continue;
      for (const s of shapesOf(c)) out.push({ id: `${c.id}:${s.id}`, label: c.name, ring: s.ring, color: OTHER_COLOR });
    }
    for (const s of shapes) {
      if (mode?.kind === 'edit' && mode.id === s.id) continue;
      out.push({ id: `self:${s.id}`, label: s.name, ring: s.ring, color: SELF_COLOR });
    }
    return out;
  }, [state.campaigns, selfId, shapes, mode]);

  const pins: MapPin[] = useMemo(() => {
    const inside = new Set(homesInRings(state.homes, liveRings).map(h => h.id));
    const out: MapPin[] = state.homes.map(h => ({
      id: h.id, lng: h.lng, lat: h.lat, count: 0, selected: false,
      color: !inside.has(h.id) ? null : overlap.sharedHomes.has(h.id) ? '#FF5E7A' : overlap.contactedHomes.has(h.id) ? REACHED_COLOR : SELF_COLOR,
    }));
    if (mode?.kind === 'edit' && mode.pick != null) {
      const c = mode.pts[mode.pick];
      out.push({ id: '__corner', lng: c[0], lat: c[1], count: 0, color: '#1a73e8', selected: true });
    }
    return out;
  }, [state.homes, liveRings, overlap, mode]);

  function onMapTap(t: MapTap) {
    if (!mode) return;
    const p = tapPoint(t);
    if (mode.kind === 'add') setMode({ ...mode, pts: [...mode.pts, p] });
    else setMode(applyEditTap(mode, p));
  }

  function onPinTap(id: string) {
    const h = state.homes.find(x => x.id === id);
    if (h) setNote(`${h.number} ${h.street}, ${h.city}`.trim());
  }

  function fit() {
    const b = bounds(liveRings.flat());
    if (b) setFocus({ key: Date.now(), lng: 0, lat: 0, bounds: b });
  }

  async function find() {
    const text = q.trim();
    if (!text) return;
    setFinding(true);
    setNote(null);
    try {
      // The geocode route answers map taps (lat and lng). Ask it for a place
      // by name first; if it can't, look through the homes Plot already has.
      try {
        const r = await fetch(`/api/sales-ops/field/geocode?q=${encodeURIComponent(text)}`);
        if (r.ok) {
          const j = await r.json() as { lat?: number; lng?: number; bounds?: [[number, number], [number, number]] };
          if (typeof j.lat === 'number' && typeof j.lng === 'number') {
            setFocus({ key: Date.now(), lng: j.lng, lat: j.lat, zoom: 15, bounds: j.bounds });
            return;
          }
        }
      } catch { /* fall through to the homes we have */ }
      const t = text.toLowerCase();
      const hits = state.homes.filter(h => /^\d{5}$/.test(t) ? h.zip === t : `${h.number} ${h.street}`.toLowerCase().includes(t) || h.city.toLowerCase() === t || h.street.toLowerCase().includes(t));
      if (!hits.length) { setNote(`No homes on the map match "${text}".`); return; }
      if (hits.length === 1) setFocus({ key: Date.now(), lng: hits[0].lng, lat: hits[0].lat, zoom: 18 });
      else setFocus({ key: Date.now(), lng: 0, lat: 0, bounds: bounds(hits.map(h => [h.lng, h.lat] as LngLat)) ?? undefined });
      setNote(`${hits.length} home${hits.length === 1 ? '' : 's'} found.`);
    } finally {
      setFinding(false);
    }
  }

  const bar: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' };

  return (
    <div style={{ border: `1px solid ${FIELD.lineHi}` }}>
      <div style={{ ...bar, padding: '8px 10px', borderBottom: `1px solid ${FIELD.lineHi}` }}>
        <form onSubmit={e => { e.preventDefault(); void find(); }} style={{ display: 'flex', gap: 6, flex: '1 1 220px', minWidth: 0 }}>
          <input aria-label="Find a place" value={q} onChange={e => setQ(e.target.value)} placeholder="ZIP, city or street" maxLength={120} style={{ ...inputStyle, borderRadius: 2, fontSize: 13, padding: '5px 9px' }} />
          <FButton small variant="ghost" type="submit" disabled={finding || !q.trim()} style={{ borderRadius: 2 }}>{finding ? 'Looking' : 'Find'}</FButton>
        </form>
        <Segmented<Basemap> options={[{ id: 'map', label: 'Map' }, { id: 'satellite', label: 'Satellite' }]} value={basemap} onChange={setBasemap} style={{ flexShrink: 0, overflow: 'visible' }} />
        <FButton small variant="ghost" onClick={fit} disabled={!liveRings.length} style={{ borderRadius: 2 }}>Fit shapes</FButton>
      </div>
      <div style={{ position: 'relative' }}>
        <MapView
          initialCenter={start.center}
          initialZoom={start.zoom}
          basemap={basemap}
          pins={pins}
          areas={areas}
          draft={draftRing}
          me={null}
          focus={focus}
          onPinTap={onPinTap}
          onMapTap={onMapTap}
          onDraftDrag={mode ? ring => setMode(mode.kind === 'edit' ? { ...mode, pts: ring, pick: null } : { ...mode, pts: ring }) : undefined}
          height={height}
        />
        {mode && (
          <div style={{ position: 'absolute', left: 10, right: 10, top: 10, background: FIELD.surface, borderLeft: `2px solid ${FIELD.accent}`, padding: '9px 12px', boxShadow: FIELD.shadowDrawer, fontSize: 13 }}>
            {mode.kind === 'add'
              ? <>Tap the map at each corner. <Mono>{mode.pts.length}</Mono> so far, 3 or more makes a shape. Drag any corner to adjust.</>
              : mode.pick != null
                ? <>Now tap where corner <Mono>{mode.pick + 1}</Mono> should go.</>
                : <>Drag a corner to move it, or drag the dot in the middle of a side to add a corner. <Mono>{mode.pts.length}</Mono> corners.</>}
          </div>
        )}
        {note && !mode && (
          <div role="status" style={{ position: 'absolute', left: 10, top: 10, maxWidth: 'calc(100% - 20px)', fontSize: 12, color: FIELD.ink, background: 'rgba(13,16,35,0.85)', padding: '5px 9px', display: 'flex', gap: 8, alignItems: 'center' }}>
            {note}
            <button type="button" aria-label="Dismiss" onClick={() => setNote(null)} style={{ background: 'none', border: 0, color: FIELD.inkMuted, cursor: 'pointer', fontSize: 14, padding: 0 }}>×</button>
          </div>
        )}
      </div>
      <div style={{ ...bar, padding: '7px 10px', fontSize: 11, color: FIELD.inkSubtle, borderTop: `1px solid ${FIELD.line}`, gap: 14 }}>
        <Key color={SELF_COLOR}>This campaign only</Key>
        <Key color="#FF5E7A">Also in another campaign</Key>
        <Key color={REACHED_COLOR}>Reached this past year</Key>
        <Key color={OTHER_COLOR} line>Other campaigns</Key>
      </div>
    </div>
  );
}

function Key({ color, line, children }: { color: string; line?: boolean; children: React.ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <span style={line ? { width: 12, height: 0, borderTop: `2px solid ${color}` } : { width: 8, height: 8, borderRadius: 99, background: color }} />
      {children}
    </span>
  );
}

// Controls that go with an edit in progress.
export function EditBar({ mode, setMode, onSave, saveLabel = 'Save shape' }: { mode: EditMode; setMode: (m: EditMode) => void; onSave: (ring: LngLat[]) => void; saveLabel?: string }) {
  if (!mode) return null;
  const canSave = mode.pts.length >= 3;
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', padding: '10px 0' }}>
      {mode.kind === 'add' && (
        <FButton small variant="ghost" onClick={() => setMode({ ...mode, pts: mode.pts.slice(0, -1) })} disabled={!mode.pts.length} style={{ borderRadius: 2 }}>Undo corner</FButton>
      )}
      {mode.kind === 'edit' && mode.pick != null && (
        <FButton small variant="ghost" onClick={() => setMode({ ...mode, pts: mode.pts.filter((_, i) => i !== mode.pick), pick: null })} disabled={mode.pts.length <= 3} style={{ borderRadius: 2 }}>Delete this corner</FButton>
      )}
      <FButton small variant="ghost" onClick={() => setMode(null)} style={{ borderRadius: 2 }}>Cancel</FButton>
      <FButton small onClick={() => onSave(mode.pts)} disabled={!canSave} style={{ borderRadius: 2 }}>{saveLabel}</FButton>
    </div>
  );
}
