import { AccessibilityInfo, Easing } from 'react-native';

// The prototype's easing for every move: cubic-bezier(.32,.72,0,1).
export const EASE = Easing.bezier(0.32, 0.72, 0, 1);

// With Reduce Motion on, every animation finishes at once.
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled().then((on) => {
  reduceMotion = on;
});
AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => {
  reduceMotion = on;
});

// Use for every duration and delay: ms(600).
export const ms = (n) => (reduceMotion ? 1 : n);
