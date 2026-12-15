import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getActivity, markActivityRead } from '../services/activity';
import { supabase } from '../services/supabase';

// The Notifications feed (Figma 1.2) for `userId`, kept fresh with Realtime.
//   items        newest first (see services/activity.js)
//   unread       how many have not been read (the bell's dot)
//   markAllRead  "Mark all read"
export function useActivity(userId) {
  const [items, setItems] = useState([]);

  const refresh = useCallback(async () => {
    try {
      setItems(await getActivity());
    } catch (e) {
      console.log('Could not load activity:', e.message);
    }
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    refresh();
    const appState = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    const channel = supabase
      .channel(`activity-${userId}`)
      // The event has ids only; the route adds names and titles.
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'Activity', filter: `user_id=eq.${userId}` }, refresh)
      .subscribe();
    return () => {
      appState.remove();
      supabase.removeChannel(channel);
    };
  }, [userId, refresh]);

  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString();
    setItems((list) => list.map((a) => (a.read_at ? a : { ...a, read_at: now })));
    try {
      await markActivityRead();
    } catch {
      refresh();
    }
  }, [refresh]);

  const unread = items.filter((a) => !a.read_at).length;
  return { items, unread, refresh, markAllRead };
}
