-- Private tables RLS lockdown.
-- Run in the Supabase SQL editor (paste the full file, then Run).
--
-- TABLES LOCKED DOWN (anon loses all access):
--   grid_stages, grid_types, grid_tasks, grid_subtasks,
--   grid_notebooks, grid_activities,
--   budget_categories, budget_payers, budget_recurring, budget_transactions,
--   collection, grid_task_savings, tasks
--
-- TABLES LEFT PUBLIC:
--   leaderboards -- handled in rls.sql (public read + append)
--
-- After running this, every read/write to the locked tables MUST go through
-- a server-side API route that uses SUPABASE_SERVICE_ROLE_KEY.
-- If a UI starts throwing 401/403 errors after this, a client component is
-- still calling supabase.from() on a locked table directly.
--
-- Safe to run more than once. Silently skips tables that don't exist.

do $$
declare
  t text;
  p text;
  tables text[] := array[
    'grid_stages','grid_types','grid_tasks','grid_subtasks',
    'grid_notebooks','grid_activities',
    'budget_categories','budget_payers','budget_recurring','budget_transactions',
    'collection','grid_task_savings','tasks'
  ];
  anon_policies text[] := array[
    'anon read','anon insert','anon update','anon delete','anon all'
  ];
begin
  foreach t in array tables loop
    if to_regclass(format('public.%I', t)) is not null then
      begin
        execute format('alter table %I enable row level security', t);
      exception when others then
        raise notice 'skipped % (not a table): %', t, sqlerrm;
        continue;
      end;
      foreach p in array anon_policies loop
        execute format('drop policy if exists %I on %I', p || ' ' || t, t);
      end loop;
    end if;
  end loop;
end $$;

-- Reload PostgREST schema cache so changes take effect immediately.
notify pgrst, 'reload schema';
