import { useTheme } from '../../theme';

// The colors every illustration is drawn with, from the theme:
//   ink     outlines, faces, the check circle ring
//   paper   plain phone screens
//   accent  rays, cloud, rings, check circle
//   screen  tinted phone screens
//   mark    marks drawn on the accent (the check)
//
// Recolor any illustration three ways, from broadest to narrowest:
//   1. Change the theme roles (illustrationInk, illustrationAccent…) in theme/themes.js.
//   2. tint="dare" uses a shake type's colors (accent = solid, screen = subtle).
//   3. Pass a color directly: <CheckCircle accent="#F769A9" ink="#FFF" />.
export function useIllustrationColors({ tint, ink, paper, accent, screen, mark } = {}) {
  const { colors, typeColors } = useTheme();
  const hue = tint ? typeColors[tint] : null;
  return {
    ink: ink ?? colors.illustrationInk,
    paper: paper ?? colors.illustrationPaper,
    accent: accent ?? hue?.solid ?? colors.illustrationAccent,
    screen: screen ?? hue?.subtle ?? colors.illustrationScreen,
    mark: mark ?? colors.illustrationOnAccent, // stays dark so it reads on the accent in both themes
  };
}

// Width and height for an illustration drawn in a w × h box: give width or height
// (or neither, for the drawing's own size) and the other follows the aspect ratio.
export function fitSize({ width, height }, w, h) {
  if (width != null) return { width, height: (width * h) / w };
  if (height != null) return { width: (height * w) / h, height };
  return { width: w, height: h };
}
