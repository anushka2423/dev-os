-- ContractIQ: security baseline. Idempotent; safe to run after docs/specs/supabase-schema.sql.
-- Paste into the Supabase SQL Editor.

create table if not exists public.rate_limit_events (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users(id) on delete cascade,
  action     text        not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_rate_limit_events_lookup
  on public.rate_limit_events (user_id, action, created_at desc);

-- Row Level Security on every table (no-op when already enabled).
alter table if exists public.profiles          enable row level security;
alter table if exists public.contracts         enable row level security;
alter table if exists public.custom_key_terms  enable row level security;
alter table if exists public.key_terms         enable row level security;
alter table if exists public.chat_sessions     enable row level security;
alter table if exists public.chat_messages     enable row level security;
alter table if exists public.user_feedback     enable row level security;
alter table if exists public.rate_limit_events enable row level security;

-- rate_limit_events: no user-facing policies on purpose. Only the service role
-- (createAdminClient) can read or write it, so users cannot reset their own counters.

-- The contracts bucket must stay private (signed URLs only).
update storage.buckets set public = false where id = 'contracts';
