import { useCallback, useEffect, useRef, useState } from 'react';
import { mainDetail, namesLine } from '../shakeTypes';
import { closeTicket, getActiveTickets, getPastTickets, reopenTicket } from '../services/tickets';
import { supabase } from '../services/supabase';

// A ticket from the backend, shaped for the dashboard.
function toShake(t) {
  const friend = t.role === 'creator' ? t.recipient : t.creator;
  return {
    id: t.ticket_id,
    type: t.type,
    title: t.title || 'Untitled Shake',
    date: t.deadline ? new Date(t.deadline) : null,
    role: t.role,
    friend: friend?.username ?? null,
    // Sent, not answered yet (Figma 3.2: leaving Sent keeps it pending on Home)
    pending: t.shareStatus === 'pending',
    names: t.shareStatus === 'pending' ? `Waiting for ${friend?.username ?? 'them'}` : namesLine(t.type, t.creator?.username, t.recipient?.username),
    creatorId: t.creator?.userId ?? null,
    recipientId: t.recipient?.userId ?? null,
    completionBy: t.completion_requested_by ?? null, // who tapped Mark as complete (Figma 5.2)
    winnerId: t.winner_id ?? null,
    detail: mainDetail(t.type, t.details) || t.description || '',
    details: t.details ?? {},
    description: t.description ?? '',
    paidAt: t.paid_at ?? null,
    closedAt: t.closed_at ?? null,
  };
}

// Soonest deadline first; no deadline last.
const byDate = (a, b) => {
  if (!a.date || !b.date) return (a.date ? 0 : 1) - (b.date ? 0 : 1);
  return a.date - b.date;
};

// Upcoming and past shakes for the signed-in user, kept fresh with Realtime.
//   setDone    (id, done) moves a shake between Upcoming and Past right away,
//              then saves it; throws (and reloads) if saving fails
export function useShakes(userId) {
  const [state, setState] = useState({ upcoming: [], past: [], loading: true, error: null });
  const timer = useRef(null);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const [active, past] = await Promise.all([getActiveTickets(), getPastTickets()]);
      if (request !== latest.current) return; // a newer reload is on its way
      setState({
        upcoming: active.map(toShake).sort(byDate),
        past: past.map(toShake),
        loading: false,
        error: null,
      });
    } catch (e) {
      if (request !== latest.current) return;
      setState((s) => ({ ...s, loading: false, error: e.message }));
    }
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    refresh();

    // Several changes often arrive together (a ticket and its share): reload once.
    const soon = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(refresh, 250);
    };
    const channel = supabase
      .channel(`dashboard-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'Tickets' }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'Ticket Shares' }, soon)
      .subscribe();

    return () => {
      clearTimeout(timer.current);
      supabase.removeChannel(channel);
    };
  }, [userId, refresh]);

  const setDone = useCallback(
    async (id, done) => {
      setState((s) => {
        const from = done ? s.upcoming : s.past;
        const shake = from.find((x) => x.id === id);
        if (!shake) return s;
        const rest = from.filter((x) => x.id !== id);
        const moved = { ...shake, closedAt: done ? new Date().toISOString() : null };
        return done
          ? { ...s, upcoming: rest, past: [moved, ...s.past] }
          : { ...s, past: rest, upcoming: [...s.upcoming, moved].sort(byDate) };
      });
      try {
        await (done ? closeTicket(id) : reopenTicket(id));
      } catch (e) {
        refresh();
        throw e;
      }
    },
    [refresh]
  );

  return { ...state, refresh, setDone };
}
