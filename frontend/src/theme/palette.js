// Raw color values. Nothing in the app should import these directly: screens and
// components use the semantic names in themes.js (theme.colors.textPrimary, not
// palette.neutral[1000]). Change a value here and every theme that uses it follows.
//
// Values come from the Shake Hifi Figma file's variables (bg/*, text/*,
// action/*, type/*). Keep the names in sync with Figma when the file changes.

export const neutral = {
  0: '#FFFFFF',
  50: '#F8F8F8',
  100: '#F5F5F5', // bg/secondary
  150: '#EFEFEF',
  200: '#E7E7E7',
  250: '#E5E5E5', // border/default
  300: '#DFDFDF',
  350: '#D9D9D9',
  400: '#D4D4D4',
  450: '#C0C0C0',
  500: '#A3A3A3', // text/disabled
  550: '#737373',
  600: '#696969',
  650: '#5B5B5B',
  700: '#525252', // text/secondary, surface-selected
  800: '#262626', // action-primary-pressed, dark coachmarks
  900: '#1E1E1E',
  1000: '#000000', // text/primary, action-primary
};

// One solid and one subtle color per kind of shake (type/<kind>-solid, -subtle).
export const typeHues = {
  // bet/dare/iou `text` shades are not in Figma yet; picked to read on the subtle fill.
  bet: { solid: '#34C66C', subtle: '#EBF9F0', text: '#1E8A47' },
  dare: { solid: '#F769A9', subtle: '#FEF0F6', text: '#C7317A' },
  iou: { solid: '#6ED3EE', subtle: '#EDF9FD', text: '#1C8CAB' },
  favor: { solid: '#F7C83A', subtle: '#FEF9E7', text: '#B88A0E' }, // type/favor-text from Figma
};

// Gradient/Spectrum: the "Shake" wordmark and celebratory buttons.
export const spectrum = [typeHues.dare.solid, typeHues.favor.solid, typeHues.bet.solid, typeHues.iou.solid];

export const system = {
  success: '#34C759', // iOS switch green
  successOff: '#E9E9EA',
  danger: '#E5534B', // Decline on the full Incoming Shake sheet (4.2)
};
