-- Sales Ops snapshots (uelogy.com/sales-ops/reporting): one row per dataset, e.g.
-- 'scorecard' = rep counts built by scripts/load-scorecard.py from the daily data pull.
-- Rep names and numbers live here, never in the public repo. The site reads it server
-- side with the service role key behind the Sales Ops password, so RLS is on with no
-- policies: the anon key cannot touch it.

create table if not exists public.sales_ops_snapshots (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.sales_ops_snapshots enable row level security;
