// PATCH /api/sales-ops/leads/[id]/revenue
// Inline edit of lead.revenue. Open, no login (see lib/sales-ops/config.ts).
// Only writes if MOCK_MODE is true. Returns 400 otherwise.
// In-memory only (Phase 1). Phase 2 / WIN port wires real persistence.

import { NextRequest, NextResponse } from 'next/server';
import { MOCK_MODE } from '../../../../../../lib/sales-ops/config';
import { MOCK_LEADS } from '../../../../../../lib/sales-ops/fake-spend-data';

export const dynamic = 'force-dynamic';

// In-memory revenue overrides. Keyed by lead id. Resets on server restart.
const revenueOverrides: Map<string, number | null> = new Map();

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!MOCK_MODE) {
    return NextResponse.json(
      { error: 'Revenue is server-computed in production. Set MOCK_MODE=true to enable inline edit.' },
      { status: 400 },
    );
  }

  const { id } = await params;
  const lead = MOCK_LEADS.find(l => l.id === id);
  if (!lead) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  }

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
  if (!('revenue' in b)) {
    return NextResponse.json({ error: 'revenue field is required' }, { status: 400 });
  }

  const rawRevenue = b.revenue;
  if (rawRevenue !== null && isNaN(Number(rawRevenue))) {
    return NextResponse.json({ error: 'revenue must be a number or null' }, { status: 400 });
  }

  const newRevenue = rawRevenue === null ? null : Number(rawRevenue);
  revenueOverrides.set(id, newRevenue);

  return NextResponse.json({ id, revenue: newRevenue });
}
