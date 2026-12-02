// PATCH  /api/sales-ops/blitzes/[id]  -> edit blitz in Supabase
// DELETE /api/sales-ops/blitzes/[id]  -> delete blitz from Supabase
// Source of truth is now the Supabase blitzes table (not the in-memory write buffer).
// Both require salesops role.
// BYPASS_ROLE_GATE is respected from lib/sales-ops/config.ts.

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getRole } from '../../../../../lib/sales-ops/auth';
import {
  updateBlitz,
  deleteBlitz,
} from '../../../../../lib/sales-ops/blitz-store';
import type { BlitzFocus } from '../../../../../lib/sales-ops/types';

export const dynamic = 'force-dynamic';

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

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const store = await cookies();
  if (!authed(store)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const role = await getRole();
  if (role !== 'salesops') return NextResponse.json({ error: 'Forbidden: Sales Ops role required' }, { status: 403 });

  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Request body must be a JSON object' }, { status: 400 });
  }

  const raw = body as Record<string, unknown>;

  // Validate partial update fields if present
  const errors: string[] = [];
  if (raw.startDate != null && (typeof raw.startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.startDate as string))) {
    errors.push('startDate must be YYYY-MM-DD');
  }
  if (raw.endDate != null && (typeof raw.endDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.endDate as string))) {
    errors.push('endDate must be YYYY-MM-DD');
  }
  if (raw.state != null && raw.state !== '') {
    if (typeof raw.state !== 'string' || !VALID_STATES.has(raw.state as string)) {
      errors.push('state must be a valid 2-letter US state code (e.g. CA) or omitted');
    }
  }
  if (raw.forecastedBookings != null) {
    const n = Number(raw.forecastedBookings);
    if (isNaN(n) || !Number.isInteger(n) || n < 0) {
      errors.push('forecastedBookings must be a non-negative integer');
    }
  }
  if (raw.focus != null) {
    if (!Array.isArray(raw.focus)) {
      errors.push('focus must be an array of BlitzFocus values');
    } else {
      const invalid = (raw.focus as unknown[]).filter(f => !VALID_FOCUS.includes(f as BlitzFocus));
      if (invalid.length) {
        errors.push(`focus contains invalid values: ${invalid.join(', ')}. Valid: ${VALID_FOCUS.join(', ')}`);
      }
    }
  }
  if (errors.length) return NextResponse.json({ error: errors.join('; ') }, { status: 400 });

  const result = await updateBlitz(id, raw as Parameters<typeof updateBlitz>[1]);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error ?? `Blitz ${id} not found` },
      { status: result.error === 'Not found' ? 404 : 500 },
    );
  }

  return NextResponse.json(result.blitz);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const store = await cookies();
  if (!authed(store)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const role = await getRole();
  if (role !== 'salesops') return NextResponse.json({ error: 'Forbidden: Sales Ops role required' }, { status: 403 });

  const { id } = await params;
  const result = await deleteBlitz(id);
  if (!result.ok) {
    return NextResponse.json({ error: result.error ?? `Blitz ${id} not found` }, { status: 500 });
  }

  return NextResponse.json({ deleted: true, id });
}
