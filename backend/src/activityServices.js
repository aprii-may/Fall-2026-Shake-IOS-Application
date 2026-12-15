// The Notifications feed (Figma 1.2 "Recent"): one Activity row per event, for the
// person who should see it. Every userId here comes from requireAuth.
const supabase = require('./config/supabase');

const NUDGE_EVERY_MS = 60 * 60 * 1000; // one nudge per hour per shake

const defaultUsername = (userId) => `Shake user ${userId.slice(0, 4)}`;

// Records an event. A feed row failing to save never fails the action itself.
async function logActivity({ userId, actorId, ticketId, kind }) {
  if (!userId) return;
  const { error } = await supabase.from('Activity').insert({ user_id: userId, actor_id: actorId, ticket_id: ticketId, kind });
  if (error) console.error('Could not save activity:', error.message);
}

// The other person in an accepted shake, or null if nobody accepted it.
async function otherPerson(ticket, userId, acceptedStatuses) {
  if (ticket.creator_id !== userId) return ticket.creator_id;
  const { data, error } = await supabase
    .from('Ticket Shares')
    .select('user_id')
    .eq('ticket_id', ticket.ticket_id)
    .in('status', acceptedStatuses)
    .limit(1);
  if (error) throw error;
  return data[0]?.user_id ?? null;
}

// The caller's last 50 events, newest first, with the shake and who did it.
async function getActivity(userId) {
  const { data: rows, error } = await supabase
    .from('Activity')
    .select('activity_id, actor_id, ticket_id, kind, created_at, read_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  if (rows.length === 0) return [];

  const ticketIds = [...new Set(rows.map((r) => r.ticket_id).filter(Boolean))];
  const actorIds = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))];
  const [tickets, users] = await Promise.all([
    supabase.from('Tickets').select('ticket_id, title, type, details').in('ticket_id', ticketIds),
    supabase.from('Users').select('user_id, username').in('user_id', actorIds),
  ]);
  if (tickets.error) throw tickets.error;
  if (users.error) throw users.error;
  const ticketOf = new Map(tickets.data.map((t) => [t.ticket_id, t]));
  const nameOf = new Map(users.data.map((u) => [u.user_id, u.username]));

  return rows.map((r) => ({
    ...r,
    ticket: ticketOf.get(r.ticket_id) ?? null,
    actor: r.actor_id ? { userId: r.actor_id, username: nameOf.get(r.actor_id) ?? defaultUsername(r.actor_id) } : null,
  }));
}

// "Mark all read".
async function markActivityRead(userId) {
  const { error } = await supabase
    .from('Activity')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
}

// True if `actorId` nudged about this shake within the last hour.
// Saves a nudge unless `actorId` already nudged about this shake in the last hour.
// Returns false if it was refused. It inserts first and then keeps only the earliest
// nudge in the window, so two nudges sent at the same moment can't both get through.
async function claimNudge({ userId, actorId, ticketId }) {
  const { data: mine, error } = await supabase
    .from('Activity')
    .insert({ user_id: userId, actor_id: actorId, ticket_id: ticketId, kind: 'nudged' })
    .select('activity_id')
    .single();
  if (error) throw error;

  const since = new Date(Date.now() - NUDGE_EVERY_MS).toISOString();
  const { data: first, error: firstError } = await supabase
    .from('Activity')
    .select('activity_id')
    .eq('actor_id', actorId)
    .eq('ticket_id', ticketId)
    .eq('kind', 'nudged')
    .gte('created_at', since)
    .order('created_at', { ascending: true })
    .order('activity_id', { ascending: true })
    .limit(1)
    .single();
  if (firstError) throw firstError;
  if (first.activity_id === mine.activity_id) return true;

  const { error: undoError } = await supabase.from('Activity').delete().eq('activity_id', mine.activity_id);
  if (undoError) throw undoError;
  return false;
}

module.exports = { logActivity, otherPerson, getActivity, markActivityRead, claimNudge };
