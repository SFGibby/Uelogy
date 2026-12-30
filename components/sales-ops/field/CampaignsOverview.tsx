'use client';

// Plot / Campaigns map
// The top of the Campaigns tab: every live campaign's area on one map, each in
// its own color, with the homes Plot knows about. Tap inside an area to see
// it and open it. "Draw an area" turns the same map into a drawing board: tap
// each corner (drag corners to adjust), then name it and create the campaign
// right there. The overlap note updates as corners go down.

import { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import MapView from './MapView';
import { newId, useField } from './FieldStore';
import { useActor } from './Actor';
import { Mono, Muted, Segmented, inputStyle } from './ui';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { bounds, inRing, meters, centroid, type LngLat } from '../../../lib/sales-ops/field/geo';
import { DEMO_CENTER } from '../../../lib/sales-ops/field/demo-homes';
import type { Basemap, MapFocus, MapPin, MapTap } from '../../../lib/sales-ops/field/map-provider';
import type { Campaign } from '../../../lib/sales-ops/field/types';
import { OverlapNote } from './CampaignArea';
import { blankCampaign, homesInRings, overlapFor, shapesOf, statusOf } from './CampaignRules';
import { useIsPlotNarrow } from '../useBreakpoint';

const PALETTE = ['#FAD646', '#4C8DFF', '#2DD4BF', '#FF8FA3', '#B39DFF', '#FFA94D', '#7BD88F'];

function startView(rings: LngLat[][], homes: LngLat[]): { center: LngLat; zoom: number } {
  const pts = rings.length ? rings.flat() : homes;
  const b = bounds(pts);
  if (!b) return { center: DEMO_CENTER, zoom: 10 };
  const [[w, s], [e, n]] = b;
  const span = Math.max(meters([w, s], [e, s]), meters([w, s], [w, n]), 200);
  const lat = (s + n) / 2;
  const z = Math.log2((156543 * Math.cos((lat * Math.PI) / 180) * 640) / (span * 1.5));
  return { center: centroid(pts), zoom: Math.max(4, Math.min(16, z)) };
}

export default function CampaignsOverview({ onOpen }: { onOpen: (c: Campaign) => void }) {
  const { state, update } = useField();
  const [me] = useActor();
  const narrow = useIsPlotNarrow();
  const [basemap, setBasemap] = useState<Basemap>('satellite');
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [drawing, setDrawing] = useState<LngLat[] | null>(null);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [note, setNote] = useState<string | null>(null);

  const live = useMemo(() => state.campaigns.filter(c => statusOf(c) !== 'done'), [state.campaigns]);
  const colorOf = useMemo(() => new Map(live.map((c, i) => [c.id, PALETTE[i % PALETTE.length]])), [live]);
  const [start] = useState(() => startView(live.flatMap(c => shapesOf(c).map(s => s.ring)), state.homes.map(h => [h.lng, h.lat] as LngLat)));

  const areas = useMemo(() => live.flatMap(c => shapesOf(c).map(s => ({
    id: `${c.id}:${s.id}`, label: c.name, ring: s.ring, color: colorOf.get(c.id) ?? PALETTE[0], mine: c.id === picked,
  }))), [live, colorOf, picked]);

  const homeColor = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of live) for (const h of homesInRings(state.homes, shapesOf(c).map(s => s.ring))) if (!m.has(h.id)) m.set(h.id, colorOf.get(c.id) ?? PALETTE[0]);
    return m;
  }, [live, state.homes, colorOf]);

  const draftRings = useMemo(() => (drawing && drawing.length >= 3 ? [drawing] : []), [drawing]);
  const overlap = useMemo(() => overlapFor(state, draftRings, null), [state, draftRings]);
  const inside = useMemo(() => new Set(homesInRings(state.homes, draftRings).map(h => h.id)), [state.homes, draftRings]);

  const pins: MapPin[] = useMemo(() => state.homes.map(h => ({
    id: h.id, lng: h.lng, lat: h.lat, count: 0, selected: false,
    color: drawing ? (inside.has(h.id) ? '#FAD646' : null) : homeColor.get(h.id) ?? null,
  })), [state.homes, homeColor, drawing, inside]);

  const pickedC = live.find(c => c.id === picked) ?? null;

  function onMapTap(t: MapTap) {
    const p: LngLat = [t.lng, t.lat];
    if (drawing) { setDrawing([...drawing, p]); return; }
    const hit = live.find(c => shapesOf(c).some(s => inRing(p, s.ring)));
    setPicked(hit?.id ?? null);
  }
  function onPinTap(id: string) {
    const h = state.homes.find(x => x.id === id);
    if (!h) return;
    if (drawing) { setDrawing([...drawing, [h.lng, h.lat]]); return; }
    setNote(`${h.number} ${h.street}, ${h.city}`.trim());
  }

  async function find() {
    const text = q.trim();
    if (!text) return;
    setNote(null);
    try {
      const r = await fetch(`/api/sales-ops/field/geocode?q=${encodeURIComponent(text)}`);
      if (r.ok) {
        const j = await r.json() as { lat?: number; lng?: number; bounds?: [[number, number], [number, number]] };
        if (typeof j.lat === 'number' && typeof j.lng === 'number') { setFocus({ key: Date.now(), lng: j.lng, lat: j.lat, zoom: 14, bounds: j.bounds }); return; }
      }
    } catch { /* fall back to homes */ }
    const t = text.toLowerCase();
    const hits = state.homes.filter(h => (/^\d{5}$/.test(t) ? h.zip === t : h.city.toLowerCase() === t || `${h.number} ${h.street}`.toLowerCase().includes(t)));
    if (!hits.length) { setNote(`Couldn't find "${text}".`); return; }
    setFocus({ key: Date.now(), lng: hits[0].lng, lat: hits[0].lat, zoom: 16, bounds: hits.length > 1 ? bounds(hits.map(h => [h.lng, h.lat] as LngLat)) ?? undefined : undefined });
  }

  function create() {
    if (!drawing || drawing.length < 3 || !name.trim()) return;
    const c = { ...blankCampaign(newId('cp'), name.trim()), area: drawing };
    update(s => addAudit({ ...s, campaigns: [...s.campaigns, c] }, me, 'campaign.create', c.name, `New campaign drawn on the map with ${overlap.homes} homes inside`));
    setDrawing(null);
    setName('');
    setPicked(c.id);
  }

  const ghost = { borderRadius: 2 } as const;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1fr) 300px', gap: 18, alignItems: 'start', marginBottom: 28 }}>
      <div style={{ border: `1px solid ${FIELD.lineHi}` }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '8px 10px', borderBottom: `1px solid ${FIELD.lineHi}` }}>
          <form onSubmit={e => { e.preventDefault(); void find(); }} style={{ display: 'flex', gap: 6, flex: '1 1 220px', minWidth: 0 }}>
            <input aria-label="Find a place" value={q} onChange={e => setQ(e.target.value)} placeholder="ZIP, city or street" maxLength={120} style={{ ...inputStyle, borderRadius: 2, fontSize: 13, padding: '5px 9px' }} />
            <FButton small variant="ghost" type="submit" disabled={!q.trim()} style={ghost}>Find</FButton>
          </form>
          <Segmented<Basemap> options={[{ id: 'map', label: 'Map' }, { id: 'satellite', label: 'Satellite' }]} value={basemap} onChange={setBasemap} style={{ flexShrink: 0, overflow: 'visible' }} />
          {!drawing && <FButton small onClick={() => { setDrawing([]); setPicked(null); setNote(null); }} style={ghost}>Draw an area</FButton>}
        </div>
        <div style={{ position: 'relative' }}>
          <MapView
            initialCenter={start.center}
            initialZoom={start.zoom}
            basemap={basemap}
            pins={pins}
            areas={areas}
            draft={drawing}
            me={null}
            focus={focus}
            onPinTap={onPinTap}
            onMapTap={onMapTap}
            onDraftDrag={drawing ? ring => setDrawing(ring) : undefined}
            height={narrow ? 360 : 520}
          />
          {drawing && (
            <div style={{ position: 'absolute', left: 10, right: 10, top: 10, background: FIELD.surface, borderLeft: `2px solid ${FIELD.accent}`, padding: '9px 12px', boxShadow: FIELD.shadowDrawer, fontSize: 13 }}>
              Tap the map at each corner of the area. <Mono>{drawing.length}</Mono> so far. Drag a corner to move it.
            </div>
          )}
          {note && !drawing && (
            <div role="status" style={{ position: 'absolute', left: 10, top: 10, maxWidth: 'calc(100% - 20px)', fontSize: 12, color: FIELD.ink, background: 'rgba(13,16,35,0.9)', padding: '5px 9px', display: 'flex', gap: 8 }}>
              {note}
              <button type="button" aria-label="Dismiss" onClick={() => setNote(null)} style={{ background: 'none', border: 0, color: FIELD.inkMuted, cursor: 'pointer', padding: 0 }}>×</button>
            </div>
          )}
        </div>
        {!drawing && live.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, padding: '7px 10px', fontSize: 11, color: FIELD.inkSubtle, borderTop: `1px solid ${FIELD.line}` }}>
            {live.map(c => (
              <button key={c.id} type="button" onClick={() => { setPicked(c.id); const b = bounds(shapesOf(c).flatMap(s => s.ring)); if (b) setFocus({ key: Date.now(), lng: 0, lat: 0, bounds: b }); }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 0, padding: 0, cursor: 'pointer', color: c.id === picked ? FIELD.ink : FIELD.inkSubtle, fontSize: 11 }}>
                <span style={{ width: 10, height: 10, background: colorOf.get(c.id), opacity: shapesOf(c).length ? 1 : 0.3 }} />
                {c.name}{shapesOf(c).length ? '' : ' (no area)'}
              </button>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {drawing ? (
          <>
            <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: FIELD.inkSubtle }}>New area</div>
            <input aria-label="Campaign name" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') create(); }} maxLength={80} placeholder="Campaign name" style={{ ...inputStyle, borderRadius: 2 }} />
            {drawing.length >= 3 ? <OverlapNote o={overlap} drawing /> : <Muted>Needs at least 3 corners.</Muted>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <FButton small variant="ghost" onClick={() => setDrawing(drawing.slice(0, -1))} disabled={!drawing.length} style={ghost}>Undo corner</FButton>
              <FButton small variant="ghost" onClick={() => { setDrawing(null); setName(''); }} style={ghost}>Cancel</FButton>
              <FButton small onClick={create} disabled={drawing.length < 3 || !name.trim()} style={ghost}>Create campaign</FButton>
            </div>
            <Muted>It starts as getting ready. Add people and leads on its page.</Muted>
          </>
        ) : pickedC ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 10, height: 10, background: colorOf.get(pickedC.id) }} />
              <span style={{ fontSize: 16, fontWeight: 700, color: FIELD.ink }}>{pickedC.name}</span>
            </div>
            <Muted>
              <Mono>{homesInRings(state.homes, shapesOf(pickedC).map(s => s.ring)).length}</Mono> homes inside ·{' '}
              <Mono>{state.leads.filter(l => l.campaignId === pickedC.id).length}</Mono> leads
            </Muted>
            {pickedC.notes && <div style={{ fontSize: 13, color: FIELD.inkMuted, lineHeight: 1.45 }}>{pickedC.notes}</div>}
            <div><FButton small onClick={() => onOpen(pickedC)} style={ghost}>Open campaign</FButton></div>
          </>
        ) : (
          <Muted>
            {live.length ? 'Tap an area on the map to see it, or draw a new one.' : 'No campaigns yet. Draw an area on the map to start one.'}
          </Muted>
        )}
      </div>
    </div>
  );
}
