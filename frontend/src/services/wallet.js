import { Platform } from 'react-native';
import { supabase } from './supabase';

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api').replace(/\/+$/, '');

// The native module is loaded on demand so Android and older app builds can
// still run the rest of Shake. Credentials for signing never enter the app.
function getWalletManager() {
  try {
    return require('react-native-wallet-manager').default;
  } catch {
    throw new Error('Wallet is unavailable in this build of Shake.');
  }
}

export function canOfferWallet(ticket) {
  if (Platform.OS !== 'ios' || !['bet', 'dare', 'iou'].includes(ticket?.type)) return false;
  if (ticket.details?.monetary !== true) return false;
  const link = ticket.paymentLink || ticket.details?.link;
  if (typeof link !== 'string' || !link.trim()) return false;
  try {
    const url = new URL(link);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export async function addTicketToWallet(ticketId) {
  if (Platform.OS !== 'ios') throw new Error('Apple Wallet is available on iPhone.');
  if (!ticketId) throw new Error('The Shake has not finished saving yet.');

  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const token = data.session?.access_token;
  if (!token) throw new Error('Please sign in before adding a pass.');

  const wallet = getWalletManager();
  if (!(await wallet.canAddPasses())) throw new Error('Wallet is unavailable on this device.');

  try {
    return await wallet.addPassFromUrl(
      `${BASE_URL}/tickets/${encodeURIComponent(ticketId)}/walletPass`,
      { Authorization: `Bearer ${token}` }
    );
  } catch (error) {
    if (error.code === 'USER_CANCELLED') return false;
    if (error.code === 'PASS_ALREADY_EXISTS') {
      throw new Error('This Shake is already in Wallet.');
    }
    if (error.code === 'HTTP_ERROR') {
      throw new Error('The pass could not be downloaded. Check your connection and try again.');
    }
    throw error;
  }
}

