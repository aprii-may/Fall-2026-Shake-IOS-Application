import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from '../../components/Icons';
import TypeIcon from '../../components/TypeIcon';
import Rise from '../../components/Rise';
import Coachmark from '../../components/ui/Coachmark';
import { EASE, ms } from '../../motion';
import { TYPE_IDS, TYPES } from '../../shakeTypes';
import { colors, font, type, typeColors } from '../../theme';

// "Choose your Type of Shake": tap a card to select it (tap again to clear it).
// The selected card grows, fills with its type's color and shows a longer
// description; Confirm slides in.
function TypeCard({ type, selected, height, onPress }) {
  const sel = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const h = useRef(new Animated.Value(height)).current;

  useEffect(() => {
    Animated.timing(sel, { toValue: selected ? 1 : 0, duration: ms(250), easing: EASE, useNativeDriver: false }).start();
  }, [selected, sel]);

  useEffect(() => {
    Animated.timing(h, { toValue: height, duration: ms(550), easing: EASE, useNativeDriver: false }).start();
  }, [height, h]);

  const range = { inputRange: [0, 1] };
  const hue = typeColors[type];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.cardWrap, pressed && styles.pressed]}
    >
      <Animated.View
        style={[
          styles.card,
          { height: h, backgroundColor: sel.interpolate({ ...range, outputRange: [hue.subtle, hue.solid] }) },
        ]}
      >
        <Text style={styles.name}>{TYPES[type].label}</Text>
        <View style={styles.desc}>
          <Animated.Text
            numberOfLines={1} // one line in Figma 2.1; shrinks a little on narrow phones
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.descText,
              { opacity: sel.interpolate({ ...range, outputRange: [1, 0] }) },
              { transform: [{ translateY: sel.interpolate({ ...range, outputRange: [0, -6] }) }] },
            ]}
          >
            {TYPES[type].short}
          </Animated.Text>
          <Animated.Text
            style={[
              styles.descText,
              styles.long,
              { opacity: sel },
              { transform: [{ translateY: sel.interpolate({ ...range, outputRange: [6, 0] }) }] },
            ]}
          >
            {TYPES[type].long}
          </Animated.Text>
        </View>
        <View style={styles.icon}>
          <TypeIcon type={type} inverse={selected} />
        </View>
      </Animated.View>
    </Pressable>
  );
}

export default function TypeStep({ selected, onSelect, onConfirm, onBack, play }) {
  const insets = useSafeAreaInsets();
  const st = Math.max(insets.top, 20);
  const sb = Math.max(insets.bottom, 20);
  const [listH, setListH] = useState(0);

  // Card heights from the space available, as in the prototype.
  const avail = Math.max(0, listH - 33 - 30);
  const big = Math.min(154, avail * 0.34);
  const base = Math.min(117, avail / 4);
  const heightOf = (t) => (!selected ? base : t === selected ? big : (avail - big) / 3);

  const confirm = useRef(new Animated.Value(selected ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(confirm, { toValue: selected ? 1 : 0, duration: ms(450), easing: EASE, useNativeDriver: true }).start();
  }, [selected, confirm]);

  return (
    <View style={styles.screen}>
      <Rise play={play} delay={150} style={[styles.back, { top: st + 22 }]}>
        <Pressable onPress={onBack} hitSlop={8} accessibilityLabel="Back" style={styles.backButton}>
          <ArrowLeft color={colors.textInverse} />
        </Pressable>
      </Rise>
      <Rise play={play} delay={195} style={[styles.kickerWrap, { top: st + 63 }]}>
        <Text style={styles.kicker}>Choose your</Text>
      </Rise>
      <Rise play={play} delay={240} style={[styles.kickerWrap, { top: st + 93 }]}>
        <Text style={styles.title}>Type of Shake</Text>
      </Rise>

      <View
        style={[styles.list, { top: st + 129, bottom: sb + 126 }]}
        onLayout={(e) => setListH(e.nativeEvent.layout.height)}
      >
        {listH > 0 &&
          TYPE_IDS.map((t, i) => (
            <Rise key={t} play={play} delay={285 + i * 45} style={styles.rise}>
              <TypeCard
                type={t}
                selected={selected === t}
                height={heightOf(t)}
                onPress={() => onSelect(selected === t ? null : t)}
              />
            </Rise>
          ))}
      </View>

      <Animated.View
        pointerEvents={selected ? 'auto' : 'none'}
        style={[
          styles.confirmWrap,
          {
            bottom: sb + 55,
            opacity: confirm,
            transform: [{ translateY: confirm.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
          },
        ]}
      >
        <Pressable onPress={onConfirm} style={({ pressed }) => [styles.confirm, pressed && styles.pressedPill]}>
          <Text style={styles.confirmText}>Confirm</Text>
        </Pressable>
      </Animated.View>

      {/* First-run tip, over the first card (Figma "Create a Shake") */}
      <Coachmark
        id="createShake"
        variant="light"
        arrow="up"
        arrowX={56}
        scrim
        delay={700}
        style={{ top: st + 130, left: 25, right: 61, maxWidth: 316 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.creationBackground },
  back: { position: 'absolute', left: 20, zIndex: 4 },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  kickerWrap: { position: 'absolute', left: 29 },
  kicker: { fontSize: 20, ...font.medium, lineHeight: 28, color: colors.textInverse },
  title: { fontSize: 32, ...font.bold, lineHeight: 40, color: colors.textInverse },
  list: {
    position: 'absolute',
    left: 22,
    right: 22,
    paddingTop: 20,
    paddingHorizontal: 6, // room for the 345pt Figma card on a 402pt screen
    paddingBottom: 13,
    alignItems: 'center',
    gap: 10,
  },
  rise: { width: '100%', alignItems: 'center' },
  cardWrap: { width: '100%', maxWidth: 345 }, // Figma 2.1 card: 345 wide, padding 10/16
  pressed: { transform: [{ scale: 0.97 }] },
  card: { borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16, overflow: 'hidden' },
  name: { fontSize: 32, ...font.bold, lineHeight: 40, color: colors.textPrimary },
  // Full width under the title, as in Figma (the icon sits beside the title, not the text).
  desc: { marginTop: 1 },
  descText: { ...type.title, color: colors.textPrimary },
  long: { position: 'absolute', top: 0, left: 0, right: 0 },
  icon: { position: 'absolute', right: 12, top: 12 },
  confirmWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  confirm: {
    width: 250, // Figma 2.1–2.3 Confirm: 250x50
    height: 50,
    borderRadius: 24,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedPill: { transform: [{ scale: 0.96 }] },
  confirmText: { fontSize: 24, ...font.bold, lineHeight: 32, color: colors.textPrimary },
});
