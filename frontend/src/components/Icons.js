import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import Svg, { Line, Path, Polyline } from 'react-native-svg';
import { EASE, ms } from '../motion';
import { colors } from '../theme';

// Line icons from the lofi prototype.

const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' };

// Bell (Figma "Bell", 32px): dashboard header
export const Bell = ({ color = colors.textPrimary, size = 32 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" stroke={color} strokeWidth={1.6} {...line} />
  </Svg>
);

// "←" back arrow (dashboard detail, type and form screens)
export const ArrowLeft = ({ color = colors.textPrimary, size = 32 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M19 12H5M12 19l-7-7 7-7" stroke={color} strokeWidth={1.8} {...line} />
  </Svg>
);

// "<" back chevron (Tap to Send)
export const ChevronLeft = ({ color = colors.textPrimary, size = 40 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M15 18l-6-6 6-6" stroke={color} strokeWidth={1.6} {...line} />
  </Svg>
);

// "^" on dropdown buttons; turned upside down while the menu is open.
export const ChevronUp = ({ color = colors.textPrimary }) => (
  <Svg width={12} height={7} viewBox="0 0 12 7">
    <Polyline points="1 6 6 1 11 6" stroke={color} strokeWidth={1.6} {...line} />
  </Svg>
);

export const Plus = ({ color = colors.textInverse }) => (
  <Svg width={24} height={24} viewBox="0 0 24 24">
    <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={1.6} {...line} />
  </Svg>
);

// Figma Icon/x: 24px, 2px stroke. Closes coachmarks.
export const XIcon = ({ color = colors.textPrimary, size = 24 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M18 6L6 18M6 6l12 12" stroke={color} strokeWidth={2} {...line} />
  </Svg>
);

// Tray with an arrow out of it, on the "Share Shake" button.
export const ShareIcon = ({ color = colors.textPrimary, size = 24 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" stroke={color} strokeWidth={1.8} {...line} />
    <Polyline points="16 6 12 2 8 6" stroke={color} strokeWidth={1.8} {...line} />
    <Line x1="12" y1="2" x2="12" y2="15" stroke={color} strokeWidth={1.8} {...line} />
  </Svg>
);

// Link (Figma 5.1 "Venmo/Zelle Link" row)
export const LinkIcon = ({ color = colors.textPrimary, size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" stroke={color} strokeWidth={2} {...line} />
    <Path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" stroke={color} strokeWidth={2} {...line} />
  </Svg>
);

// Smiley shown on the phones once a shake is sent.
export const Smiley = ({ size = 34 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z" stroke={colors.textPrimary} strokeWidth={2} {...line} />
    <Path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" stroke={colors.textPrimary} strokeWidth={2} {...line} />
  </Svg>
);

const AnimatedPath = Animated.createAnimatedComponent(Path);

// A check mark that draws itself when `on` turns true.
//   variant 'card'  white check on the black square of a dashboard card (32px)
//   variant 'dot'   black check in the circle of a selected type card (24px)
//   variant 'pill'  big check on "Handshake complete!" / "You got paid!" (52px)
//   variant 'seal'  check in the 150pt circle on It's a Shake! (80px)
const CHECKS = {
  card: { box: 32, d: 'M9 16.5l4.6 4.6L23.5 11', length: 24, width: 3, delay: 60 },
  dot: { box: 24, d: 'M5.5 12.5l4 4 9-9', length: 22, width: 2.6, delay: 100 },
  pill: { box: 52, d: 'M13 27l9 9 17-19', length: 50, width: 7, delay: 350 },
  seal: { box: 80, d: 'M9 40l18 18 44-42', length: 87, width: 8, delay: 350 },
};

export function DrawnCheck({ on, variant = 'card', color = colors.textInverse, delay }) {
  const c = CHECKS[variant];
  const drawn = useRef(new Animated.Value(on ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(drawn, {
      toValue: on ? 1 : 0,
      duration: ms(on ? 350 : 150),
      delay: on ? ms(delay ?? c.delay) : 0,
      easing: EASE,
      useNativeDriver: false, // SVG props can't use the native driver
    }).start();
  }, [on, drawn, c.delay, delay]);

  return (
    <Svg width={c.box} height={c.box} viewBox={`0 0 ${c.box} ${c.box}`}>
      <AnimatedPath
        d={c.d}
        stroke={color}
        strokeWidth={c.width}
        strokeDasharray={[c.length, c.length]}
        strokeDashoffset={drawn.interpolate({ inputRange: [0, 1], outputRange: [c.length, 0] })}
        {...line}
      />
    </Svg>
  );
}
