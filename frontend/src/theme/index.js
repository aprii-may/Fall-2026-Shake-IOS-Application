// The app's design system. Import from '../theme' anywhere:
//
//   New code (follows light/dark):
//     import { makeStyles, useTheme, useTypeColors, type, space, radius } from '../theme';
//
//   Existing code (static, light theme):
//     import { colors, font } from '../theme';
//
// Layers:
//   palette.js        raw hex values from Figma (never used directly by screens)
//   themes.js         semantic roles for light and dark (textPrimary, coachmarkDark…)
//   tokens.js         spacing, radii, font sizes and text styles
//   ThemeProvider.js  context + hooks

import { themes } from './themes';

export { themes } from './themes';
export { space, radius, fontSize, font, type, size, FONT_FILES } from './tokens';
export { ThemeProvider, useTheme, makeStyles, useTypeColors } from './ThemeProvider';

// Static light colors for code written before the theme provider. Same keys and
// values as the old src/theme.js, so those screens are unchanged. Move a screen to
// makeStyles/useTheme when it should follow dark mode.
export const colors = themes.light.colors;
export const typeColors = themes.light.typeColors;
