import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import ShakeNearby from '../../modules/shake-nearby';

// Makes this phone visible to nearby Shake users while the app is on screen.
//
// Like AirDrop's "Receiving" mode: every phone advertises while Shake is open,
// but only the sender scans (see NearbySheet). Incoming shares arrive through
// Supabase, not the local link (see useIncomingShares).
export function useNearbyPresence({ displayName, userId, enabled = true }) {
  const advertising = useRef(false);

  useEffect(() => {
    if (!enabled || !userId || !displayName) return undefined;

    const start = () => {
      if (advertising.current) return;
      ShakeNearby.startAdvertising(displayName, userId);
      advertising.current = true;
    };
    const stop = () => {
      if (!advertising.current) return;
      ShakeNearby.stopAdvertising();
      advertising.current = false;
    };

    if (AppState.currentState === 'active') start();
    // Only stop on 'background': 'inactive' fires for things like pulling down Control Center.
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
      else if (state === 'background') stop();
    });

    return () => {
      appState.remove();
      stop();
    };
  }, [displayName, userId, enabled]);
}
