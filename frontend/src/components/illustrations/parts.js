import { Ellipse, G, Line, Path, Rect } from 'react-native-svg';

// Building blocks shared by the illustrations, so every phone, ray and face
// matches. Coordinates are in each illustration's own drawing units.

// A phone outline, tilted `angle` degrees clockwise around its center.
// Children are drawn on the screen and tilt with it (faces).
export function Phone({ cx, cy, w, h, angle = 0, radius = 15, ink, fill, strokeWidth = 10, children }) {
  return (
    <G transform={`rotate(${angle} ${cx} ${cy})`}>
      <Rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        rx={radius}
        fill={fill}
        stroke={ink}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      {children}
    </G>
  );
}

// A short rounded line, for the "shake" rays.
export const Ray = ({ from, to, color, width = 9 }) => (
  <Line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} stroke={color} strokeWidth={width} strokeLinecap="round" />
);

// The smiley from Icons.js, scaled to radius r and centered on (cx, cy).
export function Face({ cx, cy, r, ink }) {
  const s = r / 10; // the icon's circle has radius 10 in a 24 box
  return (
    <G transform={`translate(${cx - 12 * s} ${cy - 12 * s}) scale(${s})`}>
      <Path d="M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z" fill="none" stroke={ink} strokeWidth={1.6} />
      <Path
        d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"
        fill="none"
        stroke={ink}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </G>
  );
}

// The cloud behind the phones once sent, in a 276 × 168 box.
export const CLOUD_W = 276;
export const CLOUD_H = 168;
export const PUFFS = [
  { cx: 105.91, cy: 53.85, rx: 68.68, ry: 53.85 },
  { cx: 48.15, cy: 85.43, rx: 48.14, ry: 45.23 },
  { cx: 191.91, cy: 63.18, rx: 45.57, ry: 44.51 },
  { cx: 202.83, cy: 96.92, rx: 73.17, ry: 52.41 },
  { cx: 129.66, cy: 130.66, rx: 64.19, ry: 37.33 },
];

export function Cloud({ x = 0, y = 0, scale = 1, color }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${scale})`}>
      {PUFFS.map((p, i) => (
        <Ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={color} />
      ))}
    </G>
  );
}

// Two phones leaning into each other, the pair used by most illustrations.
//   axis     x of the line the pair mirrors around
//   offset   distance from the axis to each phone's center
export function PhonePair({ axis, offset, cy, w, h, angle, ink, fill, strokeWidth, radius, face }) {
  const left = axis - offset;
  const right = axis + offset;
  return (
    <>
      <Phone cx={left} cy={cy} w={w} h={h} angle={angle} ink={ink} fill={fill} strokeWidth={strokeWidth} radius={radius}>
        {face ? <Face cx={left} cy={cy} r={face} ink={ink} /> : null}
      </Phone>
      <Phone cx={right} cy={cy} w={w} h={h} angle={-angle} ink={ink} fill={fill} strokeWidth={strokeWidth} radius={radius}>
        {face ? <Face cx={right} cy={cy} r={face} ink={ink} /> : null}
      </Phone>
    </>
  );
}
