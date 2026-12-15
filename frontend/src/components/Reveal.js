import { Animated, StyleSheet, useWindowDimensions } from 'react-native';

// A full-screen view seen through a rounded window that grows out of a rectangle
// on screen (a button or a card), like the prototype's clip-path expand.
//   progress  Animated value (JS driver): 0 = only the rectangle shows, 1 = the whole screen
//   from      { x, y, w, h } on screen
//   radius    the rectangle's corner radius
export default function Reveal({ progress, from, radius, style, children }) {
  const { width: W, height: H } = useWindowDimensions();
  const at = (start, end) => progress.interpolate({ inputRange: [0, 1], outputRange: [start, end] });

  return (
    <Animated.View
      style={[
        styles.window,
        style,
        { top: at(from.y, 0), left: at(from.x, 0), width: at(from.w, W), height: at(from.h, H), borderRadius: at(radius, 0) },
      ]}
    >
      {/* The content stays full-screen and still while the window moves over it. */}
      <Animated.View style={{ position: 'absolute', width: W, height: H, top: at(-from.y, 0), left: at(-from.x, 0) }}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // isolation: children with a zIndex would otherwise draw outside the window.
  window: { position: 'absolute', overflow: 'hidden', isolation: 'isolate' },
});
