// Nearby sharing: profiles, sharing a ticket with someone, and answering a share.
// Every userId here comes from requireAuth (req.user.id), never from the request body.
const supabase = require('./config/supabase');
const { logActivity } = require('./activityServices');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Values stored in "Ticket Shares".status. 'In Progress' is the team's existing
// "owed and active" status (getOwedTickets), so accepting a share moves it there.
const SHARE_STATUS = {
  PENDING: 'pending',
  ACCEPTED: 'In Progress',
  DECLINED: 'declined',
  CANCELED: 'canceled', // the sender took it back before it was answered
};

// What the app sends to answer a share -> what gets stored.
const RESPONSES = {
  accepted: SHARE_STATUS.ACCEPTED,
  declined: SHARE_STATUS.DECLINED,
};

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function requireUuid(value, label) {
  if (typeof value !== 'string' || !UUID.test(value)) fail(`${label} must be a valid id.`);
}

const defaultUsername = (userId) => `Shake user ${userId.slice(0, 4)}`;

// ---- Profile ------------------------------------------------------------------

// Returns the caller's Users row, creating it if missing (the migration's trigger
// does this for new sign-ups; this covers anyone it missed).
async function getProfile(userId) {
  const { data, error } = await supabase
    .from('Users')
    .upsert({ user_id: userId, username: defaultUsername(userId) }, { onConflict: 'user_id', ignoreDuplicates: true })
    .select('user_id, username')
    .maybeSingle();
  if (error) throw error;
  if (data) return data;

  // ignoreDuplicates returns nothing when the row already existed.
  const existing = await supabase.from('Users').select('user_id, username').eq('user_id', userId).single();
  if (existing.error) throw existing.error;
  return existing.data;
}

async function updateProfile(userId, body) {
  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  if (!username) fail('Username is required.');
  if (username.length > 30) fail('Username must be at most 30 characters.');

  const { data, error } = await supabase
    .from('Users')
    .upsert({ user_id: userId, username }, { onConflict: 'user_id' })
    .select('user_id, username')
    .single();
  if (error) throw error;
  return data;
}

// ---- Sharing ------------------------------------------------------------------

// The creator shares their open ticket with one nearby person.
// Sharing twice with the same person is not an error: it returns the existing share.
async function shareTicket(userId, ticketId, body) {
  requireUuid(ticketId, 'Ticket id');
  const recipientId = body?.userId;
  requireUuid(recipientId, 'Recipient');
  if (recipientId === userId) fail("You can't share a ticket with yourself.");

  const { data: ticket, error: ticketError } = await supabase
    .from('Tickets')
    .select('ticket_id, creator_id, status')
    .eq('ticket_id', ticketId)
    .maybeSingle();
  if (ticketError) throw ticketError;
  if (!ticket || ticket.creator_id !== userId) fail('Ticket not found.', 404);
  if (ticket.status === 'closed') fail('This ticket is closed.', 409);

  const { data, error } = await supabase
    .from('Ticket Shares')
    .insert({ ticket_id: ticketId, user_id: recipientId, status: SHARE_STATUS.PENDING, invite_sent_at: new Date().toISOString() })
    .select('*')
    .single();

  if (error?.code === '23505') {
    // Primary key (ticket_id, user_id): already shared with this person.
    const existing = await supabase
      .from('Ticket Shares')
      .select('*')
      .eq('ticket_id', ticketId)
      .eq('user_id', recipientId)
      .single();
    if (existing.error) throw existing.error;
    return { share: existing.data, alreadyShared: true };
  }
  if (error?.code === '23503') fail('That person was not found.', 404); // foreign key (after the migration)
  if (error) throw error;
  return { share: data, alreadyShared: false };
}

// After a decline: if nobody else has the shake pending or accepted, close it, as
// the app does when the sender is still watching. Otherwise a sender who left the
// Sent screen would keep an open shake with nobody in it.
async function closeIfNobodyLeft(ticketId) {
  const { data: left, error } = await supabase
    .from('Ticket Shares')
    .select('user_id')
    .eq('ticket_id', ticketId)
    .in('status', [SHARE_STATUS.PENDING, SHARE_STATUS.ACCEPTED, 'HalfwayU'])
    .limit(1);
  if (error) throw error;
  if (left.length) return;
  const { error: closeError } = await supabase
    .from('Tickets')
    .update({ status: 'closed', closed_at: new Date().toISOString() })
    .eq('ticket_id', ticketId)
    .eq('status', 'open');
  if (closeError) throw closeError;
}

// The recipient accepts or declines a pending share.
// Body: { status: 'accepted' | 'declined' }. Accepted is stored as 'In Progress'.
async function respondToShare(userId, ticketId, body) {
  requireUuid(ticketId, 'Ticket id');
  const answer = body?.status;
  if (!Object.hasOwn(RESPONSES, answer)) fail(`Status must be one of: ${Object.keys(RESPONSES).join(', ')}.`);

  // The sender cancels a shake by closing its ticket; it can't be answered after that.
  const { data: ticket, error: ticketError } = await supabase
    .from('Tickets')
    .select('status, creator_id')
    .eq('ticket_id', ticketId)
    .maybeSingle();
  if (ticketError) throw ticketError;
  if (ticket?.status === 'closed') fail('This shake was canceled.', 409);

  const changes = { status: RESPONSES[answer] };
  if (answer === 'accepted') {
    // A shake is between two people. The sender can try someone else while the
    // first person hasn't answered, so only the first accept counts.
    const { data: taken, error: takenError } = await supabase
      .from('Ticket Shares')
      .select('user_id')
      .eq('ticket_id', ticketId)
      .neq('user_id', userId)
      .in('status', [SHARE_STATUS.ACCEPTED, 'HalfwayU'])
      .limit(1);
    if (takenError) throw takenError;
    if (taken.length) fail('Someone else already accepted this shake.', 409);
    changes.accepted_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from('Ticket Shares')
    .update(changes)
    .eq('ticket_id', ticketId)
    .eq('user_id', userId)
    .eq('status', SHARE_STATUS.PENDING)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    // Not pending any more: the sender may have canceled it a moment ago.
    const { data: share } = await supabase
      .from('Ticket Shares')
      .select('status')
      .eq('ticket_id', ticketId)
      .eq('user_id', userId)
      .maybeSingle();
    if (share?.status === SHARE_STATUS.CANCELED) fail('This shake was canceled.', 409);
    fail('No pending share for this ticket.', 404);
  }
  if (answer === 'declined') await closeIfNobodyLeft(ticketId);
  await logActivity({ userId: ticket?.creator_id, actorId: userId, ticketId, kind: answer });
  return data;
}

// The creator takes back a shake nobody accepted yet: its pending shares become
// 'canceled' and the ticket is closed. Each share moves from 'pending' in a single
// update, as respondToShare does, so an accept and a cancel can't both win.
// 409 if someone already accepted: the shake stays open.
async function cancelShake(userId, ticketId) {
  requireUuid(ticketId, 'Ticket id');
  const { data: ticket, error: ticketError } = await supabase
    .from('Tickets')
    .select('*')
    .eq('ticket_id', ticketId)
    .maybeSingle();
  if (ticketError) throw ticketError;
  if (!ticket || ticket.creator_id !== userId) fail('Ticket not found.', 404);
  if (ticket.status === 'closed') return ticket;

  const { data: canceled, error: cancelError } = await supabase
    .from('Ticket Shares')
    .update({ status: SHARE_STATUS.CANCELED })
    .eq('ticket_id', ticketId)
    .eq('status', SHARE_STATUS.PENDING)
    .select('user_id');
  if (cancelError) throw cancelError;

  const { count, error: acceptedError } = await supabase
    .from('Ticket Shares')
    .select('ticket_id', { count: 'exact', head: true })
    .eq('ticket_id', ticketId)
    .in('status', [SHARE_STATUS.ACCEPTED, 'HalfwayU']);
  if (acceptedError) throw acceptedError;
  if (count > 0) fail('They already accepted this shake.', 409);

  const { data, error } = await supabase
    .from('Tickets')
    .update({ status: 'closed', closed_at: new Date().toISOString() })
    .eq('ticket_id', ticketId)
    .select('*')
    .single();
  if (error) throw error;
  for (const { user_id } of canceled) {
    await logActivity({ userId: user_id, actorId: userId, ticketId, kind: 'canceled' });
  }
  return data;
}

// Pending shares for the caller, with the ticket and who sent it.
// Used when the app opens, so shares sent while it was closed aren't missed.
// Shares of closed (canceled) tickets are left out.
async function getPendingShares(userId) {
  const { data: shares, error } = await supabase
    .from('Ticket Shares')
    .select('ticket_id, status, invite_sent_at')
    .eq('user_id', userId)
    .eq('status', SHARE_STATUS.PENDING)
    .order('invite_sent_at', { ascending: false });
  if (error) throw error;
  if (shares.length === 0) return [];

  const { data: tickets, error: ticketsError } = await supabase
    .from('Tickets')
    .select('ticket_id, title, description, deadline, creator_id, type, details, status')
    .in('ticket_id', shares.map((s) => s.ticket_id));
  if (ticketsError) throw ticketsError;
  const openTickets = tickets.filter((t) => t.status !== 'closed');

  const creatorIds = [...new Set(openTickets.map((t) => t.creator_id))];
  const { data: users, error: usersError } = await supabase
    .from('Users')
    .select('user_id, username')
    .in('user_id', creatorIds);
  if (usersError) throw usersError;

  const ticketById = new Map(openTickets.map((t) => [t.ticket_id, t]));
  const nameById = new Map(users.map((u) => [u.user_id, u.username]));
  return shares
    .filter((s) => ticketById.has(s.ticket_id))
    .map((s) => {
      const ticket = ticketById.get(s.ticket_id);
      return {
        ...s,
        ticket,
        from: { userId: ticket.creator_id, username: nameById.get(ticket.creator_id) ?? defaultUsername(ticket.creator_id) },
      };
    });
}

module.exports = {
  SHARE_STATUS,
  getProfile,
  updateProfile,
  shareTicket,
  respondToShare,
  cancelShake,
  getPendingShares,
};
