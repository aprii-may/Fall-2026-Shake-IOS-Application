import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';
import { ms } from '../motion';
import { colors, font } from '../theme';
import { addTicketToWallet } from '../services/wallet';
import { useToast } from './Toast';

// The underlined "Add to wallet" link from Figma ("add to wallet" frame). Tapping it
// opens Apple's Add Pass sheet for the shake's pass. iPhone only.
//   ticketId  the shake to add
//   autoOpen  open the sheet once by itself, after `autoOpen` ms (It's a Shake!)
export default function AddToWalletButton({ ticketId, autoOpen, style }) {
  const toast = useToast();
  const busy = useRef(false); // a double tap opens Wallet once
  const [adding, setAdding] = useState(false);

  const add = async (quiet) => {
    if (busy.current) return;
    busy.current = true;
    setAdding(true);
    try {
      await addTicketToWallet(ticketId);
    } catch (error) {
      if (!quiet) toast(error.message || 'Could not add the pass. Please try again.', { top: true });
    } finally {
      busy.current = false;
      setAdding(false);
    }
  };

  useEffect(() => {
    if (!autoOpen || Platform.OS !== 'ios') return undefined;
    const t = setTimeout(() => add(true), ms(autoOpen)); // quiet: the link is still there to retry
    return () => clearTimeout(t);
  }, []); // once, when it appears

  if (Platform.OS !== 'ios') return null;

  return (
    <Pressable onPress={() => add()} disabled={adding} hitSlop={10} accessibilityRole="button" style={[styles.wrap, style]}>
      <Text style={[styles.text, adding && styles.busy]}>Add to wallet</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center' },
  // Figma: Body (16/24 regular), underlined, black
  text: { fontSize: 16, lineHeight: 24, ...font.regular, color: colors.textPrimary, textDecorationLine: 'underline' },
  busy: { opacity: 0.5 },
});
