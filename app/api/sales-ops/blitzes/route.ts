// GET  /api/sales-ops/blitzes       -> BlitzEntry[] (filtered by ?region= and/or ?status=)
// POST /api/sales-ops/blitzes       -> create new blitz, persisted to Supabase
// Source of truth is now the Supabase blitzes table (not the in-memory write buffer).
// BYPASS_ROLE_GATE is respected from lib/sales-ops/config.ts.

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getRole } from '../../../../lib/sales-ops/auth';
import {
  fetchAllBlitzes,
  createBlitz,
} from '../../../../lib/sales-ops/blitz-store';
import type { BlitzEntry, BlitzFocus } from '../../../../lib/sales-ops/types';

export const dynamic = 'force-dynamic';

// Local-date (not UTC) YYYY-MM-DD for today. Server runs in UTC which can
// flip ahead of local date by an evening request.
function todayLocal(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}
const VALID_FOCUS: BlitzFocus[] = ['3rd Party', 'HVAC', 'Battery Only', 'Direct'];
const VALID_STATES = new Set([
  'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN',
  'IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH',
  'NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT',
  'VT','VA','WA','WV','WI','WY',
]);

function authed(store: Awaited<ReturnType<typeof cookies>>): boolean {
  return store.get('sales_ops_auth')?.value === '1';
}

function blitzStatus(b: BlitzEntry, today: string): 'current' | 'upcoming' | 'past' {
  // Past only if endDate is set AND strictly before today.
  if (b.endDate && b.endDate < today) return 'past';
  // Upcoming only if startDate is set AND strictly after today.
  if (b.startDate && b.startDate > today) return 'upcoming';
  // Otherwise (no dates, or current in range) = current.
  return 'current';
}

export async function GET(req: NextRequest) {
  // Public read: reporting Big Board is link-shareable. Writes (POST/PATCH/DELETE)
  // still require sales_ops_auth + salesops role.
  const region = req.nextUrl.searchParams.get('region');
  const status = req.nextUrl.searchParams.get('status'); // 'current' | 'upcoming'

  let blitzes = await fetchAllBlitzes();
  const today = todayLocal();

  // No API-side past filter — client handles past toggle. Return all.
  if (region) blitzes = blitzes.filter(b => b.region === region);
  if (status === 'current') blitzes = blitzes.filter(b => blitzStatus(b, today) === 'current');
  if (status === 'upcoming') blitzes = blitzes.filter(b => blitzStatus(b, today) === 'upcoming');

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

  const input: Omit<BlitzEntry, 'id'> = {
    region: String(raw.region),
    ...(raw.startDate != null ? { startDate: String(raw.startDate) } : {}),
    ...(raw.endDate != null ? { endDate: String(raw.endDate) } : {}),
    ...(raw.state != null ? { state: raw.state === '' ? null : String(raw.state) } : {}),
    ...(raw.forecastedBookings != null ? { forecastedBookings: Number(raw.forecastedBookings) } : {}),
    ...(Array.isArray(raw.focus) ? { focus: raw.focus as BlitzFocus[] } : {}),
  };

  const result = await createBlitz(input);
  if (!result.ok) {
    return NextResponse.json({ error: result.error ?? 'Supabase write failed' }, { status: 500 });
  }

  return NextResponse.json(result.blitz, { status: 201 });
}

function validateBlitz(body: unknown): string[] {
  const errors: string[] = [];
  if (!body || typeof body !== 'object') return ['Request body must be a JSON object'];
  const b = body as Record<string, unknown>;

  // Only region is required
  if (!b.region || typeof b.region !== 'string') errors.push('region is required (string)');

  // Optional fields: validate format only if present
  if (b.startDate != null && (typeof b.startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.startDate))) {
    errors.push('startDate must be YYYY-MM-DD when provided');
  }
  if (b.endDate != null && (typeof b.endDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.endDate))) {
    errors.push('endDate must be YYYY-MM-DD when provided');
  }
  if (b.startDate && b.endDate && String(b.startDate) > String(b.endDate)) {
    errors.push('startDate must be on or before endDate');
  }
  if (b.state != null && b.state !== '') {
    if (typeof b.state !== 'string' || !VALID_STATES.has(b.state as string)) {
      errors.push('state must be a valid 2-letter US state code (e.g. CA) or omitted');
    }
  }
  if (b.forecastedBookings != null) {
    const n = Number(b.forecastedBookings);
    if (isNaN(n) || !Number.isInteger(n) || n < 0) {
      errors.push('forecastedBookings must be a non-negative integer when provided');
    }
  }
  if (b.focus != null) {
    if (!Array.isArray(b.focus)) {
      errors.push('focus must be an array of BlitzFocus values');
    } else {
      const invalid = (b.focus as unknown[]).filter(f => !VALID_FOCUS.includes(f as BlitzFocus));
      if (invalid.length) {
        errors.push(`focus contains invalid values: ${invalid.join(', ')}. Valid: ${VALID_FOCUS.join(', ')}`);
      }
    }
  }
  return errors;
}
