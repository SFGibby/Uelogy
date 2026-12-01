// PATCH  /api/sales-ops/spend/ledger/[id] - edit an entry (in-memory, Phase 1)
// DELETE /api/sales-ops/spend/ledger/[id] - remove an entry (in-memory, Phase 1)
// Both require: sales_ops_auth=1 AND sales_ops_role=salesops.

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getRole } from '../../../../../../lib/sales-ops/auth';
import { MOCK_SPEND_LEDGER, getWriteBuffer, removeFromWriteBuffer } from '../../../../../../lib/sales-ops/fake-spend-data';
import type { LeadSpendEntry } from '../../../../../../lib/sales-ops/types';

export const dynamic = 'force-dynamic';

// Patch store: shadows MOCK_SPEND_LEDGER entries. Keyed by entry id.
const patches: Map<string, Partial<LeadSpendEntry>> = new Map();

// Deleted-entry ids (applies to both mock seed and write buffer).
const deleted: Set<string> = new Set();

function findEntry(id: string): LeadSpendEntry | null {
  if (deleted.has(id)) return null;
  const seed = MOCK_SPEND_LEDGER.find(e => e.id === id);
  if (seed) {
    const patch = patches.get(id);
    return patch ? { ...seed, ...patch } : seed;
  }
  const written = getWriteBuffer().find(e => e.id === id);
  return written ?? null;
}

async function checkAuth() {
  const store = await cookies();
  if (store.get('sales_ops_auth')?.value !== '1') return 'unauthed';
  const role = await getRole();
  if (role !== 'salesops') return 'forbidden';
  return 'ok';
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await checkAuth();
  if (auth === 'unauthed') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (auth === 'forbidden') return NextResponse.json({ error: 'Forbidden: Sales Ops role required' }, { status: 403 });

  const { id } = await params;
  const entry = findEntry(id);
  if (!entry) {
    return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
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
  const allowed: Array<keyof LeadSpendEntry> = ['date', 'amountUsd', 'quantity', 'note', 'region', 'team', 'rep'];
  const patch: Partial<LeadSpendEntry> = {};

  for (const key of allowed) {
    if (key in b) {
      (patch as Record<string, unknown>)[key] = b[key] ?? null;
    }
  }

  if (b.date != null && (typeof b.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.date)))) {
    return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 });
  }
  if (b.amountUsd != null && isNaN(Number(b.amountUsd))) {
    return NextResponse.json({ error: 'amountUsd must be a number' }, { status: 400 });
  }

  // For seed entries, shadow via patches map.
  // For write-buffer entries, mutate in place.
  const isSeed = !!MOCK_SPEND_LEDGER.find(e => e.id === id);
  if (isSeed) {
    const existing = patches.get(id) ?? {};
    patches.set(id, { ...existing, ...patch });
  } else {
    const buf = getWriteBuffer();
    const idx = buf.findIndex(e => e.id === id);
    if (idx >= 0) Object.assign(buf[idx], patch);
  }

  const updated = findEntry(id);
  return NextResponse.json(updated);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await checkAuth();
  if (auth === 'unauthed') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (auth === 'forbidden') return NextResponse.json({ error: 'Forbidden: Sales Ops role required' }, { status: 403 });

  const { id } = await params;
  const entry = findEntry(id);
  if (!entry) {
    return NextResponse.json({ error: 'Entry not found' }, { status: 404 });
  }

  deleted.add(id);
  // Also remove from write buffer if present there
  removeFromWriteBuffer(id);

  return NextResponse.json({ deleted: true, id });
}
