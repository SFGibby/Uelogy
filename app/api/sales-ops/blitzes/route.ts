// GET  /api/sales-ops/blitzes       -> BlitzEntry[] (all, filtered by ?region= and/or ?status=)
// POST /api/sales-ops/blitzes       -> create new blitz (in-memory)
// Role gate follows the same pattern as /api/sales-ops/spend/ledger/.
// BYPASS_ROLE_GATE is respected from lib/sales-ops/config.ts.
// Writes are in-memory only. No DB persistence until WIN port.

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getRole } from '../../../../lib/sales-ops/auth';
import { allBlitzes, pushToBlitzBuffer } from '../../../../lib/sales-ops/fake-bookings-data';
import type { BlitzEntry, BlitzFocus } from '../../../../lib/sales-ops/types';

export const dynamic = 'force-dynamic';

const TODAY = '2026-11-26';
const VALID_FOCUS: BlitzFocus[] = ['3rd Party', 'HVAC', 'Battery Only', 'Direct'];

function authed(store: Awaited<ReturnType<typeof cookies>>): boolean {
  return store.get('sales_ops_auth')?.value === '1';
}

function blitzStatus(b: BlitzEntry, today: string): 'current' | 'upcoming' | 'past' {
  if (b.endDate < today) return 'past';
  if (b.startDate <= today) return 'current';
  return 'upcoming';
}

export async function GET(req: NextRequest) {
  const store = await cookies();
  if (!authed(store)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const region = req.nextUrl.searchParams.get('region');
  const status = req.nextUrl.searchParams.get('status'); // 'current' | 'upcoming'

  let blitzes = allBlitzes();

  // Filter out past blitzes (not shown in v1)
  blitzes = blitzes.filter(b => blitzStatus(b, TODAY) !== 'past');

  if (region) blitzes = blitzes.filter(b => b.region === region);
  if (status === 'current') blitzes = blitzes.filter(b => blitzStatus(b, TODAY) === 'current');
  if (status === 'upcoming') blitzes = blitzes.filter(b => blitzStatus(b, TODAY) === 'upcoming');

  return NextResponse.json(blitzes);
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

  const errors = validateBlitz(body);
  if (errors.length) return NextResponse.json({ error: errors.join('; ') }, { status: 400 });

  const raw = body as Record<string, unknown>;
  const entry: BlitzEntry = {
    id: `blitz-w-${Date.now()}`,
    region: String(raw.region),
    startDate: String(raw.startDate),
    endDate: String(raw.endDate),
    location: String(raw.location),
    forecastedAmount: Number(raw.forecastedAmount),
    focus: raw.focus as BlitzFocus,
  };

  pushToBlitzBuffer(entry);
  return NextResponse.json(entry, { status: 201 });
}

function validateBlitz(body: unknown): string[] {
  const errors: string[] = [];
  if (!body || typeof body !== 'object') return ['Request body must be a JSON object'];
  const b = body as Record<string, unknown>;
  if (!b.region || typeof b.region !== 'string') errors.push('region is required (string)');
  if (!b.startDate || typeof b.startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.startDate)) {
    errors.push('startDate is required (YYYY-MM-DD)');
  }
  if (!b.endDate || typeof b.endDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.endDate)) {
    errors.push('endDate is required (YYYY-MM-DD)');
  }
  if (b.startDate && b.endDate && String(b.startDate) > String(b.endDate)) {
    errors.push('startDate must be on or before endDate');
  }
  if (!b.location || typeof b.location !== 'string') errors.push('location is required (string)');
  if (b.forecastedAmount == null || isNaN(Number(b.forecastedAmount))) {
    errors.push('forecastedAmount is required (number)');
  }
  if (!b.focus || !VALID_FOCUS.includes(b.focus as BlitzFocus)) {
    errors.push(`focus must be one of: ${VALID_FOCUS.join(', ')}`);
  }
  return errors;
}
