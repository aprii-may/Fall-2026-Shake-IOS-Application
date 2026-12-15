import { useCallback, useRef, useState } from 'react';
import { cancelShake, createTicket, shareTicket } from '../services/shares';

let nextId = 0;

// One shake being sent. The ticket is created only when the sender picks a person,
// so leaving the flow before that creates nothing. If the backend can't be
// reached, the picker still works for discovery; tapping someone tries again.
//
// Returns:
//   sharing   { id, draft, ticketId, offline } while a shake is being sent, else null
//   open(draft)   starts a session; draft = { title, type, details, description, deadline }
//   send(peer)    creates the ticket if needed, then shares it with a nearby person
//   cancel()      takes the shake back (if a ticket exists); the next send creates
//                 a new ticket. Throws { accepted: true } if they accepted first.
//   close()       ends the session
export function useShareSession() {
  const [sharing, setSharing] = useState(null);
  const current = useRef(null); // { id, draft, ticketId, promise } for the open session

  // Only update the session that's still open (an old request may finish late).
  const update = (id, changes) => setSharing((s) => (s && s.id === id ? { ...s, ...changes } : s));

  const ensureTicket = useCallback(() => {
    const session = current.current;
    if (!session) return Promise.reject(new Error('Nothing is being shared.'));
    if (session.ticketId) return Promise.resolve(session.ticketId);
    if (!session.promise) {
      session.promise = createTicket(session.draft)
        .then((ticket) => {
          session.ticketId = ticket.ticket_id;
          update(session.id, { ticketId: ticket.ticket_id, offline: false });
          return ticket.ticket_id;
        })
        .catch((error) => {
          session.promise = null; // allow a retry on the next tap
          update(session.id, { offline: true });
          throw error;
        });
    }
    return session.promise;
  }, []);

  const open = useCallback((draft) => {
    const session = { id: ++nextId, draft, ticketId: null, promise: null };
    current.current = session;
    setSharing({ id: session.id, draft, ticketId: null, offline: false });
  }, []);

  const send = useCallback(async (peer) => shareTicket(await ensureTicket(), peer.userId), [ensureTicket]);

  const cancel = useCallback(async () => {
    const session = current.current;
    if (!session) return;
    if (!session.ticketId && session.promise) {
      try {
        await session.promise; // still being created: wait, then close it
      } catch {
        return; // never created
      }
    }
    const ticketId = session.ticketId;
    if (!ticketId) return;
    try {
      await cancelShake(ticketId); // on failure the ticket id is kept, so a retry works
    } catch (e) {
      if (e.message?.includes('409')) e.accepted = true;
      throw e;
    }
    session.ticketId = null;
    session.promise = null;
    update(session.id, { ticketId: null });
  }, []);

  const close = useCallback(() => {
    current.current = null;
    setSharing(null);
  }, []);

  return { sharing, open, send, cancel, close };
}
