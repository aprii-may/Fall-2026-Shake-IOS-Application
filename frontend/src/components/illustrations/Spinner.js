import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { EASE, ms } from '../../motion';
import { useTheme } from '../../theme';
import CheckCircle from './CheckCircle';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const POP = Easing.bezier(0.34, 1.56, 0.64, 1); // slight overshoot

// Drawn in a 175 × 175 box, as in the Figma loader: grey track, black arc.
const BOX = 175;
const C = BOX / 2;
const THICK = 12;
const R = C - THICK / 2;
const LENGTH = 2 * Math.PI * R;
const SPIN_ARC = 0.42; // how much of the ring the spinning arc covers

// A loading ring that can also show progress and finish with a check.
//
//   <Spinner />                      spins (waiting for a friend to answer)
//   <Spinner progress={0.6} />       fills to 60% (uploading, counting down)
//   <Spinner done />                 turns into a check circle (shake complete)
//
//   size        width and height on screen (default 48)
//   thickness   ring width on screen; defaults to the Figma proportion
//   color, trackColor   override the arc and track (theme: spinnerArc, spinnerTrack)
//   tint, accent, ink   passed to the check circle shown when done
//   onDoneShown()       called once the check has popped in
export default function Spinner({
  size = 48,
  progress,
  done = false,
  thickness,
  color,
  trackColor,
  tint,
  accent,
  ink,
  onDoneShown,
  style,
  accessibilityLabel = 'Loading',
}) {
  const { colors } = useTheme();
  const determinate = typeof progress === 'number';

  const spin = useRef(new Animated.Value(0)).current;
  const fill = useRef(new Animated.Value(determinate ? clamp(progress) : SPIN_ARC)).current;
  const finish = useRef(new Animated.Value(done ? 1 : 0)).current;
  // Kept in a ref so a new callback each render doesn't restart the animation.
  const onDoneRef = useRef(onDoneShown);
  onDoneRef.current = onDoneShown;

  // Keep turning while there's no progress to show and it isn't done.
  useEffect(() => {
    if (determinate || done) {
      spin.stopAnimation();
      return undefined;
    }
    spin.setValue(0);
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: ms(900), easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [determinate, done, spin]);

  useEffect(() => {
    const to = done ? 1 : determinate ? clamp(progress) : SPIN_ARC;
    Animated.timing(fill, { toValue: to, duration: ms(400), easing: EASE, useNativeDriver: false }).start();
  }, [progress, determinate, done, fill]);

  useEffect(() => {
    Animated.timing(finish, {
      toValue: done ? 1 : 0,
      duration: ms(done ? 520 : 200),
      delay: done ? ms(250) : 0, // let the ring close first
      easing: done ? POP : EASE,
      useNativeDriver: true,
    }).start(({ finished }) => finished && done && onDoneRef.current?.());
  }, [done, finish]);

  const stroke = thickness ? (thickness * BOX) / size : THICK;
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <View
      style={[{ width: size, height: size }, style]}
      accessibilityRole="progressbar"
      accessibilityLabel={done ? 'Done' : accessibilityLabel}
      accessibilityValue={determinate ? { min: 0, max: 100, now: Math.round(clamp(progress) * 100) } : undefined}
    >
      <Animated.View style={{ position: 'absolute', opacity: finish.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ rotate }] }}>
        <Svg width={size} height={size} viewBox={`0 0 ${BOX} ${BOX}`}>
          <Circle cx={C} cy={C} r={R} fill="none" stroke={trackColor ?? colors.spinnerTrack} strokeWidth={stroke} />
          <AnimatedCircle
            cx={C}
            cy={C}
            r={R}
            fill="none"
            stroke={color ?? colors.spinnerArc}
            strokeWidth={stroke}
            strokeDasharray={[LENGTH, LENGTH]}
            strokeDashoffset={fill.interpolate({ inputRange: [0, 1], outputRange: [LENGTH, 0] })}
            transform={`rotate(-90 ${C} ${C})`} // start at 12 o'clock
          />
        </Svg>
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          opacity: finish,
          transform: [{ scale: finish.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
        }}
      >
        <CheckCircle size={size} tint={tint} accent={accent} ink={ink} />
      </Animated.View>
    </View>
  );
}

const clamp = (n) => Math.max(0, Math.min(1, n));
