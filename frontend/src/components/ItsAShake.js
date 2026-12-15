import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addShakeToCalendar } from '../calendar';
import { success } from '../haptics';
import { EASE, ms } from '../motion';
import { makeStyles } from '../theme';
import { formatDotted } from '../utils/dates';
import AddToWalletButton from './AddToWalletButton';
import HandshakeArt from './HandshakeArt';
import Rise from './Rise';
import SummaryCard from './SummaryCard';
import { useToast } from './Toast';
import Button from './ui/Button';

// "It's a Shake!" (Figma 4.3), on both phones once the shake is accepted: the handshake
// pops in with a success haptic, then View Shake or Add to Calendar.
//   shake   { type, title, date (Date | null), names, detail }
//   onView  close this screen and show the shake
//   walletTicketId  optional: opens Apple's Add Pass sheet once, and shows an "Add to wallet" link
export default function ItsAShake({ shake, onView, walletTicketId }) {
  const wallet = !!walletTicketId;
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const pop = useRef(new Animated.Value(0)).current;
  const [added, setAdded] = useState(false);

  useEffect(() => {
    success();
    Animated.timing(pop, { toValue: 1, duration: ms(500), easing: EASE, useNativeDriver: true }).start();
  }, []); // once, when it appears

  const date = shake.date ? formatDotted(shake.date) : '';

  const addToCalendar = async () => {
    try {
      await addShakeToCalendar({ title: shake.title, deadline: shake.date, notes: [shake.names, shake.detail].filter(Boolean).join('\n') });
      setAdded(true);
      toast('Added to your calendar', { top: true });
    } catch {
      toast("Couldn't add it to your calendar. Check Settings → Privacy → Calendars.", { top: true });
    }
  };

  return (
    <View style={[StyleSheet.absoluteFill, styles.screen, { paddingTop: Math.max(insets.top, 20) + 32, paddingBottom: Math.max(insets.bottom, 20) + (wallet ? 26 : 31) }]}>
      {/* Figma: 4.3's stack ends 64pt from the bottom; "add to wallet" ends 60pt, putting its card at 410 */}
      <View style={styles.top}>
        <Rise play={1} delay={80}>
          <Text style={styles.title}>It’s a Shake!</Text>
        </Rise>
        <Rise play={1} delay={125}>
          <Text style={styles.sub}>Now Active.</Text>
        </Rise>
        <Animated.View
          style={[
            styles.art,
            { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] },
          ]}
          accessibilityLabel="Shake accepted"
        >
          <HandshakeArt type={shake.type} mode="pump" />
        </Animated.View>
      </View>
      <View style={styles.bottom}>
        <Rise play={1} delay={220}>
          <SummaryCard type={shake.type} title={shake.title} date={date} names={shake.names} detail={shake.detail} />
        </Rise>
        <Rise play={1} delay={300} style={[styles.actions, wallet && styles.actionsTight]}>
          <Button label="View Shake" size="block" onPress={onView} />
          {shake.date ? (
            <Button label={added ? 'Added to Calendar' : 'Add to Calendar'} size="block" onPress={addToCalendar} disabled={added} />
          ) : null}
          {wallet ? <AddToWalletButton ticketId={walletTicketId} autoOpen={900} /> : null}
        </Rise>
      </View>
    </View>
  );
}

// Figma 4.3: title, "Now Active." 16pt below, the handshake with rays, then the card
// and two 75pt buttons 24pt apart at the bottom.
const useStyles = makeStyles((t, { font }) => ({
  screen: { zIndex: 90, backgroundColor: t.colors.background, paddingHorizontal: 24, justifyContent: 'space-between' },
  top: { alignItems: 'center' },
  title: { fontSize: 32, lineHeight: 40, ...font.bold, color: t.colors.textPrimary, textAlign: 'center' },
  sub: { fontSize: 20, lineHeight: 28, ...font.medium, color: t.colors.textPrimary, textAlign: 'center', marginTop: 16 },
  art: { marginTop: 25 }, // Figma 4.3: the 195pt art 12pt under "Now Active."'s 41pt box
  bottom: { gap: 24 },
  actions: { gap: 24 },
  // Figma "add to wallet": View Shake, Add to Calendar and the link 12pt apart.
  actionsTight: { gap: 12 },
}));
