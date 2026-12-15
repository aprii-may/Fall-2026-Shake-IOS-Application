import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { warning } from '../haptics';
import { EASE, ms } from '../motion';
import { mainDetail, namesLine } from '../shakeTypes';
import { colors, font, typeColors } from '../theme';
import { formatDotted } from '../utils/dates';
import HandshakeArt from './HandshakeArt';
import Rise from './Rise';
import SummaryCard from './SummaryCard';
import { useToast } from './Toast';

const MOVE = 600;

// "Incoming Shake": a sheet that rises halfway with Accept and Decline. Drag it up,
// or tap the phones, to see the shake's details. Swiping the half sheet down is
// "Not now" (Figma 4.1): it closes and the shake stays pending in Notifications.
//   share       from useIncomingShares; null hides the sheet
//   canceled    the sender canceled it
//   myName      your username, for the card's names line ("Amanda Owes Chris")
//   onAnswer    async (choice) sends the answer
//   onDismiss   after the sheet is gone
//   onAccepted  (share) after the sheet is gone, if they accepted
export default function IncomingShakeSheet({ share, canceled, myName, onAnswer, onDismiss, onAccepted }) {
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const toast = useToast();
  const st = Math.max(insets.top, 20);
  const sb = Math.max(insets.bottom, 20);
  const halfH = 443 + Math.max(0, sb - 34);
  // The full view is drawn for a 874pt-tall iPhone; shorter screens squeeze it.
  const fit = Math.min(1, (H - st - sb) / 751);
  const at = (offset) => st + offset * fit;

  const [shown, setShown] = useState(null); // the share on screen (stays while closing)
  const [full, setFull] = useState(false);
  const [play, setPlay] = useState(0);
  const busy = useRef(false);

  const y = useRef(new Animated.Value(H)).current; // sheet position
  const mode = useRef(new Animated.Value(0)).current; // 0 = half, 1 = full
  const scrim = useRef(new Animated.Value(0)).current;

  const pos = (state) => (state === 'full' ? 0 : state === 'half' ? H - halfH : H);
  const moveTo = (state, done) => {
    setFull(state === 'full');
    Animated.parallel([
      Animated.timing(y, { toValue: pos(state), duration: ms(MOVE), easing: EASE, useNativeDriver: false }),
      Animated.timing(mode, { toValue: state === 'full' ? 1 : 0, duration: ms(MOVE), easing: EASE, useNativeDriver: false }),
      Animated.timing(scrim, { toValue: state ? 1 : 0, duration: ms(500), useNativeDriver: false }),
    ]).start(done);
  };

  // A new share rises in.
  useEffect(() => {
    if (!share) return;
    setShown(share);
    busy.current = false;
    y.setValue(H);
    setPlay((n) => n + 1);
    moveTo('half');
  }, [share]); // only when a new share arrives

  const close = (after) => moveTo(null, () => {
    setShown(null);
    onDismiss();
    after?.();
  });

  useEffect(() => {
    if (!canceled || !shown || busy.current) return;
    busy.current = true;
    close(() => toast(`${shown.from?.username ?? 'They'} canceled the shake`));
  }, [canceled]); // only when the sender cancels

  const accept = () => {
    if (busy.current) return;
    busy.current = true;
    const s = shown;
    onAnswer('accepted').then(
      () => close(() => setTimeout(() => onAccepted(s), ms(250))),
      (e) => close(() => toast(e.message?.includes('409') ? 'This shake was canceled' : "Couldn't send your answer. Try again."))
    );
  };

  const decline = () => {
    if (busy.current) return;
    busy.current = true;
    warning();
    const name = shown.from?.username ?? 'their';
    onAnswer('declined').then(
      () => close(() => toast(`Declined ${name}'s shake`)),
      () => close(() => toast("Couldn't send your answer. Try again."))
    );
  };

  const notNow = () => {
    if (busy.current) return moveTo('half');
    busy.current = true;
    return close(() => toast('Saved for later. Answer it from Notifications.'));
  };

  // Drag between the half and full positions, or down to close (Not now).
  const drag = useRef({ base: 0, full: false }).current;
  const fullRef = useRef(full);
  fullRef.current = full;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: () => {
        y.stopAnimation((v) => {
          drag.base = v;
        });
        drag.full = fullRef.current;
      },
      onPanResponderMove: (_, g) => {
        let next = drag.base + g.dy;
        if (next < 0) next /= 4;
        y.setValue(next);
      },
      onPanResponderRelease: (_, g) => {
        if (!drag.full && (g.dy < -60 || g.vy < -0.4)) moveTo('full');
        else if (!drag.full && (g.dy > 90 || g.vy > 0.6)) notNow();
        else if (drag.full && (g.dy > 110 || g.vy > 0.5)) moveTo('half');
        else moveTo(drag.full ? 'full' : 'half');
      },
    })
  ).current;

  if (!shown) return null;

  const t = shown.ticket ?? {};
  const between = (half, fullValue) => mode.interpolate({ inputRange: [0, 1], outputRange: [half, fullValue] });
  const detail = mainDetail(t.type, t.details) || t.description || '';
  const date = t.deadline ? formatDotted(new Date(t.deadline)) : '';
  const hue = typeColors[t.type] ?? { solid: colors.sendButton, subtle: colors.surface };
  // Accept and Decline use the type's colors on both the half and full sheet.
  const acceptBg = hue.solid;
  const declineBg = hue.subtle;

  return (
    <View style={styles.layer} pointerEvents="box-none">
      <Animated.View style={[styles.scrim, { opacity: scrim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] }) }]} />
      <Animated.View {...pan.panHandlers} style={[styles.sheet, { transform: [{ translateY: y }] }]}>
        <Animated.View style={[styles.grabWrap, { top: between(21, Math.max(16, st - 30)) }]}>
          <Pressable onPress={() => moveTo(full ? 'half' : 'full')} hitSlop={{ top: 14, bottom: 14, left: 30, right: 30 }}>
            <View style={styles.grab} />
          </Pressable>
        </Animated.View>

        <Animated.View style={[styles.row, { top: between(50, at(40)) }]}>
          <Rise play={play} delay={160}>
            <Text style={styles.title}>Incoming Shake</Text>
          </Rise>
        </Animated.View>
        <Animated.View style={[styles.row, { top: between(106, at(96)) }]}>
          <Rise play={play} delay={205}>
            <Text style={styles.sub}>{shown.from?.username ?? 'Someone'} sent you a Shake!</Text>
          </Rise>
        </Animated.View>

        <Animated.View
          style={[
            styles.art,
            // Figma 4.1: 133pt art 141pt below the sheet top; 4.2: 195pt art at top 197
            { top: between(141, at(135)), transform: [{ scale: between(133 / 195, fit) }] },
          ]}
        >
          <Rise play={play} delay={250}>
            <Pressable onPress={() => !full && moveTo('full')} accessibilityLabel="See details">
              <HandshakeArt type={t.type} />
            </Pressable>
          </Rise>
        </Animated.View>

        <Animated.View
          pointerEvents="none"
          style={[styles.card, { top: at(366), opacity: mode, transform: [{ translateY: between(30, 0) }] }]}
        >
          <SummaryCard type={t.type} title={t.title || 'A new Shake'} date={date} names={namesLine(t.type, shown.from?.username, myName)} detail={detail} />
        </Animated.View>

        <Animated.View style={[styles.buttonWrap, { top: between(281, at(579)), height: between(50, 75 * fit), left: between(17, 21), right: between(18, 20) }]}>
          <Rise play={play} delay={295} style={styles.fill}>
            <Pressable onPress={accept} style={({ pressed }) => [styles.fill, pressed && styles.pressed]}>
              <Animated.View style={[styles.button, { backgroundColor: acceptBg }]}>
                <Text style={styles.buttonText}>Accept</Text>
              </Animated.View>
            </Pressable>
          </Rise>
        </Animated.View>
        <Animated.View style={[styles.buttonWrap, { top: between(343, at(676)), height: between(50, 75 * fit), left: between(17, 21), right: between(18, 20) }]}>
          <Rise play={play} delay={340} style={styles.fill}>
            <Pressable onPress={decline} style={({ pressed }) => [styles.fill, pressed && styles.pressed]}>
              <Animated.View style={[styles.button, { backgroundColor: declineBg }]}>
                <Text style={styles.buttonText}>Decline</Text>
              </Animated.View>
            </Pressable>
          </Rise>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 80 }, // above PaidScreen
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#000' },
  sheet: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  grabWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  grab: { width: 70, height: 5, borderRadius: 5, backgroundColor: colors.ray },
  row: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  title: { fontSize: 32, ...font.bold, lineHeight: 40, color: colors.textPrimary, textAlign: 'center' },
  sub: { fontSize: 20, ...font.medium, lineHeight: 28, color: colors.textPrimary, textAlign: 'center' },
  art: { position: 'absolute', left: 0, right: 0, alignItems: 'center', transformOrigin: 'top' },
  card: { position: 'absolute', left: 31, right: 30 }, // Figma 4.1–4.2: 341pt card
  // Figma buttons: 367x50 on the half sheet (4.1), 361x75 on the full sheet (4.2)
  buttonWrap: { position: 'absolute' },
  fill: { flex: 1 },
  button: { flex: 1, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.97 }] },
  buttonText: { fontSize: 20, ...font.medium, lineHeight: 28, color: colors.textPrimary },
});
