// Server-only blitz store backed by Supabase blitzes table.
// Do NOT import from client components.
import { supabaseAdmin } from '../supabase-admin';
import type { BlitzEntry, BlitzFocus } from './types';

// Convert a Supabase row shape (snake_case, nullable) into a BlitzEntry.
function toBlitzEntry(row: Record<string, unknown>): BlitzEntry {
  return {
    id: row.id as string,
    region: row.region as string,
    state: (row.state as string | null) ?? null,
    startDate: (row.start_date as string | null) ?? undefined,
    endDate: (row.end_date as string | null) ?? undefined,
    forecastedBookings: (row.forecasted_bookings as number | null) ?? null,
    focus: ((row.focus as BlitzFocus[] | null) ?? []),
  };
}

export async function fetchAllBlitzes(): Promise<BlitzEntry[]> {
  const { data, error } = await supabaseAdmin
    .from('blitzes')
    .select('*')
    .order('start_date', { ascending: true, nullsFirst: false });
  if (error) {
    console.error('[blitz-store] fetchAll error:', error.message);
    return [];
  }
  return (data ?? []).map(toBlitzEntry);
}

export async function createBlitz(
  input: Omit<BlitzEntry, 'id'>,
): Promise<{ ok: boolean; blitz?: BlitzEntry; error?: string }> {
  const row = {
    region: input.region,
    state: input.state ?? null,
    start_date: input.startDate ?? null,
    end_date: input.endDate ?? null,
    forecasted_bookings: input.forecastedBookings ?? null,
    focus: input.focus ?? [],
  };
  const { data, error } = await supabaseAdmin
    .from('blitzes')
    .insert(row)
    .select('*')
    .single();
  if (error || !data) return { ok: false, error: error?.message ?? 'Unknown' };
  return { ok: true, blitz: toBlitzEntry(data as Record<string, unknown>) };
}

export async function updateBlitz(
  id: string,
  patch: Partial<Omit<BlitzEntry, 'id'>>,
): Promise<{ ok: boolean; blitz?: BlitzEntry; error?: string }> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if ('region' in patch)             row.region = patch.region;
  if ('state' in patch)              row.state = patch.state ?? null;
  if ('startDate' in patch)          row.start_date = patch.startDate ?? null;
  if ('endDate' in patch)            row.end_date = patch.endDate ?? null;
  if ('forecastedBookings' in patch) row.forecasted_bookings = patch.forecastedBookings ?? null;
  if ('focus' in patch)              row.focus = patch.focus ?? [];

  const { data, error } = await supabaseAdmin
    .from('blitzes')
    .update(row)
    .eq('id', id)
    .select('*')
    .single();
  if (error || !data) return { ok: false, error: error?.message ?? 'Not found' };
  return { ok: true, blitz: toBlitzEntry(data as Record<string, unknown>) };
}

export async function deleteBlitz(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabaseAdmin
    .from('blitzes')
    .delete()
    .eq('id', id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
