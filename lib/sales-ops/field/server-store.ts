// Field Desk shared store, server side. Talks to Supabase `field_records`
// with the service role key. Do NOT import from client components.

import { supabaseAdmin } from '../supabase-admin';
import type { FieldRow } from './sync';

const TABLE = 'field_records';
const PAGE = 1000;

export type StoreResult<T> = { ok: true; value: T } | { ok: false; missing: boolean; error: string };

function missingTable(code?: string, message?: string): boolean {
  return code === 'PGRST205' || code === '42P01' || /field_records/.test(message ?? '') && /not find|does not exist/i.test(message ?? '');
}

// Dev-only stand-in for the table so the shared path can be exercised
// locally before the SQL has been run. Never active in production.
const MEMORY = process.env.FIELD_DESK_MEMORY_STORE === '1' && process.env.NODE_ENV !== 'production';
const mem = new Map<string, FieldRow & { updated_at: string; deleted: boolean }>();
let memClock = 0;
function memNow(): string {
  memClock = Math.max(memClock + 1, Date.now());
  return new Date(memClock).toISOString();
}

function configured(): boolean {
  return !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
}

// All rows (live only) or rows changed after `since` (including deletes).
export async function readRows(since?: string): Promise<StoreResult<FieldRow[]>> {
  if (MEMORY) {
    const all = Array.from(mem.values()).sort((a, b) => a.updated_at.localeCompare(b.updated_at));
    return { ok: true, value: since ? all.filter(r => r.updated_at > since) : all.filter(r => !r.deleted) };
  }
  if (!configured()) return { ok: false, missing: true, error: 'not configured' };
  const out: FieldRow[] = [];
  for (let from = 0; from < 200_000; from += PAGE) {
    let q = supabaseAdmin.from(TABLE).select('collection,id,data,deleted,updated_at').order('updated_at', { ascending: true }).order('id').range(from, from + PAGE - 1);
    if (since) q = q.gt('updated_at', since);
    else q = q.eq('deleted', false);
    const { data, error } = await q;
    if (error) return { ok: false, missing: missingTable(error.code, error.message), error: error.message };
    for (const r of data ?? []) out.push(r as FieldRow);
    if (!data || data.length < PAGE) break;
  }
  return { ok: true, value: out };
}

export async function countLive(): Promise<StoreResult<number>> {
  if (MEMORY) return { ok: true, value: Array.from(mem.values()).filter(r => !r.deleted).length };
  if (!configured()) return { ok: false, missing: true, error: 'not configured' };
  const { count, error } = await supabaseAdmin.from(TABLE).select('id', { count: 'exact', head: true }).eq('deleted', false);
  if (error) return { ok: false, missing: missingTable(error.code, error.message), error: error.message };
  return { ok: true, value: count ?? 0 };
}

export async function writeRows(rows: FieldRow[]): Promise<StoreResult<number>> {
  if (MEMORY) {
    const t = memNow();
    for (const r of rows) mem.set(`${r.collection}|${r.id}`, { collection: r.collection, id: r.id, data: r.deleted ? {} : r.data, deleted: !!r.deleted, updated_at: t });
    return { ok: true, value: rows.length };
  }
  if (!configured()) return { ok: false, missing: true, error: 'not configured' };
  const now = new Date().toISOString();
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500).map(r => ({
      collection: r.collection,
      id: r.id,
      data: r.deleted ? {} : r.data,
      deleted: !!r.deleted,
      updated_at: now,
    }));
    const { error } = await supabaseAdmin.from(TABLE).upsert(chunk, { onConflict: 'collection,id' });
    if (error) return { ok: false, missing: missingTable(error.code, error.message), error: error.message };
  }
  return { ok: true, value: rows.length };
}

// Soft-delete everything so open browsers see the wipe on their next poll.
export async function wipeAll(): Promise<StoreResult<number>> {
  if (MEMORY) {
    const t = memNow();
    for (const r of mem.values()) if (!r.deleted) { r.deleted = true; r.data = {}; r.updated_at = t; }
    return { ok: true, value: 0 };
  }
  if (!configured()) return { ok: false, missing: true, error: 'not configured' };
  const { error } = await supabaseAdmin.from(TABLE).update({ deleted: true, data: {}, updated_at: new Date().toISOString() }).eq('deleted', false);
  if (error) return { ok: false, missing: missingTable(error.code, error.message), error: error.message };
  return { ok: true, value: 0 };
}
