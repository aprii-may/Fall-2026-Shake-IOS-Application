// End-to-end test for nearby sharing: the routes in src/routes/shares.js and the
// database rules from supabase/migrations/20261109230000_nearby_sharing.sql.
// Also tests the prototype flow (types and details, Past Shakes, done/undo, cancel,
// paid IOUs), which needs supabase/migrations/20261120120000_shake_details.sql.
//
//   npm run test:shares
//
// What it does, against the Supabase project in backend/.env:
//   1. Signs in two throwaway anonymous users (creator A, recipient B) with the anon key.
//   2. Runs the Express app in this process on a random port.
//   3. Checks every sharing route, including error cases.
//   4. Checks the migration: Users rows, status rule, foreign keys, row level security,
//      and Realtime delivery. These fail until the migration is applied.
//   5. ALWAYS cleans up with the service-role key: deletes the test ticket, its shares,
//      both Users rows and both auth users. It only deletes ids it created, and prints them.
//
// Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (backend/.env) and an anon key:
// SUPABASE_ANON_KEY, or EXPO_PUBLIC_SUPABASE_ANON_KEY from frontend/.env as a fallback.
const path = require('path');
const fs = require('fs');
const { randomUUID } = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const { createClient } = require('@supabase/supabase-js');
const app = require('../src/app');
const { SHARE_STATUS } = require('../src/shareServices');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? readFrontendAnonKey();
const REALTIME_TIMEOUT_MS = 10000;

function readFrontendAnonKey() {
  try {
    const env = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', '.env'), 'utf8');
    return env.match(/^EXPO_PUBLIC_SUPABASE_ANON_KEY=(.*)$/m)?.[1].trim();
  } catch {
    return undefined;
  }
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

// ---- tiny test harness ----------------------------------------------------------

let failures = 0;
function check(name, condition, detail) {
  console.log(`${condition ? '  ✓' : '  ✗'} ${name}${condition ? '' : `  -> ${JSON.stringify(detail)}`}`);
  if (!condition) failures += 1;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Each test user gets their own Supabase client, signed in, so REST reads and
// Realtime run as that user (row level security applies).
async function signInAnonymously() {
  const client = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw new Error(`Anonymous sign-in failed: ${error.message}`);
  return { id: data.user.id, token: data.session.access_token, client };
}

function api(baseUrl, user) {
  return async (method, route, body) => {
    const res = await fetch(`${baseUrl}${route}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
}

// Subscribes to one kind of change on `table` (default Ticket Shares) as `user`.
// ready: resolves true once subscribed (false on error/timeout).
// next:  resolves with the first matching change, or null after the timeout.
function listen(user, event, filter, table = 'Ticket Shares') {
  let resolveReady;
  let resolveNext;
  const ready = new Promise((r) => { resolveReady = r; });
  const next = new Promise((r) => { resolveNext = r; });
  const channel = user.client
    .channel(`test-${randomUUID()}`)
    .on('postgres_changes', { event, schema: 'public', table, filter }, (payload) => resolveNext(payload))
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') resolveReady(true);
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') resolveReady(false);
    });
  setTimeout(() => { resolveReady(false); resolveNext(null); }, REALTIME_TIMEOUT_MS);
  return { ready, next, close: () => user.client.removeChannel(channel) };
}

// ---- the test -------------------------------------------------------------------

async function run(baseUrl, created) {
  const A = await signInAnonymously();
  created.users.push(A);
  const B = await signInAnonymously();
  created.users.push(B);
  const C = await signInAnonymously(); // unrelated user: should see nothing
  created.users.push(C);
  console.log(`Test users: A=${A.id} B=${B.id} C=${C.id}`);
  const asA = api(baseUrl, A);
  const asB = api(baseUrl, B);
  const asC = api(baseUrl, C);

  console.log('Migration: Users rows');
  const { data: autoRows } = await admin.from('Users').select('user_id, username').in('user_id', [A.id, B.id]);
  check('New sign-ups get a Users row automatically (trigger)', autoRows?.length === 2, autoRows);
  // (C is checked by the backfill count below.)
  check('Automatic Users rows get a default name',
    autoRows?.length === 2 && autoRows.every((u) => u.username.startsWith('Shake user')), autoRows);

  const { data: authList } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const authIds = (authList?.users ?? []).map((u) => u.id);
  const { count: usersWithRows } = await admin.from('Users').select('user_id', { count: 'exact', head: true }).in('user_id', authIds);
  check('Every signed-in user has a Users row (backfill)', usersWithRows === authIds.length, { authUsers: authIds.length, usersRows: usersWithRows });

  console.log('Profile');
  let r = await asA('GET', '/me');
  check('GET /me returns a profile with a default name', r.status === 200 && r.body.user.username.startsWith('Shake user'), r);
  r = await asA('PUT', '/me', { username: 'Test Alex' });
  check('PUT /me renames', r.status === 200 && r.body.user.username === 'Test Alex', r);
  r = await asA('PUT', '/me', { username: '   ' });
  check('PUT /me rejects a blank name (400)', r.status === 400, r);
  r = await asA('GET', '/me');
  check('GET /me returns the new name', r.body?.user?.username === 'Test Alex', r);

  console.log('Sharing');
  r = await asA('POST', '/tickets', { title: 'TEST nearby share' });
  check('A creates a ticket', r.status === 201 && r.body.ticket?.ticket_id, r);
  const ticketId = r.body.ticket.ticket_id;
  created.ticketIds.push(ticketId);

  // B listens for new shares before A shares (phase 4: the receiver's prompt).
  const incoming = listen(B, 'INSERT', `user_id=eq.${B.id}`);
  check('Realtime: B can subscribe to their shares', await incoming.ready);

  r = await asA('POST', `/tickets/${ticketId}/shares`, { userId: B.id });
  check('A shares with B (201)', r.status === 201 && r.body.share?.status === 'pending' && !r.body.alreadyShared, r);

  const inserted = await incoming.next;
  check('Realtime: B receives the new share live', inserted?.new?.ticket_id === ticketId, inserted && inserted.new);
  incoming.close();

  // The dashboard (ShakesDashboard via GET /activeTickets) lists open tickets
  // you created plus ones shared to you that you accepted.
  console.log('Dashboard: /activeTickets');
  const activeIds = async (as) => {
    const res = await as('GET', '/activeTickets');
    return res.status === 200 ? res.body.tickets.map((t) => t.ticket_id) : res;
  };
  let ids = await activeIds(asA);
  check("Creator A's dashboard shows the ticket", Array.isArray(ids) && ids.includes(ticketId), ids);
  ids = await activeIds(asB);
  check("B's dashboard hides it while the share is pending", Array.isArray(ids) && !ids.includes(ticketId), ids);

  r = await asA('POST', `/tickets/${ticketId}/shares`, { userId: B.id });
  check('Sharing again returns the existing share (200)', r.status === 200 && r.body.alreadyShared === true, r);
  r = await asA('POST', `/tickets/${ticketId}/shares`, { userId: A.id });
  check("Can't share with yourself (400)", r.status === 400, r);
  r = await asA('POST', `/tickets/${ticketId}/shares`, { userId: 'not-a-uuid' });
  check('Rejects a bad recipient id (400)', r.status === 400, r);
  r = await asA('POST', `/tickets/${ticketId}/shares`, { userId: randomUUID() });
  check('Rejects a recipient who does not exist (404, foreign key)', r.status === 404, r);
  r = await asB('POST', `/tickets/${ticketId}/shares`, { userId: A.id });
  check("B can't share A's ticket (404)", r.status === 404, r);

  console.log('Migration: row level security (reads as each user)');
  const anonOnly = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
  const noSession = await anonOnly.from('Tickets').select('ticket_id').eq('ticket_id', ticketId);
  check('Signed-out: cannot read the ticket', noSession.data?.length === 0, noSession);
  const bTicket = await B.client.from('Tickets').select('ticket_id, title').eq('ticket_id', ticketId);
  check('Recipient B can read the shared ticket', bTicket.data?.length === 1, bTicket);
  const bShare = await B.client.from('Ticket Shares').select('status').eq('ticket_id', ticketId).eq('user_id', B.id);
  check('Recipient B can read their share', bShare.data?.length === 1, bShare);
  const aShare = await A.client.from('Ticket Shares').select('status').eq('ticket_id', ticketId);
  check("Creator A can read shares on their ticket", aShare.data?.length === 1, aShare);
  const bUsers = await B.client.from('Users').select('user_id');
  check('Signed-in users cannot read the Users table', bUsers.data?.length === 0, bUsers);
  const cTicket = await C.client.from('Tickets').select('ticket_id').eq('ticket_id', ticketId);
  check("Unrelated user C cannot read A's ticket", cTicket.data?.length === 0, cTicket);
  const cShares = await C.client.from('Ticket Shares').select('user_id').eq('ticket_id', ticketId);
  check("Unrelated user C cannot read the ticket's shares", cShares.data?.length === 0, cShares);
  const cAllTickets = await C.client.from('Tickets').select('ticket_id');
  check('Unrelated user C sees no tickets at all', cAllTickets.data?.length === 0, { rows: cAllTickets.data?.length });

  console.log('Migration: database rules (service role)');
  const badUser = await admin.from('Ticket Shares').insert({ ticket_id: ticketId, user_id: randomUUID(), status: 'pending' }).select();
  check('Foreign key rejects a share for a nonexistent user', badUser.error?.code === '23503', badUser.error ?? badUser.data);
  if (!badUser.error && badUser.data?.[0]) created.strayShares.push(badUser.data[0]);

  console.log('Answering');
  r = await asB('GET', '/shares/pending');
  const pending = r.body?.shares ?? [];
  check('B sees one pending share', r.status === 200 && pending.length === 1, r);
  check('Pending share includes the ticket title', pending[0]?.ticket?.title === 'TEST nearby share', pending[0]);
  check("Pending share includes the sender's name", pending[0]?.from?.username === 'Test Alex', pending[0]);

  r = await asB('PATCH', `/tickets/${ticketId}/shares/me`, { status: 'maybe' });
  check('Rejects an unknown status (400)', r.status === 400, r);
  r = await asA('PATCH', `/tickets/${ticketId}/shares/me`, { status: 'accepted' });
  check("A can't answer a share that isn't theirs (404)", r.status === 404, r);

  // A listens for answers on their ticket (phase 4: the sender's circle flips to Accepted).
  const answers = listen(A, 'UPDATE', `ticket_id=eq.${ticketId}`);
  check('Realtime: A can subscribe to answers on their ticket', await answers.ready);
  r = await asB('PATCH', `/tickets/${ticketId}/shares/me`, { status: 'accepted' });
  check(`B accepts: stored as '${SHARE_STATUS.ACCEPTED}', accepted_at set`,
    r.status === 200 && r.body.share?.status === SHARE_STATUS.ACCEPTED && r.body.share?.accepted_at, r);
  const updated = await answers.next;
  check('Realtime: A receives the acceptance live', updated?.new?.status === SHARE_STATUS.ACCEPTED, updated && updated.new);
  answers.close();
  ids = await activeIds(asB);
  check("B's dashboard shows the ticket after accepting", Array.isArray(ids) && ids.includes(ticketId), ids);

  r = await asB('PATCH', `/tickets/${ticketId}/shares/me`, { status: 'declined' });
  check("Can't answer twice (404)", r.status === 404, r);
  r = await asB('GET', '/shares/pending');
  check('Nothing pending for B after answering', r.body?.shares?.length === 0, r);

  // C (unrelated until now) gets the ticket too, and declines.
  r = await asA('POST', `/tickets/${ticketId}/shares`, { userId: C.id });
  check('A shares with C (201)', r.status === 201, r);
  r = await asC('PATCH', `/tickets/${ticketId}/shares/me`, { status: 'declined' });
  check(`C declines: stored as '${SHARE_STATUS.DECLINED}', no accepted_at`,
    r.status === 200 && r.body.share?.status === SHARE_STATUS.DECLINED && !r.body.share?.accepted_at, r);
  ids = await activeIds(asC);
  check("C's dashboard hides a declined ticket", Array.isArray(ids) && !ids.includes(ticketId), ids);

  // The dashboard also refreshes on any Tickets change it can see (no filter).
  console.log('Closed tickets');
  const bTickets = listen(B, '*', undefined, 'Tickets');
  check('Realtime: B can subscribe to Tickets like the dashboard does', await bTickets.ready);
  // An accepted shake closes only when both agree (Figma 5.2/5.3).
  r = await asA('POST', `/tickets/${ticketId}/close`);
  check("A can't close an accepted shake alone (409)", r.status === 409, r);
  r = await asA('POST', `/tickets/${ticketId}/complete`);
  check('A marks it complete: waiting for B', r.status === 200 && r.body.ticket?.completion_requested_by === A.id && r.body.ticket?.status !== 'closed', r);
  r = await asA('POST', `/tickets/${ticketId}/confirm`);
  check("A can't confirm their own request (409)", r.status === 409, r);
  r = await asB('POST', `/tickets/${ticketId}/confirm`);
  check('B confirms: the ticket closes', r.status === 200 && r.body.ticket?.status === 'closed', r);
  const closedEvent = await bTickets.next;
  check('Realtime: B (accepted) hears the ticket change', closedEvent?.new?.ticket_id === ticketId, closedEvent && closedEvent.new);
  bTickets.close();
  ids = await activeIds(asB);
  check("B's dashboard drops the ticket once it's closed", Array.isArray(ids) && !ids.includes(ticketId), ids);
  r = await asA('POST', `/tickets/${ticketId}/shares`, { userId: B.id });
  check("Can't share a closed ticket (409)", r.status === 409, r);

  await runShakeFlow({ asA, asB, asC, A, B, C, ticketId, activeIds, created });
}

// The prototype flow (supabase/migrations/20261120120000_shake_details.sql):
// shake types and details, Past Shakes, done/undo, cancel, and paid IOUs.
async function runShakeFlow({ asA, asB, asC, A, B, C, ticketId, activeIds, created }) {
  const pastIds = async (as) => {
    const res = await as('GET', '/pastTickets');
    return res.status === 200 ? res.body.tickets.map((t) => t.ticket_id) : res;
  };

  console.log('Past Shakes and done/undo');
  let ids = await pastIds(asA);
  check("Creator A's Past Shakes shows the closed ticket", Array.isArray(ids) && ids.includes(ticketId), ids);
  ids = await pastIds(asB);
  check("B (accepted) sees it in Past Shakes", Array.isArray(ids) && ids.includes(ticketId), ids);
  ids = await pastIds(asC);
  check("C (declined) doesn't see it in Past Shakes", Array.isArray(ids) && !ids.includes(ticketId), ids);
  let r = await asA('GET', '/pastTickets');
  const past = r.body?.tickets?.find((t) => t.ticket_id === ticketId);
  check('Past ticket says who is in it',
    past?.role === 'creator' && past?.creator?.username === 'Test Alex' && past?.recipient?.userId === B.id && past?.closed_at, past);

  r = await asC('POST', `/tickets/${ticketId}/reopen`);
  check("C (declined) can't reopen it (404)", r.status === 404, r);
  r = await asB('POST', `/tickets/${ticketId}/reopen`);
  check('B (accepted) reopens it', r.status === 200 && r.body.ticket?.status === 'open' && r.body.ticket?.closed_at === null, r);
  r = await asB('GET', '/activeTickets');
  const active = r.body?.tickets?.find((t) => t.ticket_id === ticketId);
  check("B's dashboard shows it again, as the recipient",
    active?.role === 'recipient' && active?.creator?.userId === A.id && active?.recipient?.userId === B.id, active);
  r = await asC('POST', `/tickets/${ticketId}/close`);
  check("C (declined) can't close it (404)", r.status === 404, r);
  r = await asB('POST', `/tickets/${ticketId}/complete`);
  check('B (accepted) marks it complete', r.status === 200 && r.body.ticket?.completion_requested_by === B.id, r);
  r = await asA('POST', `/tickets/${ticketId}/complete`);
  check('A marking it complete too confirms it', r.status === 200 && r.body.ticket?.status === 'closed' && r.body.ticket?.closed_at, r);

  r = await asB('POST', '/tickets/not-a-uuid/close');
  check('Rejects a bad ticket id (400)', r.status === 400, r);

  console.log('Shake types and details');
  // If validation ever lets one of these through, still clean the ticket up.
  const rejected = async (body) => {
    const res = await asA('POST', '/tickets', body);
    if (res.body?.ticket?.ticket_id) created.ticketIds.push(res.body.ticket.ticket_id);
    return res;
  };
  r = await rejected({ title: 'TEST bad type', type: 'wager' });
  check('Rejects an unknown type (400)', r.status === 400, r);
  r = await rejected({ title: 'TEST type list', type: ['bet'] });
  check('Rejects a type that is not text (400)', r.status === 400, r);
  r = await rejected({ title: 'TEST no type', details: { task: 'x' } });
  check('Rejects details without a type (400)', r.status === 400, r);
  r = await rejected({ title: 'TEST bad key', type: 'favor', details: { amount: '$1.00' } });
  check("Rejects a field the type doesn't have (400)", r.status === 400, r);
  r = await rejected({ title: 'TEST bad amount', type: 'iou', details: { amount: '20 bucks' } });
  check('Rejects a badly formatted amount (400)', r.status === 400, r);
  r = await rejected({ title: 'TEST bad switch', type: 'iou', details: { monetary: 'yes' } });
  check('Rejects a monetary value that is not true/false (400)', r.status === 400, r);

  const iouDetails = { monetary: true, amount: '$20.00', link: '' };
  r = await asA('POST', '/tickets', { title: 'TEST iou', type: 'iou', details: iouDetails, deadline: '2026-12-01T07:59:59.000Z' });
  check('A creates an IOU with details',
    r.status === 201 && r.body.ticket?.type === 'iou' && r.body.ticket?.details?.amount === '$20.00', r);
  const iouId = r.body?.ticket?.ticket_id;
  if (iouId) created.ticketIds.push(iouId);

  console.log('Paid IOUs');
  r = await asA('POST', `/tickets/${iouId}/paid`);
  check("Can't mark paid before anyone accepted (409)", r.status === 409, r);
  await asA('POST', `/tickets/${iouId}/shares`, { userId: B.id });
  r = await asB('GET', '/shares/pending');
  const pendingIou = r.body?.shares?.find((s) => s.ticket_id === iouId);
  check('Pending share includes the type and details', pendingIou?.ticket?.type === 'iou' && pendingIou?.ticket?.details?.amount === '$20.00', pendingIou);
  r = await asB('PATCH', `/tickets/${iouId}/shares/me`, { status: 'accepted' });
  check('B accepts the IOU', r.status === 200, r);
  r = await asB('POST', `/tickets/${iouId}/paid`);
  check("The person owed can't mark it paid (403)", r.status === 403, r);
  r = await asA('POST', `/tickets/${iouId}/paid`);
  check('The person who owes marks it paid', r.status === 200 && r.body.ticket?.paid_at, r);
  r = await asB('GET', '/activeTickets');
  const paidIou = r.body?.tickets?.find((t) => t.ticket_id === iouId);
  check("B's dashboard sees the paid IOU (for \"You got paid!\")", paidIou?.paid_at && paidIou?.role === 'recipient', paidIou);
  r = await asA('POST', `/tickets/${iouId}/close`);
  check("The person who owes can't close it alone (409)", r.status === 409, r);
  r = await asB('POST', `/tickets/${iouId}/close`);
  check('B closes the paid IOU', r.status === 200, r);
  r = await asA('POST', `/tickets/${iouId}/paid`);
  check("Can't mark a closed IOU paid (409)", r.status === 409, r);
  r = await asA('POST', `/tickets/${iouId}/reopen`);
  check('Reopening an IOU clears paid', r.status === 200 && r.body.ticket?.paid_at === null, r);

  // supabase/migrations/20261201000000_activity_and_completion.sql
  console.log('Notifications, nudges and disputes');
  r = await asA('GET', '/activity');
  const aKinds = r.body?.activity?.map((x) => x.kind) ?? r;
  check("A's feed has B's accept and completion events", Array.isArray(aKinds) && aKinds.includes('accepted') && aKinds.includes('completed'), aKinds);
  r = await asB('GET', '/activity');
  const paidItem = r.body?.activity?.find((x) => x.kind === 'paid');
  check("B's feed says A paid, with the title and A's name",
    paidItem?.ticket?.title === 'TEST iou' && paidItem?.actor?.userId === A.id && !paidItem?.read_at, paidItem);
  r = await asC('GET', '/activity');
  check("C's feed has none of A and B's events", r.status === 200 && !r.body.activity.some((x) => x.kind === 'paid'), r);
  const { data: bRows } = await B.client.from('Activity').select('kind');
  check('B can read their own Activity rows (RLS, for Realtime)', bRows?.some((x) => x.kind === 'paid'), bRows);
  const { data: cRows } = await C.client.from('Activity').select('kind');
  check("C can't read B's Activity rows (RLS)", Array.isArray(cRows) && cRows.length === 0, cRows);
  r = await asB('POST', '/activity/read');
  r = await asB('GET', '/activity');
  check('Mark all read', r.body?.activity?.length > 0 && r.body.activity.every((x) => x.read_at), r.body?.activity);

  r = await asB('POST', `/tickets/${iouId}/nudge`);
  check('B nudges A', r.status === 200, r);
  r = await asB('POST', `/tickets/${iouId}/nudge`);
  check('A second nudge within the hour is refused (429)', r.status === 429, r);
  r = await asC('POST', `/tickets/${iouId}/nudge`);
  check("C (not in it) can't nudge (404)", r.status === 404, r);
  const both = await Promise.all([asA('POST', `/tickets/${iouId}/nudge`), asA('POST', `/tickets/${iouId}/nudge`)]);
  check('Two nudges at once: one goes through, one is refused (429)',
    both.filter((x) => x.status === 200).length === 1 && both.filter((x) => x.status === 429).length === 1, both.map((x) => x.status));
  const aNudges = await admin.from('Activity').select('activity_id').eq('actor_id', A.id).eq('ticket_id', iouId).eq('kind', 'nudged');
  check('Only one of them was saved', aNudges.data?.length === 1, aNudges.data);
  r = await asA('GET', '/activity');
  check('A sees the nudge', r.body?.activity?.[0]?.kind === 'nudged' && r.body.activity[0].actor?.userId === B.id, r.body?.activity?.[0]);

  r = await asA('POST', `/tickets/${iouId}/complete`);
  r = await asB('POST', `/tickets/${iouId}/dispute`);
  check('B disputes: back to Upcoming', r.status === 200 && r.body.ticket?.status === 'open' && r.body.ticket?.completion_requested_by === null, r);
  r = await asB('POST', `/tickets/${iouId}/dispute`);
  check("Nothing left to dispute (409)", r.status === 409, r);

  r = await asA('POST', '/tickets', { title: 'TEST winner', type: 'bet', details: { reward: 'boba' } });
  const betId = r.body?.ticket?.ticket_id;
  if (betId) created.ticketIds.push(betId);
  await asA('POST', `/tickets/${betId}/shares`, { userId: B.id });
  await asB('PATCH', `/tickets/${betId}/shares/me`, { status: 'accepted' });
  r = await asA('POST', `/tickets/${betId}/complete`);
  check('A bet needs a winner (400)', r.status === 400, r);
  r = await asA('POST', `/tickets/${betId}/complete`, { winnerId: C.id });
  check("The winner must be A or B (400)", r.status === 400, r);
  r = await asA('POST', `/tickets/${betId}/complete`, { winnerId: B.id });
  check('A says B won', r.status === 200 && r.body.ticket?.winner_id === B.id, r);
  r = await asB('POST', `/tickets/${betId}/confirm`);
  check('B confirms: closed with B as the winner', r.status === 200 && r.body.ticket?.status === 'closed' && r.body.ticket?.winner_id === B.id, r);

  console.log('Canceling a shake');
  r = await asA('POST', '/tickets', { title: 'TEST canceled', type: 'bet', details: { reward: 'boba' } });
  const canceledId = r.body?.ticket?.ticket_id;
  if (canceledId) created.ticketIds.push(canceledId);
  r = await asA('POST', `/tickets/${canceledId}/shares`, { userId: C.id });
  check('A shares it with C (201)', r.status === 201, r);
  r = await asC('GET', '/shares/pending');
  check('C sees it as pending', r.status === 200 && r.body.shares.some((s) => s.ticket_id === canceledId), r);
  r = await asA('POST', `/tickets/${canceledId}/close`);
  check('A cancels before C answers', r.status === 200, r);
  r = await asC('GET', '/shares/pending');
  check("C's pending list drops the canceled shake",
    r.status === 200 && !r.body.shares.some((s) => s.ticket_id === canceledId), r);
  r = await asC('PATCH', `/tickets/${canceledId}/shares/me`, { status: 'accepted' });
  check("C can't accept a canceled shake (409)", r.status === 409, r);
  r = await asA('POST', `/tickets/${canceledId}/reopen`);
  check("A can't reopen a canceled shake (409)", r.status === 409, r);
  ids = await pastIds(asA);
  check("A's Past Shakes leaves out the canceled shake", Array.isArray(ids) && !ids.includes(canceledId), ids);
  ids = await activeIds(asA);
  check("A's dashboard leaves out the canceled shake", Array.isArray(ids) && !ids.includes(canceledId), ids);

  console.log('Declined after the sender left');
  r = await asA('POST', '/tickets', { title: 'TEST declined later', type: 'dare', details: { dare: 'sing' } });
  const declinedId = r.body?.ticket?.ticket_id;
  if (declinedId) created.ticketIds.push(declinedId);
  await asA('POST', `/tickets/${declinedId}/shares`, { userId: C.id });
  r = await asC('PATCH', `/tickets/${declinedId}/shares/me`, { status: 'declined' });
  check('C declines', r.status === 200, r);
  ids = await activeIds(asA);
  check("A's dashboard drops it (nobody left to answer)", Array.isArray(ids) && !ids.includes(declinedId), ids);

  console.log('Cancel route (accept and cancel at the same time)');
  r = await asA('POST', '/tickets', { title: 'TEST cancel route', type: 'dare', details: { dare: 'sing' } });
  const takeBackId = r.body?.ticket?.ticket_id;
  if (takeBackId) created.ticketIds.push(takeBackId);
  r = await asA('POST', `/tickets/${takeBackId}/shares`, { userId: C.id });
  check('A shares it with C (201)', r.status === 201, r);
  r = await asB('POST', `/tickets/${takeBackId}/cancel`);
  check("B can't cancel A's shake (404)", r.status === 404, r);
  r = await asA('POST', `/tickets/${takeBackId}/cancel`);
  check('A cancels it', r.status === 200 && r.body.ticket?.status === 'closed', r);
  const takenBack = await admin.from('Ticket Shares').select('status').eq('ticket_id', takeBackId).eq('user_id', C.id).single();
  check("C's share is now 'canceled'", takenBack.data?.status === SHARE_STATUS.CANCELED, takenBack.data);
  r = await asC('GET', '/activity');
  check("C's feed says A canceled it",
    r.body?.activity?.some((x) => x.kind === 'canceled' && x.ticket?.ticket_id === takeBackId && x.actor?.userId === A.id), r.body);
  r = await asC('PATCH', `/tickets/${takeBackId}/shares/me`, { status: 'accepted' });
  check("C can't accept it after the cancel (409)", r.status === 409, r);

  r = await asA('POST', '/tickets', { title: 'TEST accepted first', type: 'dare', details: { dare: 'dance' } });
  const acceptedId = r.body?.ticket?.ticket_id;
  if (acceptedId) created.ticketIds.push(acceptedId);
  await asA('POST', `/tickets/${acceptedId}/shares`, { userId: C.id });
  await asA('POST', `/tickets/${acceptedId}/shares`, { userId: B.id }); // "Try again" with someone else
  r = await asC('PATCH', `/tickets/${acceptedId}/shares/me`, { status: 'accepted' });
  check('C accepts first', r.status === 200, r);
  r = await asB('PATCH', `/tickets/${acceptedId}/shares/me`, { status: 'accepted' });
  check("B can't accept after C did (409)", r.status === 409, r);
  r = await asA('POST', `/tickets/${acceptedId}/cancel`);
  check("A's cancel after the accept is refused (409)", r.status === 409, r);
  ids = await activeIds(asC);
  check("The accepted shake stays on C's dashboard", Array.isArray(ids) && ids.includes(acceptedId), ids);
}

async function cleanUp(created) {
  console.log('Cleanup (service-role key)');
  for (const user of created.users) await user.client.removeAllChannels();

  // Before the migration there's no foreign key, so a stray share could exist.
  for (const share of created.strayShares) {
    console.log(`  deleting stray share for user ${share.user_id}`);
    await admin.from('Ticket Shares').delete().eq('ticket_id', share.ticket_id).eq('user_id', share.user_id);
  }
  for (const ticketId of created.ticketIds) {
    console.log(`  deleting ticket ${ticketId} and its shares`);
    const shares = await admin.from('Ticket Shares').delete().eq('ticket_id', ticketId);
    const ticket = await admin.from('Tickets').delete().eq('ticket_id', ticketId);
    if (shares.error || ticket.error) console.log('  ! ticket cleanup failed:', shares.error ?? ticket.error);
  }
  const userIds = created.users.map((u) => u.id);
  for (const userId of userIds) {
    console.log(`  deleting user ${userId}`);
    const row = await admin.from('Users').delete().eq('user_id', userId);
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (row.error || error) console.log('  ! user cleanup failed:', row.error ?? error);
  }

  // Confirm nothing was left behind.
  const left = async (table, column, ids) =>
    ids.length === 0 ? 0 : (await admin.from(table).select(column, { count: 'exact', head: true }).in(column, ids)).count;
  const remainingAuth = (await Promise.all(userIds.map((id) => admin.auth.admin.getUserById(id))))
    .filter((r) => r.data?.user).length;
  check('Cleanup removed all test tickets', (await left('Tickets', 'ticket_id', created.ticketIds)) === 0);
  check('Cleanup removed all test shares', (await left('Ticket Shares', 'ticket_id', created.ticketIds)) === 0);
  check('Cleanup removed all test Users rows', (await left('Users', 'user_id', userIds)) === 0);
  check('Cleanup removed all test auth users', remainingAuth === 0);
}

async function main() {
  if (!SUPABASE_URL || !SERVICE_KEY || !ANON_KEY) {
    console.error('Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or an anon key. See the top of this file.');
    process.exit(1);
  }

  const server = app.listen(0);
  const baseUrl = `http://localhost:${server.address().port}/api`;
  const created = { ticketIds: [], users: [], strayShares: [] };

  try {
    await run(baseUrl, created);
  } catch (error) {
    failures += 1;
    console.error('Test crashed:', error);
  } finally {
    await cleanUp(created);
    server.close();
  }

  console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
