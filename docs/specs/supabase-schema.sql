-- ContractIQ database schema. Paste into the Supabase SQL Editor and run. Safe to re-run.
-- Single source of truth: application code uses these table and column names verbatim.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared trigger function
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- contracts
-- ---------------------------------------------------------------------------
create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  contract_type text not null check (contract_type in ('NDA', 'MSA')),
  detected_type text check (detected_type in ('NDA', 'MSA', 'OTHER')),
  status text not null default 'uploaded' check (status in ('uploaded', 'processing', 'completed', 'error')),
  error_message text,
  file_path text,
  file_size_bytes integer not null check (file_size_bytes > 0 and file_size_bytes <= 10485760),
  page_count smallint not null check (page_count between 1 and 20),
  word_count integer not null check (word_count >= 100),
  token_estimate integer not null check (token_estimate <= 15000),
  contract_text text not null,
  prompt_version text,
  tokens_in integer,
  tokens_out integer,
  processing_ms integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_accessed_at timestamptz not null default now()
);

create index if not exists contracts_user_id_created_at_idx on public.contracts (user_id, created_at desc);
create index if not exists contracts_user_id_contract_type_idx on public.contracts (user_id, contract_type);

drop trigger if exists contracts_set_updated_at on public.contracts;
create trigger contracts_set_updated_at
  before update on public.contracts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- custom_key_terms
-- ---------------------------------------------------------------------------
create table if not exists public.custom_key_terms (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  term_name text not null check (char_length(term_name) between 2 and 80),
  is_manual boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists custom_key_terms_contract_term_idx
  on public.custom_key_terms (contract_id, lower(term_name));

create or replace function public.enforce_max_custom_terms()
returns trigger
language plpgsql
as $$
begin
  if (select count(*) from public.custom_key_terms where contract_id = new.contract_id) >= 5 then
    raise exception 'A contract can have at most 5 custom key terms';
  end if;
  return new;
end;
$$;

drop trigger if exists custom_key_terms_max_five on public.custom_key_terms;
create trigger custom_key_terms_max_five
  before insert on public.custom_key_terms
  for each row execute function public.enforce_max_custom_terms();

-- ---------------------------------------------------------------------------
-- key_terms
-- ---------------------------------------------------------------------------
create table if not exists public.key_terms (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  term_name text not null,
  is_custom boolean not null default false,
  original_value text,
  edited_value text,
  is_edited boolean not null default false,
  page_number smallint check (page_number is null or page_number >= 1),
  confidence_score smallint not null check (confidence_score between 0 and 100),
  source_sentence text,
  sort_order smallint not null default 0,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (contract_id, term_name)
);

create index if not exists key_terms_contract_id_sort_order_idx on public.key_terms (contract_id, sort_order);
create index if not exists key_terms_user_id_idx on public.key_terms (user_id);

drop trigger if exists key_terms_set_updated_at on public.key_terms;
create trigger key_terms_set_updated_at
  before update on public.key_terms
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- chat_sessions / chat_messages
-- ---------------------------------------------------------------------------
create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null unique references public.contracts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists chat_sessions_set_updated_at on public.chat_sessions;
create trigger chat_sessions_set_updated_at
  before update on public.chat_sessions
  for each row execute function public.set_updated_at();

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 8000),
  cited_pages smallint[] not null default '{}',
  query_class text check (query_class in ('contract', 'history', 'both')),
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_session_id_created_at_idx on public.chat_messages (session_id, created_at asc);

-- ---------------------------------------------------------------------------
-- user_feedback
-- ---------------------------------------------------------------------------
create table if not exists public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  contract_id uuid not null references public.contracts (id) on delete cascade,
  rating text not null check (rating in ('up', 'down')),
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, contract_id)
);

drop trigger if exists user_feedback_set_updated_at on public.user_feedback;
create trigger user_feedback_set_updated_at
  before update on public.user_feedback
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- rate_limit_events (service role only: RLS on, no user policies)
-- ---------------------------------------------------------------------------
create table if not exists public.rate_limit_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);

create index if not exists rate_limit_events_user_action_created_idx
  on public.rate_limit_events (user_id, action, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.contracts enable row level security;
alter table public.custom_key_terms enable row level security;
alter table public.key_terms enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.user_feedback enable row level security;
alter table public.rate_limit_events enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select using (id = auth.uid());
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- contracts: users read and delete their own; the server (service role) creates and updates them
drop policy if exists "contracts_select_own" on public.contracts;
create policy "contracts_select_own" on public.contracts for select using (user_id = auth.uid());
drop policy if exists "contracts_delete_own" on public.contracts;
create policy "contracts_delete_own" on public.contracts for delete using (user_id = auth.uid());

-- custom_key_terms: read-only for users
drop policy if exists "custom_key_terms_select_own" on public.custom_key_terms;
create policy "custom_key_terms_select_own" on public.custom_key_terms for select using (user_id = auth.uid());

-- key_terms: users read their own and edit only the edit columns (column grants below)
drop policy if exists "key_terms_select_own" on public.key_terms;
create policy "key_terms_select_own" on public.key_terms for select using (user_id = auth.uid());
drop policy if exists "key_terms_update_own" on public.key_terms;
create policy "key_terms_update_own" on public.key_terms for update using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke update on public.key_terms from anon, authenticated;
grant update (edited_value, is_edited, edited_at) on public.key_terms to authenticated;

-- chat: read-only for users; the server writes messages
drop policy if exists "chat_sessions_select_own" on public.chat_sessions;
create policy "chat_sessions_select_own" on public.chat_sessions for select using (user_id = auth.uid());
drop policy if exists "chat_messages_select_own" on public.chat_messages;
create policy "chat_messages_select_own" on public.chat_messages for select using (user_id = auth.uid());

-- user_feedback: full control of own rows, and only for contracts they own
drop policy if exists "user_feedback_select_own" on public.user_feedback;
create policy "user_feedback_select_own" on public.user_feedback for select using (user_id = auth.uid());
drop policy if exists "user_feedback_insert_own" on public.user_feedback;
create policy "user_feedback_insert_own" on public.user_feedback for insert
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.contracts c where c.id = contract_id and c.user_id = auth.uid())
  );
drop policy if exists "user_feedback_update_own" on public.user_feedback;
create policy "user_feedback_update_own" on public.user_feedback for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "user_feedback_delete_own" on public.user_feedback;
create policy "user_feedback_delete_own" on public.user_feedback for delete using (user_id = auth.uid());

-- rate_limit_events: intentionally no policies (service role only)

-- ---------------------------------------------------------------------------
-- Storage: private "contracts" bucket, 10 MB, PDF only.
-- Object name pattern: {user_id}/{contract_id}/{filename}.pdf
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contracts', 'contracts', false, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = 10485760,
      allowed_mime_types = array['application/pdf'];

drop policy if exists "contracts_storage_insert_own" on storage.objects;
create policy "contracts_storage_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'contracts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "contracts_storage_select_own" on storage.objects;
create policy "contracts_storage_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'contracts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "contracts_storage_delete_own" on storage.objects;
create policy "contracts_storage_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'contracts' and (storage.foldername(name))[1] = auth.uid()::text);
