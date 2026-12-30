-- Private lead details for the Lead page click-through (address only).
-- Run once in the Supabase SQL editor. Safe to run again.
-- Service role only: the browser anon key can't read or write it. The page reads it
-- server-side, and only for someone signed in with the site login.
create table if not exists lead_contacts (
  lead_id    text primary key,
  address    text,
  city       text,
  zip        text,
  state      text,
  updated_at timestamptz not null default now()
);
alter table lead_contacts enable row level security;
revoke all on lead_contacts from anon, authenticated;
