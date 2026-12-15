-- Notifications feed and two-person completion (Figma 1.2 and 5.2/5.3).
--
-- Apply with `supabase db push` (or paste into the SQL Editor), like the earlier
-- migrations. Tested on a local Supabase with the earlier migrations applied.
--
-- Writes still go through the Express backend (service role, bypasses RLS).
-- The app only reads Activity directly, for Realtime.

begin;

-- 1. Two-person completion -----------------------------------------------------
-- One person taps "Mark as complete" (completion_requested_by/at). The other
-- confirms (the ticket closes) or disputes (both columns are cleared).
-- winner_id: who won a bet, picked when it's marked complete.

alter table public."Tickets"
  add column if not exists completion_requested_by uuid references public."Users" (user_id) on delete set null,
  add column if not exists completion_requested_at timestamptz,
  add column if not exists winner_id uuid references public."Users" (user_id) on delete set null;

-- 2. Activity (the Notifications "Recent" list) --------------------------------
-- One row per event, for the person who should see it.

create table if not exists public."Activity" (
  activity_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public."Users" (user_id) on delete cascade,  -- who sees it
  actor_id uuid references public."Users" (user_id) on delete set null,         -- who did it
  ticket_id uuid references public."Tickets" (ticket_id) on delete cascade,
  kind text not null check (kind in (
    'accepted', 'declined', 'nudged', 'completion_requested', 'completed', 'disputed', 'paid'
  )),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists activity_user_created_idx
  on public."Activity" (user_id, created_at desc);

alter table public."Activity" enable row level security;

create policy "People can read their own activity"
  on public."Activity" for select to authenticated
  using (user_id = auth.uid());

-- 3. Realtime: the bell's unread dot and the feed update live -------------------

alter publication supabase_realtime add table public."Activity";

commit;
