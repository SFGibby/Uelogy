import { supabaseAdmin, hasSupabaseAdmin } from '../../../../lib/supabase-admin';

// Public endpoint -- returns only the count of open tasks on The Grid.
// No auth required because the count alone reveals nothing sensitive.
// Feeds the Grid cabinet badge on the home page (components/site/SamsInterior.tsx).
// All task data stays behind /api/grid/db (requires the site login).

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!hasSupabaseAdmin()) {
    return Response.json({ open: 0 });
  }

  try {
    // "Open" = on the board, not in the Bin.
    const { count, error } = await supabaseAdmin
      .from('grid_tasks')
      .select('id', { count: 'exact', head: true })
      .is('archived_at', null);

    if (error) return Response.json({ open: 0 });
    return Response.json({ open: count ?? 0 });
  } catch {
    return Response.json({ open: 0 });
  }
}
