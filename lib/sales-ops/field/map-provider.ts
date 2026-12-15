// Which map Plot draws with. One place to swap providers.
//
// Sam does not want to pay for Google Maps (2026-12-15), so the default is
// free end to end:
// - MapLibre with OpenFreeMap's flat street style (free, no key; attribution to
//   OpenFreeMap, OpenMapTiles and OpenStreetMap is shown on the map).
// - Satellite, best available:
//     NEXT_PUBLIC_MAPBOX_TOKEN  -> Mapbox satellite
//     NEXT_PUBLIC_ARCGIS_KEY    -> Esri World Imagery (free ArcGIS Location
//                                  Platform account, sharp to house level)
//     neither                   -> USGS National Map imagery (public domain,
//                                  no key, US only, sharp to about zoom 16)
// - NEXT_PUBLIC_GOOGLE_MAPS_KEY still switches to Google Maps JS if ever set.
//
// NEXT_PUBLIC_ values are baked in at build time, so add the env var in
// Vercel and redeploy.

export type MapProviderId = 'google' | 'maplibre';
export type Basemap = 'map' | 'satellite';

export const GOOGLE_MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';
export const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? '';
export const ARCGIS_KEY = process.env.NEXT_PUBLIC_ARCGIS_KEY ?? '';

export const MAP_PROVIDER: MapProviderId = GOOGLE_MAPS_KEY ? 'google' : 'maplibre';
export const SATELLITE_AVAILABLE = true; // USGS needs no key

// Flat road map. The 3D building layer is removed when the style loads.
export const ROAD_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

export interface SatelliteSource { tiles: string[]; tileSize: number; maxzoom: number; attribution: string }

export function satelliteSource(): SatelliteSource {
  if (MAPBOX_TOKEN) {
    return { tiles: [`https://api.mapbox.com/v4/mapbox.satellite/{z}/{x}/{y}@2x.jpg90?access_token=${encodeURIComponent(MAPBOX_TOKEN)}`], tileSize: 512, maxzoom: 22, attribution: '© Mapbox © Maxar' };
  }
  if (ARCGIS_KEY) {
    return { tiles: [`https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${encodeURIComponent(ARCGIS_KEY)}`], tileSize: 256, maxzoom: 19, attribution: 'Powered by Esri. Imagery: Esri, Maxar, Earthstar Geographics' };
  }
  return { tiles: ['https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 16, attribution: 'Imagery: USGS The National Map' };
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
