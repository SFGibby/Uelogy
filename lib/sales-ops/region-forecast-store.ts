// Server-side forecast store backed by Supabase region_forecasts table.
// Do NOT import from client components; this uses the service role key.
//
// Key scheme: `${region}|${windowKey}` (see manualForecastKey below)
// e.g. "Precision|2026-W49" or "Precision|2026-Q4"
import { supabaseAdmin } from '../supabase-admin';

// Forecast map key. With a vertical the key becomes
// `${region}|${windowKey}:${vertical}` so product-level forecasts stay apart
// from the region-level one. Supabase stores the part after `|` in window_key.
export function manualForecastKey(region: string, windowKey: string, vertical?: string | null): string {
  const base = `${region}|${windowKey}`;
  return vertical ? `${base}:${vertical}` : base;
}

// Renamed regions. Rows saved under the old name still count for the new one;
// a row saved under the new name wins. Division names follow the org chart (Sam 2026-12-30).
const REGION_ALIASES: Record<string, string> = {
  'Guzman Division': 'Guzman',
  'BRS/Guzman': 'Guzman',
  "Solar's Dead": '212 (Stout/Walker)',
  Precision: 'Ganley',
  'Bouknight / Revo': 'Nielsen (Revo, Bouknight)',
  'Rising Tide': 'Rising Tide (Shillig/Thakur)',
};

// Fetch all forecast rows and return them as a Map<`region|windowKey`, forecast>.
// Returns an empty map if Supabase is unreachable or env is not set.
export async function fetchAllForecasts(): Promise<Map<string, number>> {
  const { data, error } = await supabaseAdmin
    .from('region_forecasts')
    .select('region,window_key,forecast');
  if (error) {
    console.error('[region-forecast-store] fetchAll error:', error.message);
    return new Map();
  }
  const m = new Map<string, number>();
  const aliased: Array<[string, number]> = [];
  for (const row of data ?? []) {
    if (row.forecast == null) continue;
    const renamed = REGION_ALIASES[row.region as string];
    if (renamed) aliased.push([`${renamed}|${row.window_key}`, row.forecast as number]);
    else m.set(`${row.region}|${row.window_key}`, row.forecast as number);
  }
  for (const [k, v] of aliased) if (!m.has(k)) m.set(k, v);
  return m;
}

// Fetch a single forecast value. Returns null if not found or on error.
export async function fetchForecast(region: string, windowKey: string): Promise<number | null> {
  const { data, error } = await supabaseAdmin
    .from('region_forecasts')
    .select('forecast')
    .eq('region', region)
    .eq('window_key', windowKey)
    .maybeSingle();
  if (error || !data) return null;
  return (data.forecast as number | null) ?? null;
}

// Persist a forecast. Null deletes the row; a number upserts it.
export async function saveForecast(
  region: string,
  windowKey: string,
  forecast: number | null,
): Promise<{ ok: boolean; error?: string }> {
  if (forecast == null) {
    const { error } = await supabaseAdmin
      .from('region_forecasts')
      .delete()
      .eq('region', region)
      .eq('window_key', windowKey);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }
  const { error } = await supabaseAdmin
    .from('region_forecasts')
    .upsert({ region, window_key: windowKey, forecast, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// Remove every product-level forecast (`${windowKey}:${vertical}`) for a region.
// Used when the region-level number is edited: the region total is the sum of
// product forecasts whenever any exist, so a region edit has to replace them or
// the old sum keeps showing (Sam could not zero Bouknight / Revo for W51).
export async function clearVerticalForecasts(
  region: string,
  windowKey: string,
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await supabaseAdmin
    .from('region_forecasts')
    .delete()
    .eq('region', region)
    .like('window_key', `${windowKey}:%`);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
