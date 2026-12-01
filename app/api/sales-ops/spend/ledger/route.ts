// GET  /api/sales-ops/spend/ledger?source=src-a  -> LeadSpendEntry[]
// POST /api/sales-ops/spend/ledger               -> create new entry (in-memory)
// Both require: sales_ops_auth=1 AND sales_ops_role=salesops.
// Writes are in-memory only (Phase 1 / mock). No DB persistence until WIN port.

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getRole } from '../../../../../lib/sales-ops/auth';
import { MOCK_SPEND_LEDGER, getWriteBuffer, pushToWriteBuffer } from '../../../../../lib/sales-ops/fake-spend-data';
import type { LeadSpendEntry } from '../../../../../lib/sales-ops/types';

export const dynamic = 'force-dynamic';

function allEntries(): LeadSpendEntry[] {
  return [...MOCK_SPEND_LEDGER, ...getWriteBuffer()];
}

function authed(store: Awaited<ReturnType<typeof cookies>>) {
  return store.get('sales_ops_auth')?.value === '1';
}

export async function GET(req: NextRequest) {
  const store = await cookies();
  if (!authed(store)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const role = await getRole();
  if (role !== 'salesops') return NextResponse.json({ error: 'Forbidden: Sales Ops role required' }, { status: 403 });

  const source = req.nextUrl.searchParams.get('source');
  const page = Math.max(1, parseInt(req.nextUrl.searchParams.get('page') ?? '1', 10));
  const perPage = 25;

  let entries = allEntries().filter(e => !source || e.source === source);
  // Sort newest first
  entries = entries.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const total = entries.length;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const slice = entries.slice((page - 1) * perPage, page * perPage);

  return NextResponse.json({ entries: slice, total, page, totalPages });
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

  const errors = validateEntry(body);
  if (errors.length) return NextResponse.json({ error: errors.join('; ') }, { status: 400 });

  const raw = body as Record<string, unknown>;
  const entry: LeadSpendEntry = {
    id: `sl-w-${Date.now()}`,
    source: String(raw.source),
    date: String(raw.date),
    amountUsd: Number(raw.amountUsd),
    quantity: raw.quantity != null ? Number(raw.quantity) : null,
    note: String(raw.note ?? ''),
    region: raw.region != null ? String(raw.region) : null,
    team: raw.team != null ? String(raw.team) : null,
    rep: raw.rep != null ? String(raw.rep) : null,
    enteredBy: 'Sales Ops',
  };

  pushToWriteBuffer(entry);
  return NextResponse.json(entry, { status: 201 });
}

function validateEntry(body: unknown): string[] {
  const errors: string[] = [];
  if (!body || typeof body !== 'object') {
    return ['Request body must be a JSON object'];
  }
  const b = body as Record<string, unknown>;
  if (!b.source || typeof b.source !== 'string') errors.push('source is required (string)');
  if (!b.date || typeof b.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) {
    errors.push('date is required (YYYY-MM-DD)');
  }
  if (b.amountUsd == null || isNaN(Number(b.amountUsd))) errors.push('amountUsd is required (number)');
  return errors;
}
