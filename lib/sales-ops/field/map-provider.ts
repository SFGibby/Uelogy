// Which map Plot draws with. One place to swap providers.
//
// - NEXT_PUBLIC_GOOGLE_MAPS_KEY set: Google Maps JS (road map by default,
//   satellite available). Sam is leaning this way.
// - Otherwise MapLibre with OpenFreeMap's flat street style (free, no key;
//   attribution to OpenFreeMap, OpenMapTiles and OpenStreetMap is shown on the map).
//   If NEXT_PUBLIC_MAPBOX_TOKEN is set, Mapbox satellite imagery backs the
//   Satellite toggle.
// - No key at all: the Satellite toggle is hidden.
//
// NEXT_PUBLIC_ values are baked in at build time, so add the env var in
// Vercel and redeploy.

export type MapProviderId = 'google' | 'maplibre';
export type Basemap = 'map' | 'satellite';

export const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';
export const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? '';

export const MAP_PROVIDER: MapProviderId = GOOGLE_MAPS_KEY ? 'google' : 'maplibre';
export const SATELLITE_AVAILABLE = !!GOOGLE_MAPS_KEY || !!MAPBOX_TOKEN;

// Flat road map. The 3D building layer is removed when the style loads.
export const ROAD_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

export function mapboxSatelliteTiles(): string[] {
  return [`https://api.mapbox.com/v4/mapbox.satellite/{z}/{x}/{y}@2x.jpg90?access_token=${encodeURIComponent(MAPBOX_TOKEN)}`];
}

// What a map implementation draws. Kept provider-neutral so the canvass
// screen never touches MapLibre or Google types.
export interface MapPin {
  id: string;
  lng: number;
  lat: number;
  color: string | null; // null = not knocked yet (hollow)
  count: number; // knocks at this home
  selected: boolean;
}

export interface MapArea {
  id: string;
  label: string;
  ring: Array<[number, number]>;
  color: string;
}

export interface MapTap {
  lng: number;
  lat: number;
  // Center of the building under the tap, when the map knows one.
  building?: { lng: number; lat: number };
}

export interface MapFocus {
  key: number; // change to trigger a move
  lng: number;
  lat: number;
  zoom?: number;
  bounds?: [[number, number], [number, number]];
}

export interface MapViewProps {
  initialCenter: [number, number];
  initialZoom: number;
  basemap: Basemap;
  pins: MapPin[];
  areas: MapArea[];
  draft: Array<[number, number]> | null;
  me: { lng: number; lat: number; accuracy: number } | null;
  focus: MapFocus | null;
  onPinTap: (id: string) => void;
  onMapTap: (t: MapTap) => void;
  height: number | string;
}
