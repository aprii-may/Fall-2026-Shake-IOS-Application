import { useEffect, useState } from 'react';
import { getMe } from '../services/shares';

// The signed-in user's profile ({ user_id, username }) from the backend, or null
// while loading or if the backend can't be reached.
export function useProfile(userId) {
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    getMe()
      .then((p) => !cancelled && setProfile(p))
      .catch((e) => console.log('Could not load profile:', e.message));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return profile;
}
