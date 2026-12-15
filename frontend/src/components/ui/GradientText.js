import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { font, useTheme } from '../../theme';

// Text filled with the Figma "Gradient/Spectrum" (dare → favor → bet → iou), as on
// the "Welcome to Shake" wordmark. SVG text doesn't measure itself, so pass a width
// that fits the string (about 0.6 × fontSize per character for Inter Bold).
export default function GradientText({ children, fontSize = 32, width, colors: stops, fontFamily = font.bold.fontFamily }) {
  const { spectrum } = useTheme();
  const c = stops ?? spectrum;
  const h = Math.round(fontSize * 1.25);
  const w = width ?? Math.round(String(children).length * fontSize * 0.62);
  return (
    <Svg width={w} height={h} accessibilityRole="text" accessibilityLabel={String(children)}>
      <Defs>
        <LinearGradient id="spectrum" x1="0" y1="0" x2="1" y2="0">
          {c.map((color, i) => (
            <Stop key={color + i} offset={i / (c.length - 1)} stopColor={color} />
          ))}
        </LinearGradient>
      </Defs>
      <SvgText x={w / 2} y={fontSize} textAnchor="middle" fill="url(#spectrum)" fontSize={fontSize} fontFamily={fontFamily}>
        {children}
      </SvgText>
    </Svg>
  );
}
