-- Juragan Meja cloud saves & Saweria supporter entitlements
-- Follows supabase-postgres-best-practices: cached (select auth.uid()) RLS, indexes, strict write boundaries.

create table if not exists public.juragan_meja_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cafe_code text unique not null,
  cafe_name text not null,
  day integer not null default 1,
  net_worth bigint not null default 0,
  rating numeric(3,2) not null default 4.0,
  state_json jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists juragan_meja_saves_lb_idx
  on public.juragan_meja_saves (net_worth desc, rating desc, day desc);

alter table public.juragan_meja_saves enable row level security;

drop policy if exists "juragan_meja_saves_owner_select" on public.juragan_meja_saves;
create policy "juragan_meja_saves_owner_select"
  on public.juragan_meja_saves for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "juragan_meja_saves_owner_insert" on public.juragan_meja_saves;
create policy "juragan_meja_saves_owner_insert"
  on public.juragan_meja_saves for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "juragan_meja_saves_owner_update" on public.juragan_meja_saves;
create policy "juragan_meja_saves_owner_update"
  on public.juragan_meja_saves for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table if not exists public.supporter_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cafe_code text,
  donor_name text not null,
  source text not null,
  total_amount bigint not null default 0,
  unlocked_cosmetics text[] not null default array['kucing-oren','espresso-emas','gelar-supporter','wall-of-fame'],
  updated_at timestamptz not null default now()
);

create index if not exists supporter_entitlements_cafe_code_idx
  on public.supporter_entitlements (cafe_code)
  where cafe_code is not null;

alter table public.supporter_entitlements enable row level security;

-- Read-only for authenticated owner; inserts/updates reserved for service_role webhook handler
drop policy if exists "supporter_entitlements_owner_select" on public.supporter_entitlements;
create policy "supporter_entitlements_owner_select"
  on public.supporter_entitlements for select
  to authenticated
  using ((select auth.uid()) = user_id);
