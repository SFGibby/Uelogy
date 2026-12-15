'use client';

import { useEffect, useState } from 'react';
import type { MapData, UtilityRates, FinanciersFile } from './types';
import type { BlitzEntry } from '../../../lib/sales-ops/types';
import { buildEpcIndexes } from './types';
import { deriveFinanciers } from '../../../lib/sales-ops/derive-financiers';

// One single-flight, module-cached loader for every map data file. Navigating
// away and back doesn't re-fetch, and two components asking at once share one
// request. A failed fetch resolves to `fallback` (null unless given) and is
// cached only when a fallback is given, so a transient error can retry.

interface Loader<T> {
  cached: T | null;
  inFlight: Promise<T | null> | null;
  load: () => Promise<T | null>;
}

function cachedJson<T>(
  url: string,
  opts: { cache?: RequestCache; parse?: (raw: unknown) => T; fallback?: T } = {},
): Loader<T> {
  const l: Loader<T> = {
    cached: null,
    inFlight: null,
    load() {
      if (l.cached) return Promise.resolve(l.cached);
      if (!l.inFlight) {
        l.inFlight = fetch(url, { cache: opts.cache ?? 'force-cache' })
          .then(r => {
            if (!r.ok) throw new Error(`${url} ${r.status}`);
            return r.json();
          })
          .then(raw => {
            l.cached = opts.parse ? opts.parse(raw) : (raw as T);
            return l.cached;
          })
          .catch(() => {
            if (opts.fallback !== undefined) l.cached = opts.fallback;
            return opts.fallback ?? null;
          })
          .finally(() => { l.inFlight = null; });
      }
      return l.inFlight;
    },
  };
  return l;
}

/** Subscribe to a loader. `enabled: false` skips the fetch (lazy files). */
function useLoader<T>(loader: Loader<T> | null, enabled = true): T | null {
  const [data, setData] = useState<T | null>(loader?.cached ?? null);
  useEffect(() => {
    if (!loader || !enabled) { setData(loader?.cached ?? null); return; }
    if (loader.cached) { setData(loader.cached); return; }
    let alive = true;
    loader.load().then(d => { if (alive) setData(d); });
    return () => { alive = false; };
  }, [loader, enabled]);
  return data;
}

// Install-speed data. Index building happens once right after parse so
// TopCycles can look up "fastest EPC in state" in O(1).
const mapDataLoader = cachedJson<MapData>('/sales-ops/data/map-data.json', {
  parse: raw => {
    const r = raw as Omit<MapData, 'esIndex' | 'ezIndex'>;
    return { ...r, ...buildEpcIndexes(r.AGG) };
  },
});

export function useMapData() {
  const [data, setData] = useState<MapData | null>(mapDataLoader.cached);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (mapDataLoader.cached) { setData(mapDataLoader.cached); return; }
    let alive = true;
    mapDataLoader.load().then(d => {
      if (!alive) return;
      if (d) setData(d); else setErr('map-data.json failed to load');
    });
    return () => { alive = false; };
  }, []);
  return { data, loading: !data && !err, error: err };
}

// US state topology.
const usTopoLoader = cachedJson<unknown>('/sales-ops/data/us-topo.json');
export function useUsTopo() {
  return useLoader(usTopoLoader);
}

// Enerflo installer markets — Sam's live Direct open-area set. Each market is
// `{state, metro, zone (0|1|2), zips}`. We expose both a flat state set and a
// ZIP5 → {state, metro, zone} lookup.
export interface EnerfloMarket {
  metro: string;
  zone: number;
  zips: string[];
  id: string;
}
export interface EnerfloMarkets {
  updatedAt: string;
  totalMarkets: number;
  totalZips: number;
  byState: Record<string, EnerfloMarket[]>;
}
export interface EnerfloCoverage {
  states: Set<string>;
  zipLookup: Map<string, { state: string; metro: string; zone: number }>;
  markets: EnerfloMarkets;
}

function toCoverage(d: EnerfloMarkets): EnerfloCoverage {
  const states = new Set(Object.keys(d.byState ?? {}));
  const zipLookup = new Map<string, { state: string; metro: string; zone: number }>();
  for (const [state, markets] of Object.entries(d.byState ?? {})) {
    for (const m of markets) {
      for (const z of m.zips) zipLookup.set(z, { state, metro: m.metro, zone: m.zone });
    }
  }
  return { states, zipLookup, markets: d };
}

const enerfloLoader = cachedJson<EnerfloCoverage>('/sales-ops/data/enerflo-markets.json', {
  parse: raw => toCoverage(raw as EnerfloMarkets),
  fallback: toCoverage({ updatedAt: '', totalMarkets: 0, totalZips: 0, byState: {} }),
});

export function useEnerfloCoverage(): EnerfloCoverage | null {
  return useLoader(enerfloLoader);
}

// Serviceable states — union of all financier Active States columns.
// Derived at runtime from the bundled resources content, so adding/removing a
// financier in the Resource guide instantly updates the map.
export function useServiceableStates(): Set<string> | null {
  return deriveFinanciers().serviceable;
}

// Utility rates by state. Small (~1 KB).
const utilityLoader = cachedJson<UtilityRates>('/sales-ops/data/utility-rates.json');
export function useUtilityRates(): UtilityRates | null {
  return useLoader(utilityLoader);
}

// Financiers — derived at runtime from the bundled resources content. Edits to
// the Resource guide's Finance tab (Active States row) flow straight through
// here on the next page load; no builder script, no stale JSON.
export function useFinanciers(): FinanciersFile | null {
  return deriveFinanciers().file;
}

// Blitzes: the same Supabase list every blitz input writes to and the Bookings
// page shows (lib/sales-ops/blitz-store.ts via /api/sales-ops/blitzes).
// Fetched fresh on every mount, so a blitz added anywhere shows next visit.
export function useBlitzes(): BlitzEntry[] | null {
  const [data, setData] = useState<BlitzEntry[] | null>(null);
  useEffect(() => {
    let alive = true;
    fetch('/api/sales-ops/blitzes', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : []))
      .then((d: BlitzEntry[]) => { if (alive) setData(Array.isArray(d) ? d : []); })
      .catch(() => { if (alive) setData([]); });
    return () => { alive = false; };
  }, []);
  return data;
}

// Real state outlines in lon/lat, used to clip ZIP3 polygons to the drilled
// state. Some ZIP3 prefixes (per US Census ZCTA data) extend past state lines;
// without this clip, those polygons bleed into neighbor states. ~114 KB.
const statesLonLatLoader = cachedJson<unknown>('/sales-ops/data/us-states-lonlat.json');
export function useUsStatesLonLat(enabled: boolean): unknown {
  return useLoader(statesLonLatLoader, enabled);
}

// ZIP3 topology — lazy loaded the first time a state is drilled.
const zip3TopoLoader = cachedJson<unknown>('/sales-ops/data/zip3-topo.json');
export function useZip3Topo(enabled: boolean) {
  return useLoader(zip3TopoLoader, enabled);
}

// ZIP5 (ZCTA) topology — split into 5 regional files by first digit pair.
// Only load the file that matches the drilled ZIP3's first digit.
const zcta5Loaders: Record<string, Loader<unknown>> = {};
const zcta5Loader = (file: string) =>
  (zcta5Loaders[file] ??= cachedJson<unknown>(`/sales-ops/data/zcta/${file}.json`));

export function zcta5FileFor(zip3: string | null | undefined): string | null {
  if (!zip3) return null;
  const d = zip3.charAt(0);
  if (d === '0' || d === '1') return '01';
  if (d === '2' || d === '3') return '23';
  if (d === '4' || d === '5') return '45';
  if (d === '6' || d === '7') return '67';
  if (d === '8' || d === '9') return '89';
  return null;
}

export function useZip5Topo(zip3: string | null): unknown {
  const file = zcta5FileFor(zip3);
  return useLoader(file ? zcta5Loader(file) : null);
}
