import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import { EASE, ms } from '../motion';

// Fades its children in while they rise 18px, each time `play` changes (and isn't
// 0). Give items increasing delays for the prototype's staggered entrances.
export default function Rise({ play, delay = 0, style, children, pointerEvents }) {
  const shown = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!play) return;
    shown.setValue(0);
    Animated.timing(shown, { toValue: 1, duration: ms(480), delay: ms(delay), easing: EASE, useNativeDriver: true }).start();
  }, [play, delay, shown]);

  return (
    <Animated.View
      pointerEvents={pointerEvents}
      style={[
        style,
        {
          opacity: shown,
          transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
