'use client';

// Plot map. MapLibre with OpenFreeMap streets and a free satellite layer
// (sources in lib/sales-ops/field/map-provider.ts). Draws pins, territories,
// a territory being drawn and the rep's own dot. Areas handed to the rep get a
// heavier outline, and a manager's "rep's day" view draws that day's doors as a
// numbered trail. With onDraftDrag set, the shape being drawn can be reshaped by
// dragging: a corner moves it, the dot in the middle of a side adds a corner.
// Screens only talk to these props, never to MapLibre.

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import { ROAD_STYLE_URL, satelliteSource, type MapArea, type MapViewProps as BaseProps } from '../../../lib/sales-ops/field/map-provider';
import { centroid, type LngLat } from '../../../lib/sales-ops/field/geo';

// Canvass extras on top of the provider-neutral props. All optional.
export type CanvassMapArea = MapArea & { mine?: boolean };
export interface TrailPoint { lng: number; lat: number; color: string }
export interface MapViewProps extends BaseProps {
  areas: CanvassMapArea[];
  trail?: TrailPoint[] | null;
  onDraftDrag?: (ring: LngLat[]) => void; // called once when a drag ends
}

// ---------------------------------------------------------------------------
// GeoJSON builders

function pinsGeo(p: MapViewProps): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: p.pins.map(x => ({
      type: 'Feature',
      id: x.id,
      geometry: { type: 'Point', coordinates: [x.lng, x.lat] },
      properties: { id: x.id, color: x.color ?? '#ffffff', hollow: x.color ? 0 : 1, count: x.count > 1 ? String(x.count) : '', selected: x.selected ? 1 : 0 },
    })),
  };
}

function areasGeo(p: MapViewProps): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: p.areas.filter(a => a.ring.length >= 3).map(a => ({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [[...a.ring, a.ring[0]]] },
      properties: { id: a.id, label: a.label, color: a.color, width: a.mine ? 3 : 2, fill: a.mine ? 0.18 : 0.08 },
    })),
  };
}

// One label point per area, so a name shows once instead of once per tile.
function areaLabelsGeo(p: MapViewProps): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: p.areas.filter(a => a.ring.length >= 3).map(a => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: centroid(a.ring as LngLat[]) },
      properties: { label: a.label, color: a.color },
    })),
  };
}

function draftGeo(p: MapViewProps, ring?: LngLat[] | null): GeoJSON.FeatureCollection {
  const d = ring ?? p.draft ?? [];
  const features: GeoJSON.Feature[] = d.map((c, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: { kind: 'corner', i } }));
  if (p.onDraftDrag && d.length >= 2) {
    // A handle in the middle of each side; dragging it adds a corner there.
    const sides = d.length >= 3 ? d.length : 1;
    for (let i = 0; i < sides; i++) {
      const a = d[i], b = d[(i + 1) % d.length];
      features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }, properties: { kind: 'mid', i } });
    }
  }
  if (d.length >= 2) features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: d.length >= 3 ? [...d, d[0]] : d }, properties: {} });
  return { type: 'FeatureCollection', features };
}

function trailGeo(p: MapViewProps): GeoJSON.FeatureCollection {
  const t = p.trail ?? [];
  const features: GeoJSON.Feature[] = t.map((x, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [x.lng, x.lat] }, properties: { n: String(i + 1), color: x.color } }));
  if (t.length >= 2) features.unshift({ type: 'Feature', geometry: { type: 'LineString', coordinates: t.map(x => [x.lng, x.lat]) }, properties: {} });
  return { type: 'FeatureCollection', features };
}

function meGeo(p: MapViewProps): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: p.me ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [p.me.lng, p.me.lat] }, properties: {} }] : [],
  };
}

// ---------------------------------------------------------------------------
// MapLibre + OpenFreeMap (no key)

export default function MapView(props: MapViewProps) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const readyRef = useRef(false);
  const propsRef = useRef(props);
  useEffect(() => { propsRef.current = props; });

  useEffect(() => {
    let dead = false;
    let map: MLMap | null = null;
    (async () => {
      const ml = (await import('maplibre-gl')).default;
      if (dead || !el.current) return;
      const p = propsRef.current;
      map = new ml.Map({
        container: el.current,
        style: ROAD_STYLE_URL,
        center: p.initialCenter,
        zoom: p.initialZoom,
        ...(p.initialBounds ? { bounds: p.initialBounds, fitBoundsOptions: { padding: 48, maxZoom: 17 } } : {}),
        pitch: 0,
        maxPitch: 0,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: { compact: true },
      });
      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();
      map.addControl(new ml.NavigationControl({ showCompass: false }), 'bottom-right');
      mapRef.current = map;

      map.on('load', () => {
        // Start the credits line collapsed (the (i) button opens it) so it doesn't cover a third of a phone map.
        el.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
        if (!map) return;
        // Flat look: drop the extruded buildings and keep the flat footprints at every zoom.
        if (map.getLayer('building-3d')) map.removeLayer('building-3d');
        if (map.getLayer('building')) map.setLayerZoomRange('building', 13, 24);
        const firstSymbol = map.getStyle().layers.find(l => l.type === 'symbol')?.id;

        // Satellite sits under the labels, hidden until the toggle turns it on.
        const sat = satelliteSource();
        map.addSource('sat', { type: 'raster', tiles: sat.tiles, tileSize: sat.tileSize, maxzoom: sat.maxzoom, attribution: sat.attribution });
        map.addLayer({ id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' } }, firstSymbol);

        const q = propsRef.current;
        map.addSource('areas', { type: 'geojson', data: areasGeo(q) });
        map.addLayer({ id: 'areas-fill', type: 'fill', source: 'areas', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'fill'] } });
        map.addLayer({ id: 'areas-line', type: 'line', source: 'areas', paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'] } });

        map.addSource('draft', { type: 'geojson', data: draftGeo(q) });
        map.addLayer({ id: 'draft-line', type: 'line', source: 'draft', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#FAD646', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
        map.addLayer({ id: 'draft-mid', type: 'circle', source: 'draft', filter: ['==', ['get', 'kind'], 'mid'], paint: { 'circle-radius': 5, 'circle-color': '#FAD646', 'circle-opacity': 0.5, 'circle-stroke-color': '#0d1023', 'circle-stroke-width': 1.5 } });
        map.addLayer({ id: 'draft-pt', type: 'circle', source: 'draft', filter: ['==', ['get', 'kind'], 'corner'], paint: { 'circle-radius': 7, 'circle-color': '#0d1023', 'circle-stroke-color': '#FAD646', 'circle-stroke-width': 2.5 } });

        map.addSource('pins', { type: 'geojson', data: pinsGeo(q) });
        map.addLayer({
          id: 'pins-circle', type: 'circle', source: 'pins',
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 5, 13, 6, 16, 8, 19, 13],
            'circle-color': ['get', 'color'],
            'circle-opacity': ['case', ['==', ['get', 'hollow'], 1], 0.35, 1],
            'circle-stroke-color': ['case', ['==', ['get', 'selected'], 1], '#4C8DFF', ['==', ['get', 'hollow'], 1], '#FFFFFF', '#0d1023'],
            'circle-stroke-width': ['case', ['==', ['get', 'selected'], 1], 3.5, ['==', ['get', 'hollow'], 1], 2.5, 1],
          },
        });
        map.addLayer({
          id: 'pins-count', type: 'symbol', source: 'pins', minzoom: 16,
          layout: { 'text-field': ['get', 'count'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-allow-overlap': true },
          paint: { 'text-color': '#202124' },
        });

        map.addSource('area-labels', { type: 'geojson', data: areaLabelsGeo(q) });
        map.addLayer({
          id: 'areas-label', type: 'symbol', source: 'area-labels', minzoom: 9,
          layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 12 },
          paint: { 'text-color': '#EEF0FA', 'text-halo-color': '#0d1023', 'text-halo-width': 2 },
        });

        map.addSource('trail', { type: 'geojson', data: trailGeo(q) });
        map.addLayer({ id: 'trail-line', type: 'line', source: 'trail', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#FFD54F', 'line-width': 3, 'line-opacity': 0.9 } });
        map.addLayer({ id: 'trail-pt', type: 'circle', source: 'trail', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 10, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#0d1023', 'circle-stroke-width': 2 } });
        map.addLayer({
          id: 'trail-n', type: 'symbol', source: 'trail', filter: ['==', ['geometry-type'], 'Point'],
          layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-allow-overlap': true, 'text-ignore-placement': true },
          paint: { 'text-color': '#0d1023' },
        });

        map.addSource('me', { type: 'geojson', data: meGeo(q) });
        map.addLayer({ id: 'me-halo', type: 'circle', source: 'me', paint: { 'circle-radius': 16, 'circle-color': '#4C8DFF', 'circle-opacity': 0.2 } });
        map.addLayer({ id: 'me-dot', type: 'circle', source: 'me', paint: { 'circle-radius': 7, 'circle-color': '#4C8DFF', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } });

        readyRef.current = true;
        sync(map, propsRef.current);
      });

      // Dragging a corner or a side's middle handle of the shape being drawn.
      let drag: { ring: LngLat[]; i: number } | null = null;
      let draggedAt = 0;
      const grab = (pt: { x: number; y: number }): boolean => {
        const q = propsRef.current;
        if (!map || !readyRef.current || !q.onDraftDrag || !q.draft) return false;
        const box: [[number, number], [number, number]] = [[pt.x - 14, pt.y - 14], [pt.x + 14, pt.y + 14]];
        const hits = map.queryRenderedFeatures(box, { layers: ['draft-pt', 'draft-mid'] });
        if (!hits.length) return false;
        const h = hits.find(f => f.properties?.kind === 'corner') ?? hits[0];
        const i = Number(h.properties?.i);
        const ring = q.draft.map(c => [c[0], c[1]] as LngLat);
        if (h.properties?.kind === 'mid') {
          const a = ring[i], b = ring[(i + 1) % ring.length];
          ring.splice(i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
          drag = { ring, i: i + 1 };
        } else drag = { ring, i };
        map.dragPan.disable();
        map.getCanvas().style.cursor = 'grabbing';
        return true;
      };
      const move = (ll: { lng: number; lat: number }) => {
        if (!map || !drag) return;
        drag.ring[drag.i] = [ll.lng, ll.lat];
        (map.getSource('draft') as GeoJSONSource | undefined)?.setData(draftGeo(propsRef.current, drag.ring));
      };
      const drop = () => {
        if (!map || !drag) return;
        const ring = drag.ring;
        drag = null;
        draggedAt = Date.now();
        map.dragPan.enable();
        map.getCanvas().style.cursor = '';
        propsRef.current.onDraftDrag?.(ring);
      };
      map.on('mousedown', e => { if (grab(e.point)) e.preventDefault(); });
      map.on('touchstart', e => { if (e.points.length === 1 && grab(e.point)) e.preventDefault(); });
      map.on('mousemove', e => move(e.lngLat));
      map.on('touchmove', e => { if (drag) { e.preventDefault(); move(e.lngLat); } });
      map.on('mouseup', drop);
      map.on('touchend', drop);
      map.on('touchcancel', drop);

      map.on('click', e => {
        if (!map) return;
        if (Date.now() - draggedAt < 300) return; // the click that ends a drag isn't a tap
        const pad = 12;
        const box: [[number, number], [number, number]] = [[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]];
        const hits = readyRef.current ? map.queryRenderedFeatures(box, { layers: ['pins-circle'] }) : [];
        if (hits.length && !propsRef.current.draft) {
          // Nearest pin to the finger.
          let best = hits[0];
          let bestD = Infinity;
          for (const h of hits) {
            const c = (h.geometry as GeoJSON.Point).coordinates as LngLat;
            const pt = map.project(c);
            const d = (pt.x - e.point.x) ** 2 + (pt.y - e.point.y) ** 2;
            if (d < bestD) { bestD = d; best = h; }
          }
          propsRef.current.onPinTap(String(best.properties?.id));
          return;
        }
        let building: { lng: number; lat: number } | undefined;
        if (map.getLayer('building')) {
          const b = map.queryRenderedFeatures(e.point, { layers: ['building'] })[0];
          if (b && b.geometry.type === 'Polygon') {
            const c = centroid(b.geometry.coordinates[0] as LngLat[]);
            building = { lng: c[0], lat: c[1] };
          }
        }
        propsRef.current.onMapTap({ lng: e.lngLat.lng, lat: e.lngLat.lat, building });
      });
      map.on('mousemove', e => {
        if (!map || !readyRef.current) return;
        if (drag) return;
        const handle = propsRef.current.onDraftDrag && propsRef.current.draft ? map.queryRenderedFeatures(e.point, { layers: ['draft-pt', 'draft-mid'] }).length > 0 : false;
        const hits = map.queryRenderedFeatures(e.point, { layers: ['pins-circle'] });
        map.getCanvas().style.cursor = handle ? 'grab' : hits.length ? 'pointer' : propsRef.current.draft ? 'crosshair' : '';
      });
    })();
    return () => { dead = true; readyRef.current = false; map?.remove(); mapRef.current = null; };
  }, []);

  // Push data changes into the map.
  useEffect(() => {
    if (mapRef.current && readyRef.current) sync(mapRef.current, props);
  }, [props]);

  // Programmatic moves.
  const focusKey = props.focus?.key;
  useEffect(() => {
    const map = mapRef.current;
    const f = propsRef.current.focus;
    if (!map || !f) return;
    if (f.bounds) map.fitBounds(f.bounds, { padding: 48, maxZoom: 18, duration: 600 });
    else map.easeTo({ center: [f.lng, f.lat], zoom: f.zoom ?? Math.max(map.getZoom(), 17), duration: 600 });
  }, [focusKey]);

  // Map tiles need a resize when the container changes height.
  useEffect(() => { mapRef.current?.resize(); }, [props.height]);

  return <div ref={el} style={{ width: '100%', height: props.height }} />;
}

function sync(map: MLMap, p: MapViewProps) {
  (map.getSource('pins') as GeoJSONSource | undefined)?.setData(pinsGeo(p));
  (map.getSource('areas') as GeoJSONSource | undefined)?.setData(areasGeo(p));
  (map.getSource('draft') as GeoJSONSource | undefined)?.setData(draftGeo(p));
  (map.getSource('me') as GeoJSONSource | undefined)?.setData(meGeo(p));
  (map.getSource('area-labels') as GeoJSONSource | undefined)?.setData(areaLabelsGeo(p));
  (map.getSource('trail') as GeoJSONSource | undefined)?.setData(trailGeo(p));
  if (map.getLayer('sat')) map.setLayoutProperty('sat', 'visibility', p.basemap === 'satellite' ? 'visible' : 'none');
  // The street style's flat building footprints would cover the imagery.
  if (map.getLayer('building')) map.setLayoutProperty('building', 'visibility', p.basemap === 'satellite' ? 'none' : 'visible');
}
