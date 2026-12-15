import { supabase } from './supabase';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api';

// Calls the Node backend, attaching the current Supabase session token.
export async function request(path, options = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;

  console.log('Requesting:', `${BASE_URL}${path}`);
  
  const send = () =>
    fetch(`${BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  // iOS reuses an idle connection that the server may already have closed ("The
  // network connection was lost"), and it doesn't retry a POST by itself. One retry
  // gets a fresh connection.
  let res;
  try {
    res = await send();
  } catch {
    res = await send();
  }
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}
