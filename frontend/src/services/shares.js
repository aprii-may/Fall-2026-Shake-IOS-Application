import { request } from './api';

// Client for the nearby-sharing routes in backend/src/routes/shares.js.

// Values stored in "Ticket Shares".status. Mirrors SHARE_STATUS in
// backend/src/shareServices.js: keep the two in sync.
export const SHARE_STATUS = {
  PENDING: 'pending',
  ACCEPTED: 'In Progress', // the team's existing "owed and active" status
  DECLINED: 'declined',
  CANCELED: 'canceled',
};

const json = (method, body) => ({ method, body: JSON.stringify(body) });

// { user_id, username }. Creates the profile on first use.
export const getMe = () => request('/me').then((r) => r.user);

// fields: { title, type, details, description, deadline (ISO string) }
export const createTicket = (fields) => request('/tickets', json('POST', fields)).then((r) => r.ticket);

// Share a ticket you created with a nearby person. Sharing twice is not an error.
export const shareTicket = (ticketId, userId) =>
  request(`/tickets/${ticketId}/shares`, json('POST', { userId }));

// Take back a shake nobody accepted yet. Fails with 409 if someone already accepted.
export const cancelShake = (ticketId) =>
  request(`/tickets/${ticketId}/cancel`, { method: 'POST' }).then((r) => r.ticket);

// answer: 'accepted' | 'declined'
export const respondToShare = (ticketId, answer) =>
  request(`/tickets/${ticketId}/shares/me`, json('PATCH', { status: answer })).then((r) => r.share);

// [{ ticket_id, status, invite_sent_at, ticket: {...}, from: { userId, username } }]
export const getPendingShares = () => request('/shares/pending').then((r) => r.shares);

// Set the display name friends see (max 30 characters). Returns { user_id, username }.
export const updateMe = (username) => request('/me', json('PUT', { username })).then((r) => r.user);
