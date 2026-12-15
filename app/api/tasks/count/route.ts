import { createClient } from '@supabase/supabase-js';

// Public endpoint -- returns only the count of open tasks on The Grid.
// No auth required because the count alone reveals nothing sensitive.
// Feeds the Grid cabinet badge on the home page (components/site/SamsInterior.tsx).
// All task data stays behind /api/grid/db (requires the site login).

export const dynamic = 'force-dynamic';

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return Response.json({ open: 0 });
  }

  try {
    const sb = createClient(url, key, { auth: { persistSession: false } });
    // "Open" = on the board, not in the Bin.
    const { count, error } = await sb
      .from('grid_tasks')
      .select('id', { count: 'exact', head: true })
      .is('archived_at', null);

    if (error) return Response.json({ open: 0 });
    return Response.json({ open: count ?? 0 });
  } catch {
    return Response.json({ open: 0 });
  }
}
