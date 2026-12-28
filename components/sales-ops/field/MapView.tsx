'use client';

// Plot map. MapLibre with OpenFreeMap streets and a free satellite layer
// (sources in lib/sales-ops/field/map-provider.ts). Draws pins, territories,
// a territory being drawn and the rep's own dot. Areas handed to the rep get a
// heavier outline, and a manager's "rep's day" view draws that day's doors as a
// numbered trail. The canvass screen only talks to these props, never to MapLibre.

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
      properties: { id: a.id, label: a.label, color: a.color, width: a.mine ? 4 : 2.5, fill: a.mine ? 0.16 : 0.1 },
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

function draftGeo(p: MapViewProps): GeoJSON.FeatureCollection {
  const d = p.draft ?? [];
  const features: GeoJSON.Feature[] = d.map(c => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: {} }));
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
        map.addLayer({ id: 'draft-line', type: 'line', source: 'draft', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#1a73e8', 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
        map.addLayer({ id: 'draft-pt', type: 'circle', source: 'draft', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#ffffff', 'circle-stroke-color': '#1a73e8', 'circle-stroke-width': 2.5 } });

        map.addSource('pins', { type: 'geojson', data: pinsGeo(q) });
        map.addLayer({
          id: 'pins-circle', type: 'circle', source: 'pins',
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 4, 16, 8, 19, 13],
            'circle-color': ['get', 'color'],
            'circle-opacity': ['case', ['==', ['get', 'hollow'], 1], 0.12, 1],
            'circle-stroke-color': ['case', ['==', ['get', 'selected'], 1], '#1a73e8', ['==', ['get', 'hollow'], 1], '#5f6368', '#202124'],
            'circle-stroke-width': ['case', ['==', ['get', 'selected'], 1], 3.5, ['==', ['get', 'hollow'], 1], 2, 1],
          },
        });
        map.addLayer({
          id: 'pins-count', type: 'symbol', source: 'pins', minzoom: 16,
          layout: { 'text-field': ['get', 'count'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-allow-overlap': true },
          paint: { 'text-color': '#202124' },
        });

        map.addSource('area-labels', { type: 'geojson', data: areaLabelsGeo(q) });
        map.addLayer({
          id: 'areas-label', type: 'symbol', source: 'area-labels', minzoom: 14,
          layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 12 },
          paint: { 'text-color': '#202124', 'text-halo-color': '#ffffff', 'text-halo-width': 2 },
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
        map.addLayer({ id: 'me-halo', type: 'circle', source: 'me', paint: { 'circle-radius': 16, 'circle-color': '#1a73e8', 'circle-opacity': 0.18 } });
        map.addLayer({ id: 'me-dot', type: 'circle', source: 'me', paint: { 'circle-radius': 7, 'circle-color': '#1a73e8', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 } });

        readyRef.current = true;
        sync(map, propsRef.current);
      });

      map.on('click', e => {
        if (!map) return;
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
        const hits = map.queryRenderedFeatures(e.point, { layers: ['pins-circle'] });
        map.getCanvas().style.cursor = hits.length ? 'pointer' : propsRef.current.draft ? 'crosshair' : '';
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
