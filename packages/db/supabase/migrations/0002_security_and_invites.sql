-- ArenaVerse security hardening for friendships RLS & room_invites table
-- Follows supabase-postgres-best-practices: identity PKs, FK indexes, cached (select auth.uid()) RLS.

-- Tighten friendships update RLS so requesters cannot self-accept pending invites
-- and blocked rows cannot be unilaterally unblocked.
drop policy if exists "friendships_participant_update" on public.friendships;

drop policy if exists "friendships_addressee_respond" on public.friendships;
create policy "friendships_addressee_respond"
  on public.friendships for update
  to authenticated
  using (
    addressee_id = (select auth.uid())
    and status = 'pending'
  )
  with check (
    addressee_id = (select auth.uid())
    and status in ('accepted', 'blocked')
  );

drop policy if exists "friendships_participant_block" on public.friendships;
create policy "friendships_participant_block"
  on public.friendships for update
  to authenticated
  using (
    (select auth.uid()) in (requester_id, addressee_id)
  )
  with check (
    (select auth.uid()) in (requester_id, addressee_id)
    and status = 'blocked'
  );

-- Room invites between friends
create table if not exists public.room_invites (
  id bigint generated always as identity primary key,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  room_code text not null check (char_length(room_code) = 6),
  game_id text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'dismissed', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  check (sender_id <> recipient_id)
);

create index if not exists room_invites_sender_id_idx on public.room_invites (sender_id);
create index if not exists room_invites_recipient_id_idx on public.room_invites (recipient_id);
create index if not exists room_invites_recipient_pending_idx
  on public.room_invites (recipient_id, status, created_at desc);

alter table public.room_invites enable row level security;

drop policy if exists "room_invites_participant_read" on public.room_invites;
create policy "room_invites_participant_read"
  on public.room_invites for select
  to authenticated
  using (
    sender_id = (select auth.uid())
    or recipient_id = (select auth.uid())
  );

drop policy if exists "room_invites_sender_insert" on public.room_invites;
create policy "room_invites_sender_insert"
  on public.room_invites for insert
  to authenticated
  with check (
    sender_id = (select auth.uid())
    and status = 'pending'
    and sender_id <> recipient_id
  );

drop policy if exists "room_invites_participant_update" on public.room_invites;
create policy "room_invites_participant_update"
  on public.room_invites for update
  to authenticated
  using (
    sender_id = (select auth.uid())
    or recipient_id = (select auth.uid())
  )
  with check (
    sender_id = (select auth.uid())
    or recipient_id = (select auth.uid())
  );

drop policy if exists "room_invites_participant_delete" on public.room_invites;
create policy "room_invites_participant_delete"
  on public.room_invites for delete
  to authenticated
  using (
    sender_id = (select auth.uid())
    or recipient_id = (select auth.uid())
  );
