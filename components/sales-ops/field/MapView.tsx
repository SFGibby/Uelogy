'use client';

// Plot map. Picks the provider from lib/sales-ops/field/map-provider.ts and
// draws pins, territories, a territory being drawn and the rep's own dot.
// The canvass screen only talks to MapViewProps, never to a map library.

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import type { GeoJSONSource, Map as MLMap } from 'maplibre-gl';
import {
  GOOGLE_MAPS_KEY, MAP_PROVIDER, ROAD_STYLE_URL, satelliteSource,
  type MapViewProps,
} from '../../../lib/sales-ops/field/map-provider';
import { centroid, type LngLat } from '../../../lib/sales-ops/field/geo';

export default function MapView(props: MapViewProps) {
  return MAP_PROVIDER === 'google' ? <GoogleMapView {...props} /> : <MapLibreView {...props} />;
}

// ---------------------------------------------------------------------------
// GeoJSON builders shared by the MapLibre path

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
      properties: { id: a.id, label: a.label, color: a.color },
    })),
  };
}

function draftGeo(p: MapViewProps): GeoJSON.FeatureCollection {
  const d = p.draft ?? [];
  const features: GeoJSON.Feature[] = d.map(c => ({ type: 'Feature', geometry: { type: 'Point', coordinates: c }, properties: {} }));
  if (d.length >= 2) features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: d.length >= 3 ? [...d, d[0]] : d }, properties: {} });
  return { type: 'FeatureCollection', features };
}

function meGeo(p: MapViewProps): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: p.me ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [p.me.lng, p.me.lat] }, properties: {} }] : [],
  };
}

// ---------------------------------------------------------------------------
// MapLibre + OpenFreeMap (default, no key)

function MapLibreView(props: MapViewProps) {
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

        {
          const sat = satelliteSource();
          map.addSource('sat', { type: 'raster', tiles: sat.tiles, tileSize: sat.tileSize, maxzoom: sat.maxzoom, attribution: sat.attribution });
          map.addLayer({ id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' } }, firstSymbol);
        }

        const q = propsRef.current;
        map.addSource('areas', { type: 'geojson', data: areasGeo(q) });
        map.addLayer({ id: 'areas-fill', type: 'fill', source: 'areas', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.12 } });
        map.addLayer({ id: 'areas-line', type: 'line', source: 'areas', paint: { 'line-color': ['get', 'color'], 'line-width': 2.5 } });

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
  if (map.getLayer('sat')) map.setLayoutProperty('sat', 'visibility', p.basemap === 'satellite' ? 'visible' : 'none');
  // The street style's flat building footprints would cover the imagery.
  if (map.getLayer('building')) map.setLayoutProperty('building', 'visibility', p.basemap === 'satellite' ? 'none' : 'visible');
}

// ---------------------------------------------------------------------------
// Google Maps JS (used when NEXT_PUBLIC_GOOGLE_MAPS_KEY is set).
// Kept deliberately small. Only the handful of Maps JS calls used here are
// typed, so no @types package is needed.

interface GLatLng { lat(): number; lng(): number }
interface GMapsEvent { latLng?: GLatLng }
interface GOverlay { setMap(m: unknown): void; addListener(ev: string, fn: (e: GMapsEvent) => void): void }
interface GMap {
  setMapTypeId(t: string): void;
  panTo(p: { lat: number; lng: number }): void;
  setZoom(z: number): void;
  getZoom(): number;
  fitBounds(b: { north: number; south: number; east: number; west: number }, pad?: number): void;
  addListener(ev: string, fn: (e: GMapsEvent) => void): void;
}
interface GMapsNS {
  Map: new (el: HTMLElement, o: Record<string, unknown>) => GMap;
  Marker: new (o: Record<string, unknown>) => GOverlay;
  Polygon: new (o: Record<string, unknown>) => GOverlay;
  Polyline: new (o: Record<string, unknown>) => GOverlay;
  Circle: new (o: Record<string, unknown>) => GOverlay;
  SymbolPath: { CIRCLE: number };
}

let googleLoad: Promise<GMapsNS> | null = null;
function loadGoogle(): Promise<GMapsNS> {
  const w = window as unknown as { google?: { maps: GMapsNS } };
  if (w.google?.maps) return Promise.resolve(w.google.maps);
  if (!googleLoad) {
    googleLoad = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_KEY)}&v=weekly`;
      s.async = true;
      s.onload = () => (w.google?.maps ? resolve(w.google.maps) : reject(new Error('Google Maps did not load')));
      s.onerror = () => reject(new Error('Google Maps did not load'));
      document.head.appendChild(s);
    });
  }
  return googleLoad;
}

function GoogleMapView(props: MapViewProps) {
  const el = useRef<HTMLDivElement>(null);
  const g = useRef<{ ns: GMapsNS; map: GMap; overlays: GOverlay[] } | null>(null);
  const propsRef = useRef(props);
  useEffect(() => { propsRef.current = props; });

  function redraw() {
    const cur = g.current;
    if (!cur) return;
    const p = propsRef.current;
    for (const o of cur.overlays) o.setMap(null);
    cur.overlays = [];
    const { ns, map } = cur;
    cur.map.setMapTypeId(p.basemap === 'satellite' ? 'hybrid' : 'roadmap');
    for (const a of p.areas) {
      if (a.ring.length < 3) continue;
      cur.overlays.push(new ns.Polygon({ map, paths: a.ring.map(([lng, lat]) => ({ lat, lng })), strokeColor: a.color, strokeWeight: 2, fillColor: a.color, fillOpacity: 0.12, clickable: false }));
    }
    if (p.draft && p.draft.length) {
      cur.overlays.push(new ns.Polyline({ map, path: [...p.draft, ...(p.draft.length >= 3 ? [p.draft[0]] : [])].map(([lng, lat]) => ({ lat, lng })), strokeColor: '#1a73e8', strokeWeight: 2, clickable: false }));
    }
    for (const pin of p.pins) {
      const m = new ns.Marker({
        map,
        position: { lat: pin.lat, lng: pin.lng },
        label: pin.count > 1 ? { text: String(pin.count), fontSize: '10px', fontWeight: '700' } : undefined,
        icon: {
          path: ns.SymbolPath.CIRCLE, scale: pin.selected ? 10 : 8,
          fillColor: pin.color ?? '#ffffff', fillOpacity: pin.color ? 1 : 0.6,
          strokeColor: pin.selected ? '#1a73e8' : '#202124', strokeWeight: pin.selected ? 3 : 1,
        },
      });
      m.addListener('click', () => propsRef.current.onPinTap(pin.id));
      cur.overlays.push(m);
    }
    if (p.me) {
      cur.overlays.push(new ns.Marker({ map, position: { lat: p.me.lat, lng: p.me.lng }, clickable: false, icon: { path: ns.SymbolPath.CIRCLE, scale: 7, fillColor: '#1a73e8', fillOpacity: 1, strokeColor: '#ffffff', strokeWeight: 2 } }));
    }
  }

  useEffect(() => {
    let dead = false;
    loadGoogle().then(ns => {
      if (dead || !el.current) return;
      const p = propsRef.current;
      const map = new ns.Map(el.current, {
        center: { lat: p.initialCenter[1], lng: p.initialCenter[0] }, zoom: p.initialZoom,
        mapTypeId: 'roadmap', tilt: 0, rotateControl: false, streetViewControl: false, mapTypeControl: false, fullscreenControl: false,
        clickableIcons: false, gestureHandling: 'greedy',
      });
      map.addListener('click', e => {
        if (!e.latLng) return;
        propsRef.current.onMapTap({ lng: e.latLng.lng(), lat: e.latLng.lat() });
      });
      g.current = { ns, map, overlays: [] };
      redraw();
    }).catch(() => { /* the page still works without the map */ });
    return () => { dead = true; g.current = null; };
  }, []);

  useEffect(() => { redraw(); }, [props]);

  const focusKey = props.focus?.key;
  useEffect(() => {
    const cur = g.current;
    const f = propsRef.current.focus;
    if (!cur || !f) return;
    if (f.bounds) cur.map.fitBounds({ west: f.bounds[0][0], south: f.bounds[0][1], east: f.bounds[1][0], north: f.bounds[1][1] }, 48);
    else { cur.map.panTo({ lat: f.lat, lng: f.lng }); cur.map.setZoom(f.zoom ?? Math.max(cur.map.getZoom(), 17)); }
  }, [focusKey]);

  return <div ref={el} style={{ width: '100%', height: props.height }} />;
}
