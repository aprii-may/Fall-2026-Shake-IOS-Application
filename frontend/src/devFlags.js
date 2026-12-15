// Switches for design and QA work. Flip one, save, and the dev build reloads.
// They only take effect in development (__DEV__), so a flag left on can't ship.

const FLAGS = {
  // Open the onboarding screens on every launch, even after finishing them.
  SHOW_ONBOARDING_EVERY_LAUNCH: false,
  // Show every first-run tip (coachmark) again on launch.
  RESET_TIPS_ON_LAUNCH: false,
  // Open the nearby-sharing test bench instead of the app.
  SHOW_NEARBY_DEBUG: false,
  // 'light' | 'dark' | 'system'. New components follow it; older screens stay light for now.
  THEME_MODE: 'light',
};

const OFF = { SHOW_ONBOARDING_EVERY_LAUNCH: false, RESET_TIPS_ON_LAUNCH: false, SHOW_NEARBY_DEBUG: false, THEME_MODE: 'light' };

export const DEV = typeof __DEV__ !== 'undefined' && __DEV__ ? FLAGS : OFF;
