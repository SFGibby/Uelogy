// Google Maps directions links. Universal URLs: on phones they open the
// Google Maps app, on desktop the website. No API key needed.
// https://developers.google.com/maps/documentation/urls/get-started

export type Place = { lat?: number; lng?: number; address?: string };

// Street line of a mapped home: "123 Main St".
export function homeAddress(h: { number: string; street: string }): string {
  return `${h.number} ${h.street}`.trim() || 'Address not set';
}

// A lead or visit as a directions destination. Plot only works Arizona today.
export function placeOf(x: { address: string; city: string; state?: string }): Place {
  return { address: `${x.address}, ${x.city}, ${x.state ?? 'AZ'}` };
}

function where(p: Place): string {
  if (typeof p.lat === 'number' && typeof p.lng === 'number') return `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
  return p.address ?? '';
}

export function directionsUrl(p: Place): string {
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(where(p))}`;
}

// The URL allows about 9 waypoints plus the destination, so long days are
// split into legs. Each leg after the first starts where the previous ended.
export const MAX_STOPS_PER_LINK = 10;

export function routeUrls(stops: Place[]): string[] {
  const pts = stops.map(where).filter(Boolean);
  const out: string[] = [];
  let i = 0;
  while (i < pts.length) {
    const leg = pts.slice(i, i + MAX_STOPS_PER_LINK);
    const origin = i > 0 ? `&origin=${encodeURIComponent(pts[i - 1])}` : '';
    const dest = leg[leg.length - 1];
    const ways = leg.slice(0, -1);
    out.push(`https://www.google.com/maps/dir/?api=1&travelmode=driving${origin}&destination=${encodeURIComponent(dest)}${ways.length ? `&waypoints=${encodeURIComponent(ways.join('|'))}` : ''}`);
    i += MAX_STOPS_PER_LINK;
  }
  return out;
}
