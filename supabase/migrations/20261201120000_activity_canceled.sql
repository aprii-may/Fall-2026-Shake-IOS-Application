-- Notifications: tell the receiver when the sender cancels a shake they hadn't
-- answered yet (Recent in Figma 1.2). Adds 'canceled' to the allowed Activity kinds.
--
-- Apply with `supabase db push` (or paste into the SQL Editor). Safe to run again.

begin;

alter table public."Activity" drop constraint if exists "Activity_kind_check";
alter table public."Activity" add constraint "Activity_kind_check" check (kind in (
  'accepted', 'declined', 'nudged', 'completion_requested', 'completed', 'disputed', 'paid', 'canceled'
));

commit;
