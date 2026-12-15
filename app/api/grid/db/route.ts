import { isSiteAuthed } from '../../../../lib/site-auth';
import { NextRequest } from 'next/server';
import { supabaseAdmin, hasSupabaseAdmin } from '../../../../lib/supabase-admin';
import type { GridQuery } from '../../../../lib/grid-db';

// Server side of lib/grid-db.ts. The Grid and Ledger tables deny anon, so the browser
// sends a small structured query here and we replay it with the service role.
// Only the Grid and Ledger tables, a fixed set of operations, and plain column
// names are accepted.

export const dynamic = 'force-dynamic';

const TABLES = new Set([
  'grid_stages',
  'grid_types',
  'grid_tasks',
  'grid_subtasks',
  'grid_activity',
  'grid_notebook',
  'grid_task_savings',
  // The Ledger (components/ledger) shares this route.
  'budget_categories',
  'budget_payers',
  'budget_transactions',
  'budget_recurring',
]);
// grid_task_savings is a view: read only.
const READ_ONLY = new Set(['grid_task_savings']);
const OPS = new Set(['select', 'insert', 'update', 'delete']);
const IDENT = /^[a-z_][a-z0-9_]*$/;
const COLUMNS = /^(\*|[a-z_][a-z0-9_]*(\s*,\s*[a-z_][a-z0-9_]*)*)$/;

// Same gate as the /grid page: the shared site login (lib/site-auth.ts).
async function checkAuth() {
  return isSiteAuthed();
}

function fail(message: string, status = 400) {
  return Response.json({ data: null, error: { message } }, { status });
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

export async function POST(request: NextRequest) {
  if (!(await checkAuth())) return fail('unauthorized', 401);

  if (!hasSupabaseAdmin()) return fail('server missing Supabase service credentials', 500);

  let q: GridQuery;
  try {
    q = (await request.json()) as GridQuery;
  } catch {
    return fail('bad json');
  }

  if (!q || !TABLES.has(q.table)) return fail('unknown table');
  if (!OPS.has(q.op)) return fail('unknown op');
  if (q.op !== 'select' && READ_ONLY.has(q.table)) return fail('table is read only');
  if (!Array.isArray(q.filters) || !Array.isArray(q.order)) return fail('bad query shape');
  if (q.columns !== undefined && !COLUMNS.test(q.columns)) return fail('bad columns');
  for (const f of q.filters) {
    if (!f || !IDENT.test(f.col)) return fail('bad filter column');
    if (f.kind === 'eq') {
      if (f.value !== null && !['string', 'number', 'boolean'].includes(typeof f.value)) {
        return fail('bad filter value');
      }
    } else if (f.kind === 'gte' || f.kind === 'lte') {
      if (!['string', 'number'].includes(typeof f.value)) return fail('bad filter value');
    } else if (f.kind === 'is' || f.kind === 'not_is') {
      if (f.value !== null) return fail('only null is supported with is');
    } else {
      return fail('unknown filter');
    }
  }
  for (const o of q.order) {
    if (!o || !IDENT.test(o.col)) return fail('bad order column');
  }
  if (q.limit !== undefined && !(Number.isInteger(q.limit) && q.limit > 0 && q.limit <= 1000)) {
    return fail('bad limit');
  }
  // Never allow an unfiltered update or delete.
  if ((q.op === 'update' || q.op === 'delete') && q.filters.length === 0) {
    return fail('update/delete needs a filter');
  }
  if (q.op === 'insert') {
    const rows = Array.isArray(q.payload) ? q.payload : [q.payload];
    if (rows.length === 0 || !rows.every(isPlainObject)) return fail('bad insert payload');
  }
  if (q.op === 'update' && !isPlainObject(q.payload)) return fail('bad update payload');
  const payloadKeys = q.payload
    ? (Array.isArray(q.payload) ? q.payload : [q.payload]).flatMap((r) => Object.keys(r))
    : [];
  if (!payloadKeys.every((k) => IDENT.test(k))) return fail('bad payload column');

  const table = supabaseAdmin.from(q.table);

  // Build with a loose type: the supabase-js builder generics do not follow a
  // dynamic table name, and every input has been checked above.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b: any;
  switch (q.op) {
    case 'select':
      b = table.select(q.columns ?? '*');
      break;
    case 'insert':
      b = table.insert(q.payload as Record<string, unknown>[]);
      break;
    case 'update':
      b = table.update(q.payload as Record<string, unknown>);
      break;
    case 'delete':
      b = table.delete();
      break;
  }
  for (const f of q.filters) {
    if (f.kind === 'eq') b = b.eq(f.col, f.value);
    else if (f.kind === 'gte') b = b.gte(f.col, f.value);
    else if (f.kind === 'lte') b = b.lte(f.col, f.value);
    else if (f.kind === 'is') b = b.is(f.col, null);
    else b = b.not(f.col, 'is', null);
  }
  if (q.op !== 'select' && q.returning) b = b.select(q.columns ?? '*');
  for (const o of q.order) b = b.order(o.col, { ascending: o.ascending });
  if (q.limit) b = b.limit(q.limit);
  if (q.single) b = b.single();

  try {
    const { data, error } = await b;
    if (error) return Response.json({ data: null, error: { message: error.message } });
    return Response.json({ data: data ?? null, error: null });
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}
