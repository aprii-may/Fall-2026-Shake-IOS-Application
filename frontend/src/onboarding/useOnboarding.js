import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { DEV } from '../devFlags';
import { updateMe } from '../services/shares';

const DONE_KEY = '@shake/onboarded/v1';
const PENDING_NAME_KEY = '@shake/pending-name/v1';

// Whether this phone has finished onboarding.
//   ready     false until storage has been read (render nothing yet)
//   done      show the app, not onboarding
//   complete  call when the last onboarding page is finished
export function useOnboarding() {
  const [state, setState] = useState({ ready: false, done: false });

  useEffect(() => {
    if (DEV.SHOW_ONBOARDING_EVERY_LAUNCH) {
      setState({ ready: true, done: false });
      return;
    }
    AsyncStorage.getItem(DONE_KEY)
      .then((v) => setState({ ready: true, done: v === '1' }))
      .catch(() => setState({ ready: true, done: false }));
  }, []);

  const complete = useCallback(() => {
    AsyncStorage.setItem(DONE_KEY, '1').catch(() => {});
    setState({ ready: true, done: true });
  }, []);

  return { ...state, complete };
}

// Saves the display name from "Set Up Your Profile". If the backend can't be
// reached, the name is kept on the phone and sent later by syncPendingName().
// Resolves true when the server has it.
export async function saveProfileName(name) {
  try {
    await withTimeout(updateMe(name), 5000);
    await AsyncStorage.removeItem(PENDING_NAME_KEY).catch(() => {});
    return true;
  } catch (e) {
    console.log('Profile name not saved yet, will retry:', e.message);
    await AsyncStorage.setItem(PENDING_NAME_KEY, name).catch(() => {});
    return false;
  }
}

// Call once signed in: sends a name that couldn't be saved during onboarding.
export async function syncPendingName() {
  const name = await AsyncStorage.getItem(PENDING_NAME_KEY).catch(() => null);
  if (name) await saveProfileName(name);
}

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timed out')), ms))]);
