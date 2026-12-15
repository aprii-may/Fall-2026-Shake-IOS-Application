import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEV } from '../devFlags';

// First-run tips from the Figma "Onboarding" section. Each shows once, then never
// again after it's closed. Add a tip here, then place <Coachmark id="…" /> on its screen.
export const COACHMARKS = {
  createShake: {
    title: 'Create a Shake',
    body: 'Start a new Shake and choose from bets, dares, IOUs, or favors.',
  },
  setTerms: {
    title: 'Set the Terms',
    body: 'Add the details, deadline, and a description if needed.',
  },
  shareShake: {
    title: 'Share Your Shake',
    body: 'Instantly send your Shake to a nearby friend.',
  },
  trackShakes: {
    title: 'Track Your Shakes',
    body: 'View all your active and completed Shakes in one place.',
  },
};

const KEY = '@shake/coachmarks-seen/v1';

const CoachmarkContext = createContext({ ready: false, seen: new Set(), markSeen: () => {}, reset: () => {} });

export function CoachmarkProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [seen, setSeen] = useState(() => new Set());

  useEffect(() => {
    if (DEV.RESET_TIPS_ON_LAUNCH) {
      AsyncStorage.removeItem(KEY).catch(() => {});
      setReady(true);
      return;
    }
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setSeen(new Set(JSON.parse(raw))))
      .catch(() => {}) // no storage: tips show again next launch, which is fine
      .finally(() => setReady(true));
  }, []);

  const markSeen = useCallback((id) => {
    setSeen((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev).add(id);
      AsyncStorage.setItem(KEY, JSON.stringify([...next])).catch(() => {});
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setSeen(new Set());
    return AsyncStorage.removeItem(KEY).catch(() => {});
  }, []);

  const value = useMemo(() => ({ ready, seen, markSeen, reset }), [ready, seen, markSeen, reset]);
  return <CoachmarkContext.Provider value={value}>{children}</CoachmarkContext.Provider>;
}

// { visible, dismiss } for one tip. `when` lets a screen hold a tip back until the
// moment it applies (e.g. "Review & Respond" only once the shake is sent).
export function useCoachmark(id, when = true) {
  const { ready, seen, markSeen } = useContext(CoachmarkContext);
  const dismiss = useCallback(() => markSeen(id), [id, markSeen]);
  return { visible: ready && when && !seen.has(id), dismiss };
}

// Show every tip again (dev menu, settings, or devFlags.RESET_TIPS_ON_LAUNCH).
export const useResetCoachmarks = () => useContext(CoachmarkContext).reset;
