-- Field Desk shared saving (uelogy.com/sales-ops/field).
-- One generic table: every knock, home, visit, call, deal, lead, campaign,
-- teammate and settings doc is one row, keyed by (collection, id).
-- The site reads and writes it server side with the service role key, so RLS
-- is on with no policies: the anon key cannot touch it.

create table if not exists public.field_records (
  collection text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  deleted boolean not null default false,
  primary key (collection, id)
);

create index if not exists field_records_updated_at_idx on public.field_records (updated_at);

alter table public.field_records enable row level security;
