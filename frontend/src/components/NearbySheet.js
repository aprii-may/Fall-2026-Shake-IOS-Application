import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutAnimation,
  Linking,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ShakeNearby from '../../modules/shake-nearby';
import { sortByDistance, usePeerDistances } from '../hooks/usePeerDistances';
import { EASE, ms } from '../motion';
import { PhonesNearby, Spinner } from './illustrations';
import Button from './ui/Button';
import { colors, font } from '../theme';

// AirDrop-style picker: shows people nearby with Shake open. Tap someone to send
// them the shake. On iPhones with UWB the closest people come first.
//
// Props:
//   visible   show/hide the sheet (scanning runs only while it's visible)
//   subtitle  e.g. "Bet · Who gets a higher grade"
//   onSend    async (peer) => void. Throw to mark that person as failed.
//   onSent    (peer) after a successful send; the parent then closes the sheet
//   notice    short message under the title, e.g. when offline (optional)
//   onClose   called when the sheet is dismissed

const AVATAR = 68;
const STATUS_LABEL = { sending: 'Sending…', failed: 'Tap to retry' };

const initials = (name) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

// The same person can briefly show up twice (old and new broadcast). Keep one per userId.
const dedupe = (peers) => [...new Map(peers.map((p) => [p.userId, p])).values()];

// People fade in and out through LayoutAnimation (see onPeersChanged below).
// Don't add a second opacity animation here: the two can fight and leave a
// person stuck invisible.
function Person({ peer, status, disabled, onPress }) {
  return (
    <View style={styles.person}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Send to ${peer.displayName}`}
        style={({ pressed }) => pressed && { transform: [{ scale: 0.94 }] }}
      >
        <View style={[styles.ring, status && styles[`ring_${status}`]]}>
          <View style={styles.avatar}>
            {status === 'sending' ? (
              <Spinner size={24} thickness={3} accessibilityLabel="Sending" />
            ) : (
              <Text style={styles.initials}>{initials(peer.displayName)}</Text>
            )}
          </View>
        </View>
      </Pressable>
      <Text style={styles.name} numberOfLines={1}>{peer.displayName}</Text>
      <Text style={styles.status} numberOfLines={1}>{STATUS_LABEL[status] ?? ' '}</Text>
    </View>
  );
}

// The nearby illustration, breathing gently while it searches.
function SearchingArt() {
  const breathe = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: ms(1100), easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: ms(1100), easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [breathe]);
  return (
    <Animated.View style={{ transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.02] }) }] }}>
      <PhonesNearby width={120} />
    </Animated.View>
  );
}

export default function NearbySheet({ visible, subtitle, onSend, onSent, notice, onClose }) {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const [peers, setPeers] = useState([]);
  const [statuses, setStatuses] = useState({}); // userId -> 'sending' | 'failed'
  const [denied, setDenied] = useState(false);
  const { distances } = usePeerDistances(peers, visible);
  const ordered = sortByDistance(peers, distances); // closest first; distances aren't shown
  const sending = Object.values(statuses).includes('sending'); // one person per shake

  const shown = useRef(new Animated.Value(0)).current;
  const drag = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      drag.setValue(0);
    }
    Animated.timing(shown, {
      toValue: visible ? 1 : 0,
      duration: ms(visible ? 550 : 400),
      easing: EASE,
      useNativeDriver: true,
    }).start(({ finished }) => finished && !visible && setMounted(false));
  }, [visible, shown, drag]);

  useEffect(() => {
    if (!visible) return undefined;
    setPeers([]);
    setStatuses({});
    setDenied(false);

    const subs = [
      ShakeNearby.addListener('onPeersChanged', ({ peers: next }) => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setPeers(dedupe(next));
      }),
      ShakeNearby.addListener('onPermissionDenied', () => setDenied(true)),
    ];
    ShakeNearby.startBrowsing();

    return () => {
      subs.forEach((s) => s.remove());
      ShakeNearby.stopBrowsing();
    };
  }, [visible]);

  // Swipe the sheet down to close it.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 110 || g.vy > 0.5) closeRef.current();
        else Animated.timing(drag, { toValue: 0, duration: ms(300), easing: EASE, useNativeDriver: true }).start();
      },
    })
  ).current;

  const send = async (peer) => {
    setStatuses((s) => ({ ...s, [peer.userId]: 'sending' }));
    try {
      await onSend(peer);
      setStatuses(({ [peer.userId]: _, ...rest }) => rest);
      onSent(peer);
    } catch (e) {
      console.log(`Send to ${peer.displayName} failed:`, e?.message);
      setStatuses((s) => ({ ...s, [peer.userId]: 'failed' }));
    }
  };

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.scrim, { opacity: shown }]}>
        <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        {...pan.panHandlers}
        style={[
          styles.sheet,
          {
            paddingBottom: Math.max(insets.bottom, 20) + 14,
            transform: [
              { translateY: Animated.add(drag, shown.interpolate({ inputRange: [0, 1], outputRange: [600, 0] })) },
            ],
          },
        ]}
      >
        <View style={styles.grab} />
        <Text style={styles.title}>Share Shake</Text>
        {subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        {denied ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Shake can't see people nearby</Text>
            <Text style={styles.emptyBody}>Turn on Local Network for Shake in Settings.</Text>
            <Button label="Open Settings" variant="secondary" size="small" onPress={() => Linking.openSettings()} style={styles.settings} />
          </View>
        ) : peers.length === 0 ? (
          <View style={styles.empty}>
            <SearchingArt />
            <Text style={styles.emptyTitle}>Looking for people nearby…</Text>
            <Text style={styles.emptyBody}>Ask them to open Shake and keep Wi-Fi on.</Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {ordered.map((p) => (
              <Person
                key={p.userId}
                peer={p}
                status={statuses[p.userId]}
                disabled={sending}
                onPress={() => send(p)}
              />
            ))}
          </View>
        )}

        <Button label="Cancel" variant="secondary" onPress={onClose} style={styles.cancel} />
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.scrim },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 380,
    backgroundColor: colors.background,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 24,
  },
  grab: { alignSelf: 'center', width: 70, height: 5, borderRadius: 5, backgroundColor: colors.ray, marginTop: 21, marginBottom: 24 },
  title: { fontSize: 32, ...font.bold, lineHeight: 40, color: colors.textPrimary, textAlign: 'center' },
  subtitle: { fontSize: 20, ...font.medium, lineHeight: 28, color: colors.textSecondary, textAlign: 'center', marginTop: 6 },
  notice: {
    marginTop: 12,
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.surface,
    color: colors.textSecondary,
    fontSize: 14,
    ...font.regular,
    textAlign: 'center',
  },

  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 28, rowGap: 16 },
  person: { width: '25%', minWidth: 84, alignItems: 'center' },
  ring: {
    width: AVATAR + 8,
    height: AVATAR + 8,
    borderRadius: (AVATAR + 8) / 2,
    borderWidth: 3,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring_sending: { borderColor: colors.inputRing },
  ring_failed: { borderColor: colors.placeholder, borderStyle: 'dashed' },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { color: colors.textPrimary, fontSize: 24, ...font.bold },
  name: { marginTop: 6, fontSize: 14, ...font.semibold, color: colors.textPrimary, maxWidth: 84 },
  status: { fontSize: 12, ...font.regular, color: colors.subtle },

  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 8 },
  emptyTitle: { fontSize: 17, ...font.semibold, color: colors.textPrimary, marginTop: 8 },
  emptyBody: { fontSize: 15, ...font.regular, color: colors.subtle, textAlign: 'center' },
  settings: { marginTop: 8 },
  cancel: { marginTop: 28, alignSelf: 'stretch' },
});
