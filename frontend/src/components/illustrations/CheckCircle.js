import Svg, { Circle, Polyline } from 'react-native-svg';
import { fitSize, useIllustrationColors } from './colors';

// A filled circle with a check: done, accepted, paid. (300 × 300 drawing)
//   size    width and height on screen
//   tint, ink, accent, mark   colors (see colors.js); ink is the ring, mark the check
export default function CheckCircle({ size = 64, tint, ink, accent, mark, ...svg }) {
  const c = useIllustrationColors({ tint, ink, accent, mark });
  return (
    <Svg {...fitSize({ width: size }, 300, 300)} viewBox="0 0 300 300" accessibilityLabel="Done" {...svg}>
      <Circle cx={150} cy={150} r={147.5} fill={c.accent} stroke={c.ink} strokeWidth={5} />
      <Polyline
        points="98,160 132,194 211,117"
        fill="none"
        stroke={c.mark}
        strokeWidth={8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
