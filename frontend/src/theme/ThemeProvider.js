import { createContext, useContext, useMemo } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { themes } from './themes';
import * as tokens from './tokens';

const ThemeContext = createContext(themes.light);

// Wrap the app once (App.js).
//   mode  'light' | 'dark' | 'system'. 'system' follows the phone's setting
//         (also set "userInterfaceStyle": "automatic" in app.json for that to work).
export function ThemeProvider({ mode = 'light', children }) {
  const scheme = useColorScheme();
  const resolved = mode === 'system' ? (scheme === 'dark' ? 'dark' : 'light') : mode;
  return <ThemeContext.Provider value={themes[resolved]}>{children}</ThemeContext.Provider>;
}

// { mode, colors, typeColors, spectrum } for the current theme.
export const useTheme = () => useContext(ThemeContext);

// Styles that depend on the theme, rebuilt only when the theme changes.
//   const useStyles = makeStyles((t, tk) => ({ box: { backgroundColor: t.colors.surface, padding: tk.space[4] } }));
//   function Thing() { const styles = useStyles(); ... }
export function makeStyles(build) {
  return function useStyles() {
    const theme = useTheme();
    return useMemo(() => StyleSheet.create(build(theme, tokens)), [theme]);
  };
}

// The colors for a kind of shake ('bet' | 'dare' | 'iou' | 'favor'), with a neutral fallback.
export function useTypeColors(typeId) {
  const theme = useTheme();
  return theme.typeColors[typeId] ?? { solid: theme.colors.textSecondary, subtle: theme.colors.surface, text: theme.colors.textPrimary };
}
