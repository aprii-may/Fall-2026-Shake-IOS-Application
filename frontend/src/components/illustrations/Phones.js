import Svg, { Circle } from 'react-native-svg';
import { fitSize, useIllustrationColors } from './colors';
import { Cloud, CLOUD_W, PhonePair, Ray } from './parts';

// The two-phone illustrations. Each takes:
//   width | height          size on screen (the other follows the aspect ratio)
//   tint                    a shake type ('bet' | 'dare' | 'iou' | 'favor') for accent + screen
//   ink, paper, accent, screen   override one color (see colors.js)
// plus any other Svg prop (style, accessibilityLabel…).

// Fitted to the Figma art: the pair's inner top corners touch on the axis.
export const BIG_PHONE = { w: 105.5, h: 219.5, angle: 30, radius: 15, strokeWidth: 10 };

// Where things sit in the "Sent" drawing (506 × 380).
export const SENT_LAYOUT = {
  axis: 252,
  offset: 100,
  cy: 202,
  face: 30,
  cloud: { x: 0, y: 72, scale: 505 / CLOUD_W },
  rays: [
    { from: [166, 5], to: [211, 50] },
    { from: [344, 5], to: [299, 50] },
  ],
  // The burst's middle ray, moved into this drawing (sits above it, at y < 0).
  centerRay: { from: [253, -33.5], to: [253, 30.5] },
};

// Phones touching, rays above. "Ready to Shake?" (400 × 362 drawing)
export function PhonesBurst({ width, height, tint, ink, paper, accent, screen, ...svg }) {
  const c = useIllustrationColors({ tint, ink, paper, accent, screen });
  return (
    <Svg {...fitSize({ width, height }, 400, 362)} viewBox="0 0 400 362" accessibilityLabel="Two phones shaking" {...svg}>
      <Ray from={[113, 43]} to={[157, 87]} color={c.accent} />
      <Ray from={[199.5, 4.5]} to={[199.5, 68.5]} color={c.accent} />
      <Ray from={[286, 43]} to={[242, 87]} color={c.accent} />
      <PhonePair axis={198.5} offset={99} cy={240} {...BIG_PHONE} ink={c.ink} fill={c.screen} />
    </Svg>
  );
}

// Plain outlined phones, no rays. Waiting / not sent yet. (400 × 250 drawing)
export function PhonesIdle({ width, height, tint, ink, paper, accent, screen, ...svg }) {
  const c = useIllustrationColors({ tint, ink, paper, accent, screen });
  return (
    <Svg {...fitSize({ width, height }, 400, 250)} viewBox="0 115 400 250" accessibilityLabel="Two phones" {...svg}>
      <PhonePair axis={198.5} offset={99} cy={240} {...BIG_PHONE} ink={c.ink} fill={c.paper} />
    </Svg>
  );
}

// Smiling phones on a cloud with two rays. "Sent" / handshake complete. (506 × 380 drawing)
export function PhonesSent({ width, height, tint, ink, paper, accent, screen, ...svg }) {
  const L = SENT_LAYOUT;
  const c = useIllustrationColors({ tint, ink, paper, accent, screen });
  return (
    <Svg {...fitSize({ width, height }, 506, 380)} viewBox="0 0 506 380" accessibilityLabel="Shake sent" {...svg}>
      {L.rays.map((r, i) => (
        <Ray key={i} from={r.from} to={r.to} color={c.accent} width={8} />
      ))}
      <Cloud {...L.cloud} color={c.accent} />
      <PhonePair axis={L.axis} offset={L.offset} cy={L.cy} {...BIG_PHONE} ink={c.ink} fill={c.screen} face={L.face} />
    </Svg>
  );
}

// Small phones inside rings. Looking for friends nearby. (384 × 384 drawing)
export function PhonesNearby({ width, height, tint, ink, paper, accent, screen, ...svg }) {
  const c = useIllustrationColors({ tint, ink, paper, accent, screen });
  return (
    <Svg {...fitSize({ width, height }, 384, 384)} viewBox="0 0 384 384" accessibilityLabel="Looking for friends nearby" {...svg}>
      <Circle cx={192} cy={192} r={191.5} fill={c.accent} fillOpacity={0.2} />
      <Circle cx={192} cy={192} r={141} fill={c.accent} fillOpacity={0.6} />
      <Circle cx={192} cy={192} r={79} fill={c.accent} />
      <PhonePair axis={192} offset={66.75} cy={191} w={70} h={146} angle={19.5} radius={12} strokeWidth={9} ink={c.ink} fill={c.paper} />
    </Svg>
  );
}
