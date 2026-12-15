// GET  /api/sales-ops/region-forecast  -> { [key: string]: number } current map from Supabase
// POST /api/sales-ops/region-forecast  -> { region, window, forecast } persist to Supabase
// BYPASS_ROLE_GATE is respected from lib/sales-ops/config.ts.
// Source of truth is now the Supabase region_forecasts table (not the in-memory MANUAL_FORECASTS).
// Key scheme: region + '|' + windowKey, e.g. "Movement|2026-W49" or "Movement|2026-Q4"
// window: the period key string from windowKey() in booking-aggregates.ts
// forecast: positive integer or null (null deletes the row, renders as "--" in UI).

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getRole } from '../../../../lib/sales-ops/auth';
import { manualForecastKey } from '../../../../lib/sales-ops/fake-bookings-data';
import {
  clearVerticalForecasts,
  fetchAllForecasts,
  saveForecast,
} from '../../../../lib/sales-ops/region-forecast-store';

export const dynamic = 'force-dynamic';

function authed(store: Awaited<ReturnType<typeof cookies>>): boolean {
  return store.get('sales_ops_auth')?.value === '1';
}

export async function GET() {
  const store = await cookies();
  if (!authed(store)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const forecastMap = await fetchAllForecasts();
  const out: Record<string, number> = {};
  forecastMap.forEach((val, key) => { out[key] = val; });
  return NextResponse.json(out);
}

export async function POST(req: NextRequest) {
  const store = await cookies();
  if (!authed(store)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const role = await getRole();
  if (role !== 'salesops') return NextResponse.json({ error: 'Forbidden: Sales Ops role required' }, { status: 403 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Request body must be a JSON object' }, { status: 400 });
  }

  const b = body as Record<string, unknown>;

  if (!b.region || typeof b.region !== 'string') {
    return NextResponse.json({ error: 'region is required (string)' }, { status: 400 });
  }
  // window is the period key from windowKey(), e.g. "2026-W49", "2026-11", "2026-Q4"
  if (!b.window || typeof b.window !== 'string') {
    return NextResponse.json({ error: 'window is required (string period key, e.g. "2026-W49")' }, { status: 400 });
  }

  // forecast: null clears the entry; number must be a non-negative integer
  if (b.forecast !== null) {
    const n = Number(b.forecast);
    if (isNaN(n) || !Number.isInteger(n) || n < 0) {
      return NextResponse.json({ error: 'forecast must be a non-negative integer or null' }, { status: 400 });
    }
  }

  const region = String(b.region);
  const win = String(b.window);
  // v15: optional vertical scope. Composite window_key = `${win}:${vertical}`.
  const vertical = (typeof b.vertical === 'string' && b.vertical) ? b.vertical : null;
  // Recruiting goals share the table under `recruit:${win}` so they never mix
  // with bookings forecasts (or get cleared by a region-level forecast edit).
  const recruiting = b.scope === 'recruiting';
  const compositeWin = recruiting ? `recruit:${win}` : vertical ? `${win}:${vertical}` : win;
  const forecast = b.forecast === null ? null : Number(b.forecast);

  // A region-level edit replaces any product-level forecasts for that week.
  if (!vertical && !recruiting) {
    const cleared = await clearVerticalForecasts(region, win);
    if (!cleared.ok) return NextResponse.json({ error: cleared.error ?? 'Supabase write failed' }, { status: 500 });
  }
  const result = await saveForecast(region, compositeWin, forecast);
  if (!result.ok) {
    return NextResponse.json({ error: result.error ?? 'Supabase write failed' }, { status: 500 });
  }

  return NextResponse.json({
    key: recruiting ? `${region}|recruit:${win}` : manualForecastKey(region, win, vertical),
    region,
    window: win,
    vertical,
    forecast,
  });
}
