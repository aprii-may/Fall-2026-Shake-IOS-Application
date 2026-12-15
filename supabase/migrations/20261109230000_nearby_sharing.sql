-- Nearby ticket sharing: users, constraints, row level security, realtime.
--
-- Applied to the team's Supabase project on 2026-11-10 through the SQL Editor
-- (not `supabase db push`). Verified with `npm run test:shares` in backend/.
--
-- Assumes:
--   - Ticket Shares has primary key (ticket_id, user_id), so a ticket can't be
--     shared with the same person twice.
--   - RLS is already on for all three tables. Some read policies existed before
--     this migration (a recipient can read their share and its ticket); the ones
--     below add to them.
--
-- Writes still go through the Express backend (service role, bypasses RLS).
-- The policies below only grant SELECT on Tickets and Ticket Shares, which
-- Supabase Realtime needs. Users gets no policy (least privilege).

begin;

-- 1. Every auth user gets a Users row ------------------------------------------
-- Users.username is the display name shown in the nearby picker.

insert into public."Users" (user_id, username)
select id, 'Shake user ' || left(id::text, 4)
from auth.users
on conflict (user_id) do nothing;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public."Users" (user_id, username)
  values (new.id, 'Shake user ' || left(new.id::text, 4))
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- 2. Foreign keys --------------------------------------------------------------

alter table public."Users"
  add constraint users_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete cascade;

alter table public."Tickets"
  add constraint tickets_creator_id_fkey
  foreign key (creator_id) references public."Users" (user_id) on delete cascade;

alter table public."Ticket Shares"
  add constraint ticket_shares_ticket_id_fkey
  foreign key (ticket_id) references public."Tickets" (ticket_id) on delete cascade,
  add constraint ticket_shares_user_id_fkey
  foreign key (user_id) references public."Users" (user_id) on delete cascade;

-- 3. timestamp -> timestamptz (existing values are treated as UTC) --------------

alter table public."Tickets"
  alter column deadline type timestamptz using deadline at time zone 'UTC';

alter table public."Ticket Shares"
  alter column accepted_at type timestamptz using accepted_at at time zone 'UTC',
  alter column invite_sent_at type timestamptz using invite_sent_at at time zone 'UTC',
  alter column invite_sent_at set default now();

-- 4. Status defaults -----------------------------------------------------------
-- Existing statuses are left alone ('In Progress', 'HalfwayU' are used by
-- getOwedTickets on the shakecards branch). Nearby sharing adds two values:
--   'pending'  = shared, not answered yet (not "owed" until accepted)
--   'declined' = the recipient said no
-- Accepting sets 'In Progress'. No check constraint yet: add one once the team
-- settles the full list, so it doesn't block statuses still being designed.

alter table public."Ticket Shares"
  alter column status set default 'pending';

-- New tickets currently get no status, so getCreatedTickets (status = 'open')
-- doesn't show them. Default them to 'open'.
alter table public."Tickets"
  alter column status set default 'open';

-- 5. Row level security (read-only policies) -----------------------------------
-- Tickets and Ticket Shares policies refer to each other, so the checks live in
-- security definer functions to avoid infinite policy recursion.

create or replace function public.is_ticket_creator(p_ticket_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public."Tickets"
    where ticket_id = p_ticket_id and creator_id = auth.uid()
  );
$$;

create or replace function public.is_ticket_recipient(p_ticket_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public."Ticket Shares"
    where ticket_id = p_ticket_id and user_id = auth.uid()
  );
$$;

alter table public."Users" enable row level security;
alter table public."Tickets" enable row level security;
alter table public."Ticket Shares" enable row level security;

-- Users has no policies on purpose: the app can't read it directly.
-- Sender names come from the backend (GET /api/shares/pending, GET /api/me).

-- A ticket is visible to its creator and to anyone it was shared with.
create policy "Creator and recipients can read a ticket"
  on public."Tickets" for select to authenticated
  using (creator_id = auth.uid() or public.is_ticket_recipient(ticket_id));

-- A share is visible to its recipient and to the ticket's creator.
create policy "Recipient and creator can read a share"
  on public."Ticket Shares" for select to authenticated
  using (user_id = auth.uid() or public.is_ticket_creator(ticket_id));

-- 6. Realtime ------------------------------------------------------------------
-- Receivers listen for INSERTs on their shares; senders listen for UPDATEs
-- (accepted/declined) on shares of their tickets.

alter publication supabase_realtime add table public."Ticket Shares";

commit;
