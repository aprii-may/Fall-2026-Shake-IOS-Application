import { useEffect, useState } from 'react';
import { supabase } from '../services/supabase';
import { SHARE_STATUS } from '../services/shares';

// While `ticketId` is set, listens (Supabase Realtime) for recipients answering
// shares of that ticket. Returns { [userId]: 'accepted' | 'declined' }.
// Only the ticket's creator can see these rows (row level security).
export function useShareResponses(ticketId) {
  const [responses, setResponses] = useState({});

  useEffect(() => {
    setResponses({});
    if (!ticketId) return undefined;

    const channel = supabase
      .channel(`share-responses-${ticketId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'Ticket Shares', filter: `ticket_id=eq.${ticketId}` },
        ({ new: row }) => {
          const answer =
            row.status === SHARE_STATUS.ACCEPTED ? 'accepted' : row.status === SHARE_STATUS.DECLINED ? 'declined' : null;
          if (answer) setResponses((prev) => ({ ...prev, [row.user_id]: answer }));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [ticketId]);

  return responses;
}
