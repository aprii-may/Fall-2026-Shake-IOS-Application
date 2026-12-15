import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { EASE, ms } from '../../motion';
import { COACHMARKS, useCoachmark } from '../../onboarding/coachmarks';
import { makeStyles, useTheme } from '../../theme';
import { XIcon } from '../Icons';

const ARROW_W = 30;
const ARROW_H = 15;

// A first-run tip bubble with an arrow, from the Figma "Text Box" frames. Shows
// once per id (see onboarding/coachmarks.js) and hides for good when closed.
// Place it inside the screen's root view; `style` positions the bubble.
//
//   id        key in COACHMARKS (title and text come from there)
//   when      hold the tip back until this is true
//   variant   'light' (white, for dark screens) | 'dark' (#262626, for light screens)
//   arrow     'up' (points at something above) | 'down' (points at something below)
//   arrowX    the arrow's center, in px from the bubble's left edge
//   scrim     dim the screen behind it (Figma "top layer"); a tap on it also closes
//   delay     ms to wait before appearing, so it lands after the screen's entrance
export default function Coachmark({ id, when = true, variant = 'dark', arrow = 'up', arrowX = 60, scrim = false, delay = 500, style }) {
  const { visible, dismiss } = useCoachmark(id, when);
  const styles = useStyles();
  const { colors } = useTheme();
  const shown = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  // Animate once the bubble is on screen, so the native driver has a view to drive.
  useEffect(() => {
    if (!mounted) return;
    Animated.timing(shown, {
      toValue: visible ? 1 : 0,
      duration: ms(visible ? 420 : 200),
      delay: visible ? ms(delay) : 0,
      easing: EASE,
      useNativeDriver: true,
    }).start(({ finished }) => finished && !visible && setMounted(false));
  }, [mounted, visible, delay, shown]);

  if (!mounted) return null;

  const copy = COACHMARKS[id];
  const fill = variant === 'light' ? colors.coachmarkLight : colors.coachmarkDark;
  const ink = variant === 'light' ? colors.coachmarkLightText : colors.coachmarkDarkText;
  const lift = arrow === 'up' ? 8 : -8; // drifts toward what it points at

  const arrowShape = (
    <Svg
      width={ARROW_W}
      height={ARROW_H}
      viewBox={`0 0 ${ARROW_W} ${ARROW_H}`}
      style={[styles.arrow, { left: arrowX - ARROW_W / 2 }, arrow === 'down' && styles.arrowDown]}
    >
      <Path d={`M0 ${ARROW_H} L${ARROW_W / 2 - 3} 2 Q${ARROW_W / 2} -1 ${ARROW_W / 2 + 3} 2 L${ARROW_W} ${ARROW_H} Z`} fill={fill} />
    </Svg>
  );

  return (
    <>
      {scrim && (
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrimLayer, { opacity: shown }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityLabel="Close tip" />
        </Animated.View>
      )}
      <Animated.View
        pointerEvents={visible ? 'box-none' : 'none'}
        style={[
          styles.wrap,
          style,
          { opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [lift, 0] }) }] },
        ]}
        accessibilityLiveRegion="polite"
      >
        {arrow === 'up' && arrowShape}
        <View style={[styles.bubble, { backgroundColor: fill }]} accessible accessibilityLabel={`${copy.title}. ${copy.body}`}>
          <Text style={[styles.title, { color: ink }]}>{copy.title}</Text>
          <Text style={[styles.body, { color: ink }]}>{copy.body}</Text>
        </View>
        {arrow === 'down' && arrowShape}
        <Pressable
          onPress={dismiss}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Close tip"
          style={[styles.close, arrow === 'up' && { top: ARROW_H }]}
        >
          <XIcon color={ink} />
        </Pressable>
      </Animated.View>
    </>
  );
}

const useStyles = makeStyles((t, { radius, space, type }) => ({
  scrimLayer: { backgroundColor: t.colors.coachmarkScrim, zIndex: 20 },
  wrap: { position: 'absolute', zIndex: 21 },
  arrow: { position: 'relative' },
  arrowDown: { transform: [{ rotate: '180deg' }] },
  bubble: {
    borderRadius: radius.lg,
    paddingTop: space[4],
    paddingBottom: space[4],
    paddingLeft: 18,
    paddingRight: 48, // room for the close button
    gap: space[1],
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  title: { ...type.title, lineHeight: 24 },
  body: { ...type.body, lineHeight: 20 },
  close: { position: 'absolute', right: 0, top: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));
