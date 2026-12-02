// GET  /api/sales-ops/region-forecast  -> { [key: string]: number } current map
// POST /api/sales-ops/region-forecast  -> { region, quarter, forecast } set manual forecast
// BYPASS_ROLE_GATE is respected from lib/sales-ops/config.ts.
// Writes are in-memory only. No DB persistence until WIN port.
// Key scheme: region + '|' + quarter, e.g. "Movement|2026-Q4"
// forecast: positive integer or null (null clears the entry, renders as "--" in UI).

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getRole } from '../../../../lib/sales-ops/auth';
import {
  MANUAL_FORECASTS,
  setManualForecast,
  manualForecastKey,
} from '../../../../lib/sales-ops/fake-bookings-data';

export const dynamic = 'force-dynamic';

function authed(store: Awaited<ReturnType<typeof cookies>>): boolean {
  return store.get('sales_ops_auth')?.value === '1';
}

export async function GET() {
  const store = await cookies();
  if (!authed(store)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // Return the current map as a plain object
  const out: Record<string, number> = {};
  MANUAL_FORECASTS.forEach((val, key) => { out[key] = val; });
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
  if (!b.quarter || typeof b.quarter !== 'string' || !/^\d{4}-Q[1-4]$/.test(b.quarter as string)) {
    return NextResponse.json({ error: 'quarter is required, format YYYY-Q1..Q4 (e.g. 2026-Q4)' }, { status: 400 });
  }

  // forecast: null clears the entry; number must be a non-negative integer
  if (b.forecast !== null) {
    const n = Number(b.forecast);
    if (isNaN(n) || !Number.isInteger(n) || n < 0) {
      return NextResponse.json({ error: 'forecast must be a non-negative integer or null' }, { status: 400 });
    }
  }

  const region = String(b.region);
  const quarter = String(b.quarter);
  const forecast = b.forecast === null ? null : Number(b.forecast);

  setManualForecast(region, quarter, forecast);

  return NextResponse.json({
    key: manualForecastKey(region, quarter),
    region,
    quarter,
    forecast,
  });
}
