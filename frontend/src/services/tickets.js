import { request } from './api';

// Client for the ticket routes in backend/src/routes/index.js.
// Tickets from the dashboard routes include role ('creator' | 'recipient'),
// creator { userId, username } and recipient ({ userId, username } or null).

const post = (path) => request(path, { method: 'POST' }).then((r) => r.ticket);

export const getActiveTickets = () => request('/activeTickets').then((r) => r.tickets);

// Finished shakes, most recently finished first.
export const getPastTickets = () => request('/pastTickets').then((r) => r.tickets);

// Mark as done (also cancels a shake nobody accepted yet).
export const closeTicket = (ticketId) => post(`/tickets/${ticketId}/close`);

// Undo "done".
export const reopenTicket = (ticketId) => post(`/tickets/${ticketId}/reopen`);

// IOU only, by the person who owes.
export const markPaid = (ticketId) => post(`/tickets/${ticketId}/paid`);

// Two-person completion (Figma 5.1–5.6). winnerId: who won, for a bet.
export const requestCompletion = (ticketId, winnerId) =>
  request(`/tickets/${ticketId}/complete`, { method: 'POST', body: JSON.stringify({ winnerId }) }).then((r) => r.ticket);
export const confirmCompletion = (ticketId) => post(`/tickets/${ticketId}/confirm`);
export const disputeCompletion = (ticketId) => post(`/tickets/${ticketId}/dispute`);

// "Give {name} a Nudge". Fails with 429 within an hour of the last nudge.
export const nudge = (ticketId) => post(`/tickets/${ticketId}/nudge`);
