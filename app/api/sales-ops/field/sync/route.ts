// Field Desk shared data.
// GET  /api/sales-ops/field/sync            -> { mode: 'shared', rows, serverTime } (live rows)
// GET  /api/sales-ops/field/sync?since=ISO  -> rows changed after `since`, deletes included
// POST /api/sales-ops/field/sync { rows }                 -> upsert / soft-delete rows
// POST /api/sales-ops/field/sync { action: 'seed', rows } -> load demo rows, only when empty
// When the table is missing or Supabase is not configured the answer is
// { mode: 'local' } and the browser keeps its own copy instead.
// Needs Plot's password (plot_session cookie, lib/area-auth.ts): Plot holds real customer
// names, phones and addresses since 2026-12-29. Every request is also rate limited
// and validated. The old public 'reset' (wipe everything) action is gone.

import { NextRequest, NextResponse } from 'next/server';
import { clientKey, hit } from '../../../../../lib/sales-ops/rate-limit';
import { countLive, readRows, writeRows } from '../../../../../lib/sales-ops/field/server-store';
import { validateRow, type FieldRow } from '../../../../../lib/sales-ops/field/sync';
import { isAreaAuthed } from '../../../../../lib/area-auth';

const locked = () => NextResponse.json({ error: 'Locked' }, { status: 401 });

export const dynamic = 'force-dynamic';

const MAX_LIVE_ROWS = 60_000;
let liveCache: { n: number; at: number } | null = null;

function limited(retryAfterMs: number) {
  return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': String(Math.ceil(retryAfterMs / 1000)) } });
}

function fail(missing: boolean, error: string) {
  if (missing) return NextResponse.json({ mode: 'local' });
  console.error('[field-sync]', error);
  return NextResponse.json({ error: 'Storage error' }, { status: 502 });
}

export async function GET(req: NextRequest) {
  if (!(await isAreaAuthed('plot'))) return locked();
  const rl = hit(`field-get:${clientKey(req)}`, 60, 60_000);
  if (!rl.ok) return limited(rl.retryAfterMs);

  const sinceRaw = req.nextUrl.searchParams.get('since');
  let since: string | undefined;
  if (sinceRaw) {
    const t = Date.parse(sinceRaw);
    if (Number.isNaN(t)) return NextResponse.json({ error: 'Bad since' }, { status: 400 });
    since = new Date(t).toISOString();
  }
  const serverTime = new Date().toISOString();
  const res = await readRows(since);
  if (!res.ok) return fail(res.missing, res.error);
  return NextResponse.json({ mode: 'shared', rows: res.value, serverTime }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  if (!(await isAreaAuthed('plot'))) return locked();
  const ip = clientKey(req);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Body must be an object' }, { status: 400 });
  const b = body as Record<string, unknown>;
  const action = b.action ?? 'write';

  if (action !== 'write' && action !== 'seed') return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  const seed = action === 'seed';

  const rl = seed ? hit(`field-seed:${ip}`, 6, 10 * 60_000) : hit(`field-post:${ip}`, 240, 60_000);
  if (!rl.ok) return limited(rl.retryAfterMs);

  if (!Array.isArray(b.rows)) return NextResponse.json({ error: 'rows must be an array' }, { status: 400 });
  const max = seed ? 3000 : 200;
  if (b.rows.length === 0) return NextResponse.json({ ok: true, written: 0 });
  if (b.rows.length > max) return NextResponse.json({ error: `At most ${max} rows per request` }, { status: 413 });

  const rows: FieldRow[] = [];
  for (const r of b.rows) {
    const v = validateRow(r);
    if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
    rows.push(v.row);
  }

  // Seeding only happens into an empty table, so two browsers opening the
  // page at once cannot stack demo data on top of real entries.
  if (seed || !liveCache || Date.now() - liveCache.at > 60_000) {
    const c = await countLive();
    if (!c.ok) return fail(c.missing, c.error);
    liveCache = { n: c.value, at: Date.now() };
    if (seed && c.value > 0) return NextResponse.json({ ok: true, seeded: false });
  }
  if (!seed && liveCache.n > MAX_LIVE_ROWS) return NextResponse.json({ error: 'Storage is full' }, { status: 507 });

  const res = await writeRows(rows);
  if (!res.ok) return fail(res.missing, res.error);
  liveCache.n += rows.filter(r => !r.deleted).length;
  return NextResponse.json({ ok: true, written: res.value, seeded: seed || undefined });
}
