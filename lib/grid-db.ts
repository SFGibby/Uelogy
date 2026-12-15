// Browser-side data access for The Grid and the Ledger.
//
// The grid_* and budget_* tables are locked to the service role (see
// supabase/private-tables-lockdown.sql), so the anon client sees nothing.
// This module mimics the small slice of the supabase-js query builder the
// Grid and Ledger components use, but every query is shipped to /api/grid/db, which
// checks the site login and replays it with the service role.
//
// Supported: select / insert / update / delete, eq, gte, lte, is, not(col,'is',null),
// order, limit, single. Storage (attachments) still uses the public bucket
// through the anon client.

import { supabase } from './supabase';

export type GridOp = 'select' | 'insert' | 'update' | 'delete';
export type GridFilter =
  | { kind: 'eq'; col: string; value: string | number | boolean | null }
  | { kind: 'is'; col: string; value: null }
  | { kind: 'not_is'; col: string; value: null }
  | { kind: 'gte'; col: string; value: string | number }
  | { kind: 'lte'; col: string; value: string | number };

export interface GridQuery {
  table: string;
  op: GridOp;
  columns?: string;
  returning?: boolean;
  payload?: Record<string, unknown> | Record<string, unknown>[];
  filters: GridFilter[];
  order: { col: string; ascending: boolean }[];
  limit?: number;
  single?: boolean;
}

export interface GridResult<T = unknown> {
  data: T | null;
  error: { message: string } | null;
}

const TIMEOUT_MS = 10000;

async function run<T>(q: GridQuery): Promise<GridResult<T>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('/api/grid/db', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(q),
      signal: ctrl.signal,
      cache: 'no-store',
    });
    const body = (await res.json().catch(() => null)) as GridResult<T> | null;
    if (!res.ok || !body) {
      const msg = body?.error?.message ?? `grid request failed (${res.status})`;
      console.error('[grid-db]', q.table, q.op, msg);
      return { data: null, error: { message: msg } };
    }
    if (body.error) console.error('[grid-db]', q.table, q.op, body.error.message);
    return body;
  } catch (e) {
    const msg = ctrl.signal.aborted
      ? 'grid request timed out'
      : e instanceof Error
        ? e.message
        : String(e);
    console.error('[grid-db]', q.table, q.op, msg);
    return { data: null, error: { message: msg } };
  } finally {
    clearTimeout(timer);
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
class GridQueryBuilder<T = any> implements PromiseLike<GridResult<T>> {
  private q: GridQuery;

  constructor(table: string) {
    this.q = { table, op: 'select', filters: [], order: [] };
  }

  select(columns = '*') {
    if (this.q.op === 'select') this.q.columns = columns;
    else this.q.returning = true;
    return this;
  }
  insert(payload: Record<string, unknown> | Record<string, unknown>[]) {
    this.q.op = 'insert';
    this.q.payload = payload;
    return this;
  }
  update(payload: Record<string, unknown>) {
    this.q.op = 'update';
    this.q.payload = payload;
    return this;
  }
  delete() {
    this.q.op = 'delete';
    return this;
  }
  eq(col: string, value: string | number | boolean | null) {
    this.q.filters.push({ kind: 'eq', col, value });
    return this;
  }
  is(col: string, value: null) {
    this.q.filters.push({ kind: 'is', col, value });
    return this;
  }
  gte(col: string, value: string | number) {
    this.q.filters.push({ kind: 'gte', col, value });
    return this;
  }
  lte(col: string, value: string | number) {
    this.q.filters.push({ kind: 'lte', col, value });
    return this;
  }
  not(col: string, operator: 'is', value: null) {
    if (operator !== 'is') throw new Error('grid-db: only not(col, "is", null) is supported');
    this.q.filters.push({ kind: 'not_is', col, value });
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.q.order.push({ col, ascending: opts?.ascending ?? true });
    return this;
  }
  limit(n: number) {
    this.q.limit = n;
    return this;
  }
  single() {
    this.q.single = true;
    return this;
  }

  then<R1 = GridResult<T>, R2 = never>(
    onfulfilled?: ((value: GridResult<T>) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return run<T>(this.q).then(onfulfilled, onrejected);
  }
}

export const gridDb = {
  from(table: string) {
    return new GridQueryBuilder(table);
  },
  storage: supabase.storage,
};
