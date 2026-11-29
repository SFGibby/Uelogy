import { createClient } from '@supabase/supabase-js';

// Public endpoint -- returns only the count of open tasks.
// No auth required because the count alone reveals nothing sensitive.
// All private data stays behind /api/tasks (requires grid_auth cookie).

export const dynamic = 'force-dynamic';

// "Open" = actionable, not backlog and not done.
const OPEN_STATUSES = ['today', 'this_week', 'in_progress', 'blocked'];

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    return Response.json({ open: 0 });
  }

  try {
    const sb = createClient(url, key, { auth: { persistSession: false } });
    const { count, error } = await sb
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .in('status', OPEN_STATUSES);

    if (error) return Response.json({ open: 0 });
    return Response.json({ open: count ?? 0 });
  } catch {
    return Response.json({ open: 0 });
  }
}
