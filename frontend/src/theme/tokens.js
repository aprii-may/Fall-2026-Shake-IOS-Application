// Spacing, radii and type, from the Figma variables (space-*, radius-*, font-size-*)
// and text styles (Heading 1, Heading 2, Title, Body).

export const space = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
};

export const radius = {
  sm: 4, // checkbox
  md: 8, // dropdowns, fields
  lg: 16, // cards, coachmarks
  input: 24, // rounded text fields
  full: 999, // pill buttons
};

export const fontSize = {
  sm: 14,
  md: 16, // Body
  lg: 20, // Title
  xl: 24, // Heading 2
  '2xl': 32, // Heading 1
};

// Inter, loaded in App.js. Spread one into a text style in place of fontWeight.
export const font = {
  regular: { fontFamily: 'Inter_400Regular' },
  medium: { fontFamily: 'Inter_500Medium' },
  semibold: { fontFamily: 'Inter_600SemiBold' },
  bold: { fontFamily: 'Inter_700Bold' },
};

export const FONT_FILES = {
  Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
  Inter_500Medium: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
  Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
  Inter_700Bold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
};

// The Figma text styles. Colors are left out on purpose: add them from the theme.
//   <Text style={[type.heading1, { color: theme.colors.textPrimary }]} />
export const type = {
  heading1: { ...font.bold, fontSize: fontSize['2xl'], lineHeight: 38, letterSpacing: -0.32 },
  heading2: { ...font.bold, fontSize: fontSize.xl, lineHeight: 30, letterSpacing: -0.12 },
  title: { ...font.semibold, fontSize: fontSize.lg, lineHeight: 26, letterSpacing: -0.05 },
  body: { ...font.regular, fontSize: fontSize.md, lineHeight: 22 },
  bodyLarge: { ...font.regular, fontSize: 18, lineHeight: 26, letterSpacing: -0.045 },
  label: { ...font.medium, fontSize: fontSize.lg, lineHeight: 24 },
};

// Sizes shared by components.
export const size = {
  buttonLarge: 52, // screen-level CTAs (Figma Button: Large = 52)
  buttonSmall: 40, // in-card actions
  input: 40,
  checkbox: 32,
  hitTarget: 44,
};
