-- region_forecasts: persists Samuel's manual per-region booking count forecasts.
-- Run once in the Supabase SQL editor. Idempotent (uses IF NOT EXISTS / OR REPLACE).
-- Primary key: (region, window_key) -- e.g. ('Movement', '2026-W49')
-- forecast is an integer booking count. NULL means the row was cleared (should not
-- appear in practice since the API deletes rows on null; kept nullable for safety).
-- updated_at is refreshed on every upsert by the application layer.

create table if not exists region_forecasts (
  region      text not null,
  window_key  text not null,
  forecast    int,
  updated_at  timestamptz not null default now(),
  primary key (region, window_key)
);

-- Indexes for the common query patterns
create index if not exists region_forecasts_region_idx on region_forecasts(region);
create index if not exists region_forecasts_window_idx on region_forecasts(window_key);

-- RLS: enable, then drop any stale anon policies from earlier runs.
alter table region_forecasts enable row level security;

do $$ begin
  drop policy if exists "anon read region_forecasts"   on region_forecasts;
  drop policy if exists "anon insert region_forecasts" on region_forecasts;
  drop policy if exists "anon update region_forecasts" on region_forecasts;
  drop policy if exists "anon delete region_forecasts" on region_forecasts;
exception when others then null;
end $$;

-- Service role bypasses RLS automatically. No explicit policy needed.
-- Anon has no policy = no access. All reads and writes go through API routes
-- that use SUPABASE_SERVICE_ROLE_KEY.

-- Reload PostgREST schema cache.
notify pgrst, 'reload schema';
