-- Shake details for the prototype flow: what kind of shake it is, its type-specific
-- fields, when it was finished, and when an IOU was paid back.
--
-- Apply through the Supabase SQL Editor (as with 20261109230000_nearby_sharing.sql),
-- then run `npm run test:shares` in backend/.

begin;

alter table public."Tickets"
  -- 'bet' | 'dare' | 'iou' | 'favor'. Null for tickets made before this migration.
  add column if not exists type text,
  -- Type-specific fields from the form, e.g. { "monetary": true, "amount": "$20.00" }.
  -- The backend (supaServices.createTicket) checks the keys for each type.
  add column if not exists details jsonb not null default '{}'::jsonb,
  -- Set when the ticket is closed (moved to Past Shakes), cleared when reopened.
  add column if not exists closed_at timestamptz,
  -- IOU only: set when the person who owes marks it as paid.
  add column if not exists paid_at timestamptz;

alter table public."Tickets"
  drop constraint if exists tickets_type_check,
  add constraint tickets_type_check
  check (type is null or type in ('bet', 'dare', 'iou', 'favor'));

commit;
