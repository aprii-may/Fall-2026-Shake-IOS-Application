import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import { EASE, ms } from '../motion';
import { colors, font, type, typeColors } from '../theme';
import { formatDotted } from '../utils/dates';
import TypeIcon from './TypeIcon';

const MOVE_MS = 550;

// One shake on the dashboard. It has two layouts that cross-fade: the regular one,
// and a bigger "featured" one for the card at the top of the list. The featured
// card's background grows down; the dashboard pushes the cards below it by `grow`.
//   mode       'upcoming' or 'past'. As in Figma's Shake Card: the featured card shows
//              names and the detail line, a compact card shows names only.
//   push       how far to move this card down (the featured card above it grew)
//   onGrow     (pixels) how much taller this card gets when featured
//   flash      change it to flash the background (a new card)
//   appearDelay  fade in after this many ms when first shown
export default function ShakeCard({
  shake,
  mode,
  featured,
  push,
  onGrow,
  onPress,
  flash,
  appearDelay = 0,
}) {
  const progress = useRef(new Animated.Value(featured ? 1 : 0)).current;
  const pushY = useRef(new Animated.Value(push)).current;
  const flashed = useRef(new Animated.Value(0)).current;
  const appear = useRef(new Animated.Value(0)).current;
  const [regH, setRegH] = useState(0);
  const [featH, setFeatH] = useState(0);
  const grow = Math.max(0, featH - regH);

  useEffect(() => {
    Animated.timing(progress, { toValue: featured ? 1 : 0, duration: ms(MOVE_MS), easing: EASE, useNativeDriver: false }).start();
  }, [featured, progress]);

  useEffect(() => {
    Animated.timing(pushY, { toValue: push, duration: ms(MOVE_MS), easing: EASE, useNativeDriver: false }).start();
  }, [push, pushY]);

  useEffect(() => {
    onGrow?.(shake.id, grow);
  }, [grow, shake.id, onGrow]);

  useEffect(() => {
    Animated.timing(appear, { toValue: 1, duration: ms(480), delay: ms(appearDelay), easing: EASE, useNativeDriver: false }).start();
  }, []); // only when the card first appears

  useEffect(() => {
    if (!flash) return;
    flashed.setValue(1);
    Animated.timing(flashed, { toValue: 0, duration: ms(1500), delay: ms(350), useNativeDriver: false }).start();
  }, [flash, flashed]);

  const hue = typeColors[shake.type] ?? { subtle: colors.surface, solid: colors.textSecondary };
  const range = { inputRange: [0, 1] };
  const date = shake.date ? formatDotted(shake.date) : 'No deadline';

  const layer = (kind) => (
    <>
      <Text style={[styles.title, kind === 'feat' && styles.featTitle]}>{shake.title}</Text>
      <Text style={[styles.date, kind === 'feat' && styles.featDate]}>{date}</Text>
      <Text style={[styles.names, kind === 'feat' && styles.featNames]}>{shake.names}</Text>
      {kind === 'feat' && mode === 'upcoming' && shake.detail ? (
        <Text style={styles.detail}>{shake.detail}</Text>
      ) : null}
    </>
  );

  return (
    <Animated.View
      style={{
        opacity: appear,
        transform: [
          { translateY: Animated.add(pushY, appear.interpolate({ ...range, outputRange: [12, 0] })) },
        ],
      }}
    >
      <Pressable onPress={onPress} style={({ pressed }) => pressed && styles.pressed} accessibilityRole="button">
        <Animated.View
          style={[
            styles.bg,
            {
              height: regH ? progress.interpolate({ ...range, outputRange: [regH, regH + grow] }) : '100%',
              backgroundColor: flashed.interpolate({ ...range, outputRange: [hue.subtle, `${hue.solid}66`] }),
            },
          ]}
        />
        <Animated.View
          onLayout={(e) => setRegH(e.nativeEvent.layout.height)}
          style={[
            styles.reg,
            {
              opacity: progress.interpolate({ ...range, outputRange: [1, 0] }),
              transform: [{ scale: progress.interpolate({ ...range, outputRange: [1, 1.14] }) }],
            },
          ]}
        >
          {layer('reg')}
        </Animated.View>
        <Animated.View
          onLayout={(e) => setFeatH(e.nativeEvent.layout.height)}
          pointerEvents="none"
          style={[
            styles.feat,
            { opacity: progress, transform: [{ scale: progress.interpolate({ ...range, outputRange: [0.86, 1] }) }] },
          ]}
        >
          {layer('feat')}
        </Animated.View>
      </Pressable>

      {/* Type symbol (Figma Local components), top right */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.iconWrap,
          {
            transform: [
              { translateX: progress.interpolate({ ...range, outputRange: [0, -1] }) },
              { translateY: progress.interpolate({ ...range, outputRange: [0, 4] }) }, // padding 16 -> 20
            ],
          },
        ]}
      >
        <TypeIcon type={shake.type} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressed: { transform: [{ scale: 0.98 }] },
  bg: { position: 'absolute', top: 0, left: 0, right: 0, borderRadius: 16 },
  // Figma "Shake Card": Compact has padding 16 and no gap; Featured has padding
  // 20/16/32/16 and a 4pt gap. The title leaves 32pt for the type icon.
  reg: { padding: 16, transformOrigin: 'top left' },
  feat: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 20,
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 4,
    transformOrigin: 'top left',
  },
  title: { ...type.heading2, letterSpacing: -0.12, paddingRight: 32, color: colors.textSecondary },
  date: { ...font.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.05, color: colors.textSecondary },
  names: { ...font.regular, fontSize: 18, lineHeight: 26, letterSpacing: -0.045, color: colors.textSecondary },
  detail: { ...type.body, color: colors.textSecondary },
  featTitle: { ...type.heading1, letterSpacing: -0.32, color: colors.textPrimary },
  featDate: { ...type.heading2, color: colors.textPrimary },
  featNames: { ...font.medium, fontSize: 20 },
  iconWrap: { position: 'absolute', right: 16, top: 16 },
});
