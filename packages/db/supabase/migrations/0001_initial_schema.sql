-- ArenaVerse initial Postgres schema & Row Level Security (Supabase Singapore ap-southeast-1)
-- Follows supabase-postgres-best-practices: identity PKs, text/timestamptz, FK indexes, cached (select auth.uid()) RLS.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (char_length(username) between 2 and 24),
  nickname text not null check (char_length(nickname) between 2 and 24),
  avatar_config jsonb not null default '{}'::jsonb,
  locale text not null default 'id' check (locale in ('id', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_ratings (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  game_id text not null,
  season_id text not null default 's1',
  mmr integer not null default 1000 check (mmr between 100 and 5000),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  games_played integer not null default 0 check (games_played >= 0),
  peak_mmr integer not null default 1000 check (peak_mmr between 100 and 5000),
  updated_at timestamptz not null default now(),
  unique (user_id, game_id, season_id)
);

create table if not exists public.matches (
  id bigint generated always as identity primary key,
  room_code text not null,
  game_id text not null,
  mode text not null check (mode in ('party', 'public', 'ranked')),
  season_id text not null default 's1',
  started_at timestamptz not null default now(),
  ended_at timestamptz not null default now(),
  summary jsonb not null default '{}'::jsonb
);

create table if not exists public.match_participants (
  id bigint generated always as identity primary key,
  match_id bigint not null references public.matches (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  guest_id text,
  nickname text not null,
  is_bot boolean not null default false,
  rank integer not null check (rank >= 1),
  score integer not null default 0,
  mmr_before integer,
  mmr_delta integer
);

create table if not exists public.friendships (
  id bigint generated always as identity primary key,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

create table if not exists public.cosmetic_items (
  id text primary key,
  category text not null check (category in ('avatar_shell', 'avatar_accessory', 'emote_pack', 'board_theme')),
  title_id text not null,
  title_en text not null,
  rarity text not null default 'common' check (rarity in ('common', 'rare', 'epic', 'legendary')),
  price_idr integer not null default 0 check (price_idr >= 0),
  is_active boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.user_inventory (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id text not null references public.cosmetic_items (id) on delete restrict,
  equipped boolean not null default false,
  acquired_at timestamptz not null default now(),
  unique (user_id, item_id)
);

-- Indexes for every FK and primary query path
create index if not exists game_ratings_user_id_idx on public.game_ratings (user_id);
create index if not exists game_ratings_leaderboard_idx on public.game_ratings (game_id, season_id, mmr desc);

create index if not exists matches_game_ended_idx on public.matches (game_id, ended_at desc);

create index if not exists match_participants_match_id_idx on public.match_participants (match_id);
create index if not exists match_participants_user_id_idx on public.match_participants (user_id);

create index if not exists friendships_requester_id_idx on public.friendships (requester_id);
create index if not exists friendships_addressee_id_idx on public.friendships (addressee_id);
create unique index if not exists friendships_pair_unique_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists user_inventory_user_id_idx on public.user_inventory (user_id);
create index if not exists user_inventory_item_id_idx on public.user_inventory (item_id);

-- Row Level Security (enable on all public tables)
alter table public.profiles enable row level security;
alter table public.game_ratings enable row level security;
alter table public.matches enable row level security;
alter table public.match_participants enable row level security;
alter table public.friendships enable row level security;
alter table public.cosmetic_items enable row level security;
alter table public.user_inventory enable row level security;

-- profiles: public read, owner insert & update
drop policy if exists "profiles_public_read" on public.profiles;
create policy "profiles_public_read"
  on public.profiles for select
  using (true);

drop policy if exists "profiles_self_insert" on public.profiles;
create policy "profiles_self_insert"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- game_ratings, matches, match_participants: public read; writes strictly via service_role (Cloudflare Worker)
drop policy if exists "game_ratings_public_read" on public.game_ratings;
create policy "game_ratings_public_read"
  on public.game_ratings for select
  using (true);

drop policy if exists "matches_public_read" on public.matches;
create policy "matches_public_read"
  on public.matches for select
  using (true);

drop policy if exists "match_participants_public_read" on public.match_participants;
create policy "match_participants_public_read"
  on public.match_participants for select
  using (true);

-- friendships: participant-scoped read/write
drop policy if exists "friendships_participant_read" on public.friendships;
create policy "friendships_participant_read"
  on public.friendships for select
  to authenticated
  using (
    requester_id = (select auth.uid())
    or addressee_id = (select auth.uid())
  );

drop policy if exists "friendships_requester_insert" on public.friendships;
create policy "friendships_requester_insert"
  on public.friendships for insert
  to authenticated
  with check (
    requester_id = (select auth.uid())
    and status = 'pending'
    and requester_id <> addressee_id
  );

drop policy if exists "friendships_participant_update" on public.friendships;
create policy "friendships_participant_update"
  on public.friendships for update
  to authenticated
  using (
    requester_id = (select auth.uid())
    or addressee_id = (select auth.uid())
  )
  with check (
    requester_id = (select auth.uid())
    or addressee_id = (select auth.uid())
  );

drop policy if exists "friendships_participant_delete" on public.friendships;
create policy "friendships_participant_delete"
  on public.friendships for delete
  to authenticated
  using (
    requester_id = (select auth.uid())
    or addressee_id = (select auth.uid())
  );

-- cosmetic_items: public read only active items (monetization currently disabled)
drop policy if exists "cosmetic_items_active_read" on public.cosmetic_items;
create policy "cosmetic_items_active_read"
  on public.cosmetic_items for select
  using (is_active = true);

-- user_inventory: owner-only read; writes strictly via service_role
drop policy if exists "user_inventory_owner_read" on public.user_inventory;
create policy "user_inventory_owner_read"
  on public.user_inventory for select
  to authenticated
  using (user_id = (select auth.uid()));

-- Auto-create profile row safely when a new Supabase auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_name text;
  safe_nick text;
  safe_username text;
begin
  raw_name := coalesce(
    new.raw_user_meta_data ->> 'nickname',
    split_part(coalesce(new.email, ''), '@', 1),
    'Player'
  );
  safe_nick := left(regexp_replace(trim(raw_name), '\s+', ' ', 'g'), 24);
  if char_length(safe_nick) < 2 then
    safe_nick := 'Player';
  end if;

  safe_username := lower(regexp_replace(safe_nick, '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(safe_username) < 2 then
    safe_username := 'player';
  end if;
  safe_username := left(safe_username, 16) || '_' || substr(replace(new.id::text, '-', ''), 1, 6);

  insert into public.profiles (id, username, nickname, avatar_config, locale)
  values (
    new.id,
    safe_username,
    safe_nick,
    coalesce(new.raw_user_meta_data -> 'avatar_config', '{}'::jsonb),
    case
      when new.raw_user_meta_data ->> 'locale' = 'en' then 'en'
      else 'id'
    end
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
