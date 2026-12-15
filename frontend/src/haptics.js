import * as Haptics from 'expo-haptics';

// Haptics from the Figma comments and dev notes: success when phones connect, on
// Accept and on "It's a Shake!"; warning when a shake is declined. Never throws.
export const success = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
export const warning = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
