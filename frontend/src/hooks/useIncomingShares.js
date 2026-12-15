import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../services/supabase';
import { getPendingShares, respondToShare } from '../services/shares';

// Pending shares sent to `userId`, one at a time, for the "Incoming Shake" sheet.
//
// Shares are picked up three ways, so none are missed:
//   - when the app starts
//   - when the app comes back to the foreground
//   - live, through Supabase Realtime, while the app is open
//
// Returns:
//   current   the share to show: { ticket_id, ticket: {...}, from: { userId, username } }, or null
//   canceled  true once the sender canceled `current` (closed its ticket)
//   answer(choice)  sends 'accepted' | 'declined' for `current`; throws if it fails
//   dismiss()       hides `current` and moves on to the next share. The share stays
//                   pending on the server, so "Not now" (Figma 4.1) is just dismiss()
//   present(share)  shows a pending share again (from Notifications)
export function useIncomingShares(userId) {
  const queue = useRef([]); // shares waiting to be shown
  const seen = useRef(new Set()); // ticket ids already queued or shown
  const currentRef = useRef(null);
  const [current, setCurrent] = useState(null);
  const [canceled, setCanceled] = useState(false);

  const show = (share) => {
    currentRef.current = share;
    setCurrent(share);
    setCanceled(false);
  };

  const showNext = useCallback(() => {
    if (currentRef.current) return;
    const next = queue.current.shift();
    if (next) show(next);
  }, []);

  useEffect(() => {
    if (!userId) return undefined;

    const refresh = async () => {
      try {
        const shares = await getPendingShares(); // newest first
        for (const share of [...shares].reverse()) {
          if (seen.current.has(share.ticket_id)) continue;
          seen.current.add(share.ticket_id);
          queue.current.push(share);
        }
        showNext();
      } catch (e) {
        console.log('Could not load pending shares:', e.message);
      }
    };

    refresh();
    const appState = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    const channel = supabase
      .channel(`incoming-shares-${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'Ticket Shares', filter: `user_id=eq.${userId}` },
        () => refresh() // the event only has ids; the route adds the title and sender's name
      )
      .subscribe();

    return () => {
      appState.remove();
      supabase.removeChannel(channel);
    };
  }, [userId, showNext]);

  // The sender cancels by closing the ticket.
  const ticketId = current?.ticket_id;
  useEffect(() => {
    if (!ticketId) return undefined;
    const channel = supabase
      .channel(`incoming-ticket-${ticketId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'Tickets', filter: `ticket_id=eq.${ticketId}` },
        ({ new: row }) => row.status === 'closed' && setCanceled(true)
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [ticketId]);

  const answer = useCallback(async (choice) => {
    const share = currentRef.current;
    if (!share) return;
    try {
      await respondToShare(share.ticket_id, choice);
    } catch (e) {
      seen.current.delete(share.ticket_id); // prompt again next time instead of losing it
      throw e;
    }
  }, []);

  const dismiss = useCallback(() => {
    currentRef.current = null;
    setCurrent(null);
    setTimeout(showNext, 400);
  }, [showNext]);

  const present = useCallback((share) => {
    seen.current.add(share.ticket_id);
    if (currentRef.current) queue.current.unshift(share);
    else show(share);
  }, []);

  return { current, canceled, answer, dismiss, present };
}
