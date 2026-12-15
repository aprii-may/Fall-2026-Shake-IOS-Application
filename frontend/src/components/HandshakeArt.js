import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { ms } from '../motion';

// The 3D handshake from Figma, in the shake type's color, with the Figma motion
// (measured from the Motion timeline: 2s, in points of its 195pt box).
//   float  3.1 Ready to Shake, 4.2 Incoming Shake: the hands drift up 4.8pt and back (loops)
//   pump   4.3 It's a Shake! (both sides confirmed): the hands grow from their top
//          edge and settle, and the rays pop in above them. Plays once and holds the
//          last frame (hands at their original size, rays shown).
//
//   type   'bet' | 'dare' | 'iou' | 'favor'
//   mode   'float' | 'pump'
//   size   width and height in points (Figma: 195)

const IMAGES = {
  bet: [require('../assets/handshake/bet.png'), require('../assets/handshake/bet-rays.png')],
  dare: [require('../assets/handshake/dare.png'), require('../assets/handshake/dare-rays.png')],
  iou: [require('../assets/handshake/iou.png'), require('../assets/handshake/iou-rays.png')],
  favor: [require('../assets/handshake/favor.png'), require('../assets/handshake/favor-rays.png')],
};

const LOOP = 2000;
const BOX = 195; // Figma's box; the keyframes below are in its points

const sine = (p) => (1 - Math.cos(Math.PI * p)) / 2;
const quadOut = (p) => 1 - (1 - p) ** 2;
const expoOut = (p) => (p >= 1 ? 1 : 1 - 2 ** (-10 * p));

// Keyframes [time 0..1, value, easing into this key] sampled into an interpolation.
function track(keys, steps = 80) {
  const inputRange = [];
  const outputRange = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    let j = 1;
    while (j < keys.length - 1 && keys[j][0] < t) j += 1;
    const [t0, v0] = keys[j - 1];
    const [t1, v1, ease = sine] = keys[j];
    const p = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 1;
    inputRange.push(t);
    outputRange.push(v0 + (v1 - v0) * ease(p));
  }
  return { inputRange, outputRange };
}

const FLOAT = track([[0, 0], [0.05, 0], [0.45, -4.8], [0.55, -4.8], [0.95, 0], [1, 0]]);
// Pump: the hands grow from their top edge to 1.3x, settle near 1.2x, and shrink back.
const PUMP = track([[0, 1], [0.15, 1.3, quadOut], [0.5, 1.21], [0.75, 1.22], [1, 1]]);
const RAYS = track([[0, 0], [0.1225, 0], [0.26, 1, expoOut], [0.41, 0.91], [0.62, 0.975], [1, 0.78]]);

// The rays grow from their bottom center (see the -rays images); the hands from their top.
const RAYS_ORIGIN = '50.7% 24.2%';
const HANDS_ORIGIN = '50% 26.7%';

export default function HandshakeArt({ type, mode = 'float', size = BOX }) {
  const [hands, rays] = IMAGES[type] ?? IMAGES.iou;
  const clock = useRef(new Animated.Value(0)).current;
  const still = ms(LOOP) < LOOP; // Reduce Motion: no looping

  useEffect(() => {
    if (still) return undefined;
    clock.setValue(0);
    const once = Animated.timing(clock, { toValue: 1, duration: LOOP, easing: Easing.linear, useNativeDriver: true });
    // Pump plays once and holds its last frame; float keeps looping.
    const anim =
      mode === 'pump'
        ? once
        : Animated.loop(Animated.sequence([once, Animated.timing(clock, { toValue: 0, duration: 0, useNativeDriver: true })]));
    anim.start();
    return () => anim.stop();
  }, [mode, still, clock]);

  const k = size / BOX;
  const box = { position: 'absolute', top: 0, left: 0, width: size, height: size };
  const pump = mode === 'pump';
  const handMove = still
    ? []
    : pump
      ? [{ scale: clock.interpolate(PUMP) }]
      : [{ translateY: clock.interpolate({ inputRange: FLOAT.inputRange, outputRange: FLOAT.outputRange.map((v) => v * k) }) }];
  const raysScale = still ? 1 : clock.interpolate(RAYS);

  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      {pump ? (
        <Animated.Image source={rays} style={[box, { transformOrigin: RAYS_ORIGIN, transform: [{ scale: raysScale }] }]} />
      ) : null}
      <Animated.Image source={hands} style={[box, { transformOrigin: HANDS_ORIGIN, transform: handMove }]} />
    </View>
  );
}
