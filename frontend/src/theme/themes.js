import { neutral as n, spectrum, system, typeHues } from './palette';

// Semantic colors. Components ask for a role ("textSecondary", "coachmarkDark"),
// never a hex value, so a theme can remap every role in one place.
//
// Both themes have exactly the same keys. When you add a role, add it to both.

const light = {
  // Figma: bg/*, text/*, border/*, action/*
  background: n[0],
  backgroundSecondary: n[100],
  surface: n[100],
  surfaceAlt: n[200],
  surfaceSelected: n[700],
  border: n[250],
  textPrimary: n[1000],
  textSecondary: n[700],
  textDisabled: n[500],
  textInverse: n[0],
  placeholder: n[500],
  actionPrimary: n[1000],
  actionPrimaryPressed: n[800],
  actionOnPrimary: n[0],
  actionSecondary: n[100],
  actionOnSecondary: n[1000],

  // Coachmarks: white bubble on dark screens, dark bubble on light ones.
  coachmarkLight: n[0],
  coachmarkLightText: n[1000],
  coachmarkDark: n[800],
  coachmarkDarkText: n[0],
  coachmarkScrim: 'rgba(0,0,0,0.25)',

  // Onboarding background glows (Ellipse 16 and 17 in Figma)
  glowWarm: typeHues.dare.solid,
  glowCool: typeHues.iou.solid,
  pageDot: n[350],
  pageDotActive: n[700],

  // Illustrations (components/illustrations). Accent and screen default to the IOU
  // blue from Figma; pass tint="dare" etc. to an illustration to use another type.
  illustrationInk: n[1000], // outlines, faces
  illustrationPaper: n[0], // plain phone screens
  illustrationAccent: typeHues.iou.solid, // rays, cloud, rings, check circle
  illustrationScreen: typeHues.iou.subtle, // tinted phone screens
  illustrationOnAccent: n[1000], // marks drawn on the accent (check mark)
  spinnerTrack: n[250],
  spinnerArc: n[1000],

  // Existing app roles (kept so the current screens look the same)
  creationBackground: n[1000],
  button: n[1000],
  selectedSurface: n[700],
  toast: n[800],
  formHeader: n[300],
  inputPressed: n[150],
  inputRing: n[400],
  sendButton: n[500],
  cloud: '#E1E1E1',
  ray: n[350],
  doneSurface: n[50],
  doneButton: n[600],
  doneText: n[650],
  paidPill: n[450],
  toggleOn: system.success,
  toggleOff: system.successOff,
  positive: system.success, // Accept (4.2)
  negative: system.danger, // Decline (4.2)
  subtle: n[550],
  scrim: 'rgba(0,0,0,0.35)',
};

const dark = {
  background: n[1000],
  backgroundSecondary: n[900],
  surface: n[900],
  surfaceAlt: n[800],
  surfaceSelected: n[400],
  border: n[800],
  textPrimary: n[0],
  textSecondary: n[450],
  textDisabled: n[600],
  textInverse: n[1000],
  placeholder: n[600],
  actionPrimary: n[0],
  actionPrimaryPressed: n[300],
  actionOnPrimary: n[1000],
  actionSecondary: n[800],
  actionOnSecondary: n[0],

  coachmarkLight: n[0],
  coachmarkLightText: n[1000],
  coachmarkDark: n[150],
  coachmarkDarkText: n[1000],
  coachmarkScrim: 'rgba(0,0,0,0.5)',

  glowWarm: typeHues.dare.solid,
  glowCool: typeHues.iou.solid,
  pageDot: n[700],
  pageDotActive: n[0],

  illustrationInk: n[0],
  illustrationPaper: n[900],
  illustrationAccent: typeHues.iou.solid,
  illustrationScreen: `${typeHues.iou.solid}26`,
  illustrationOnAccent: n[1000],
  spinnerTrack: n[800],
  spinnerArc: n[0],

  creationBackground: n[1000],
  button: n[0],
  selectedSurface: n[400],
  toast: n[150],
  formHeader: n[800],
  inputPressed: n[800],
  inputRing: n[700],
  sendButton: n[600],
  cloud: n[800],
  ray: n[700],
  doneSurface: n[900],
  doneButton: n[450],
  doneText: n[450],
  paidPill: n[700],
  toggleOn: system.success,
  toggleOff: n[700],
  positive: system.success,
  negative: system.danger,
  subtle: n[500],
  scrim: 'rgba(0,0,0,0.6)',
};

// Per-type colors. In dark mode the subtle fills become a low-alpha tint of the solid.
const typeColorsFor = (mode) =>
  Object.fromEntries(
    Object.entries(typeHues).map(([id, hue]) => [
      id,
      {
        solid: hue.solid,
        subtle: mode === 'dark' ? `${hue.solid}26` : hue.subtle, // 26 = 15% alpha
        text: mode === 'dark' ? hue.solid : hue.text,
      },
    ])
  );

export const themes = {
  light: { mode: 'light', colors: light, typeColors: typeColorsFor('light'), spectrum },
  dark: { mode: 'dark', colors: dark, typeColors: typeColorsFor('dark'), spectrum },
};
