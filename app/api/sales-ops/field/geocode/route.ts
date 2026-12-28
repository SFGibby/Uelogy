// GET /api/sales-ops/field/geocode?lat=..&lng=..  -> { number, street, city, zip, label }
// Reverse geocodes a map tap to a street address for Plot's canvass map.
// GET /api/sales-ops/field/geocode?q=ZIP, city or address -> { lat, lng, label, bounds? }
// Forward search for the campaign map's "Find a place" box (US only).
// Upstream is OpenStreetMap Nominatim, with Photon as a fallback. We send a
// generic User-Agent and only the coordinates, cache answers, and space
// upstream calls at least 1.1s apart per server instance (Nominatim policy).

import { NextRequest, NextResponse } from 'next/server';
import { clientKey, hit } from '../../../../../lib/sales-ops/rate-limit';

export const dynamic = 'force-dynamic';

const UA = 'FieldDesk/1.0';
const GAP_MS = 1100;

interface Addr { number: string; street: string; city: string; zip: string; label: string }

const cache = new Map<string, Addr>();
let nextSlot = 0;

async function waitTurn() {
  const now = Date.now();
  const slot = Math.max(now, nextSlot);
  nextSlot = slot + GAP_MS;
  if (slot > now) await new Promise(r => setTimeout(r, slot - now));
}

async function nominatim(lat: number, lng: number): Promise<Addr | null> {
  await waitTurn();
  const u = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}`;
  const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const j = await r.json() as { address?: Record<string, string> };
  const a = j.address;
  if (!a) return null;
  const street = a.road ?? a.pedestrian ?? a.residential ?? '';
  const city = a.city ?? a.town ?? a.village ?? a.hamlet ?? a.suburb ?? '';
  return { number: a.house_number ?? '', street, city, zip: a.postcode ?? '', label: '' };
}

async function photon(lat: number, lng: number): Promise<Addr | null> {
  await waitTurn();
  const r = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&limit=1`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) return null;
  const j = await r.json() as { features?: Array<{ properties?: Record<string, string> }> };
  const p = j.features?.[0]?.properties;
  if (!p) return null;
  return { number: p.housenumber ?? '', street: p.street ?? p.name ?? '', city: p.city ?? p.district ?? '', zip: p.postcode ?? '', label: '' };
}

interface Place { lat: number; lng: number; label: string; bounds?: [[number, number], [number, number]] }
const placeCache = new Map<string, Place | null>();

async function searchPlace(q: string): Promise<Place | null> {
  await waitTurn();
  const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`;
  const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (r?.ok) {
    const j = await r.json() as Array<{ lat: string; lon: string; display_name?: string; boundingbox?: [string, string, string, string] }>;
    const f = j[0];
    if (f) {
      const bb = f.boundingbox?.map(Number);
      return {
        lat: Number(f.lat), lng: Number(f.lon), label: f.display_name ?? q,
        // Nominatim gives ZIP codes a wide default box; only keep tight ones.
        bounds: bb && bb.every(Number.isFinite) && bb[1] - bb[0] < 0.3 && bb[3] - bb[2] < 0.3 ? [[bb[2], bb[0]], [bb[3], bb[1]]] : undefined,
      };
    }
  }
  await waitTurn();
  const p = await fetch(`https://photon.komoot.io/api/?limit=1&q=${encodeURIComponent(q)}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!p?.ok) return null;
  const j = await p.json() as { features?: Array<{ geometry?: { coordinates?: [number, number] }; properties?: { name?: string; extent?: [number, number, number, number] } }> };
  const f = j.features?.[0];
  const c = f?.geometry?.coordinates;
  if (!c) return null;
  const e = f.properties?.extent;
  return { lat: c[1], lng: c[0], label: f.properties?.name ?? q, bounds: e ? [[e[0], e[3]], [e[2], e[1]]] : undefined };
}

export async function GET(req: NextRequest) {
  const rl = hit(`field-geo:${clientKey(req)}`, 30, 60_000);
  if (!rl.ok) return NextResponse.json({ error: 'Too many lookups, wait a moment' }, { status: 429 });

  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 120);
  if (q) {
    const k = q.toLowerCase();
    if (!placeCache.has(k)) placeCache.set(k, await searchPlace(q).catch(() => null));
    const place = placeCache.get(k);
    return place ? NextResponse.json(place) : NextResponse.json({ error: 'No place found' }, { status: 404 });
  }

  const lat = Number(req.nextUrl.searchParams.get('lat'));
  const lng = Number(req.nextUrl.searchParams.get('lng'));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: 'lat and lng, or q, are required' }, { status: 400 });
  }
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  const hitCache = cache.get(key);
  if (hitCache) return NextResponse.json(hitCache);

  let a: Addr | null = null;
  try { a = await nominatim(lat, lng); } catch { a = null; }
  if (!a || !a.street) {
    try { a = (await photon(lat, lng)) ?? a; } catch { /* keep what we have */ }
  }
  if (!a) return NextResponse.json({ error: 'No address found here' }, { status: 404 });
  a.label = [`${a.number} ${a.street}`.trim(), a.city].filter(Boolean).join(', ');
  if (cache.size > 5000) cache.delete(cache.keys().next().value as string);
  cache.set(key, a);
  return NextResponse.json(a);
}
