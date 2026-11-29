-- HQ tasks table: cross-lane project/priority/task board for all of Samuel's lanes.
-- Run once in Supabase SQL editor. Idempotent (uses IF NOT EXISTS).
-- Lanes: work, alf-sites, rsu, uelogy, personal, planning
-- Statuses: backlog, today, this_week, in_progress, blocked, done
-- Priority: 1 = P0 (critical), 2 = P1 (normal), 3 = P2 (low)

create table if not exists tasks (
  id           uuid        primary key default gen_random_uuid(),
  title        text        not null,
  details      text,
  lane         text        not null
                           check (lane in ('work','alf-sites','rsu','uelogy','personal','planning')),
  project      text,
  status       text        not null default 'backlog'
                           check (status in ('backlog','today','this_week','in_progress','blocked','done')),
  priority     int         not null default 2
                           check (priority between 1 and 3),
  blocker      text,
  source       text        not null default 'hq'
                           check (source in ('hq','imessage','manual','hq_removed')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists tasks_status_idx   on tasks(status);
create index if not exists tasks_lane_idx     on tasks(lane);
create index if not exists tasks_priority_idx on tasks(priority);

-- Trigger to bump updated_at on any update.
create or replace function tasks_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tasks_touch on tasks;
create trigger tasks_touch
  before update on tasks
  for each row execute function tasks_touch_updated_at();

-- RLS: enable row level security.
-- Service role has full access (bypasses RLS by default).
-- Anon role has no access to this table.
alter table tasks enable row level security;

drop policy if exists "tasks service role full access" on tasks;
create policy "tasks service role full access"
  on tasks
  for all
  to service_role
  using (true)
  with check (true);

-- Explicitly deny anon (no policy = no access, but be explicit).
drop policy if exists "tasks anon no access" on tasks;
-- (no policy needed for anon deny; RLS on + no anon policy = anon blocked)
