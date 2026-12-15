import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EASE, ms } from '../motion';
import { colors, font } from '../theme';

const SHOW_MS = 3400;

const ToastContext = createContext(() => {});

// toast(message, { action, onAction, top })
//   action    button text, e.g. 'Undo'
//   onAction  runs when the button is tapped
//   top       show at the top of the screen (while a full-screen sheet is open)
export const useToast = () => useContext(ToastContext);

// One toast at a time; a new one replaces the old one. Render this inside the
// app's root View so the toast draws above every screen.
export function ToastProvider({ children }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState(null); // { id, message, action, onAction, top }
  const shown = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    Animated.timing(shown, { toValue: 0, duration: ms(300), easing: EASE, useNativeDriver: true }).start(
      ({ finished }) => finished && setToast(null) // a faded toast must not catch taps
    );
  }, [shown]);

  const show = useCallback((message, options = {}) => {
    setToast({ id: Date.now(), message, ...options });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    shown.setValue(0);
    Animated.timing(shown, { toValue: 1, duration: ms(450), easing: EASE, useNativeDriver: true }).start();
    clearTimeout(timer.current);
    timer.current = setTimeout(hide, SHOW_MS);
    return () => clearTimeout(timer.current);
  }, [toast, shown, hide]);

  const from = toast?.top ? -16 : 16;
  const style = {
    opacity: shown,
    transform: [
      { translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) },
      { scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
    ],
  };
  const position = toast?.top ? { top: insets.top + 6 } : { bottom: Math.max(insets.bottom, 20) + 50 };

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <Animated.View key={toast.id} style={[styles.toast, position, style]} pointerEvents="box-none">
          <Text style={styles.message}>{toast.message}</Text>
          {toast.action ? (
            <Pressable
              hitSlop={10}
              onPress={() => {
                toast.onAction?.();
                hide();
              }}
            >
              <Text style={styles.action}>{toast.action}</Text>
            </Pressable>
          ) : null}
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 100,
    backgroundColor: colors.toast,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  message: { flex: 1, color: colors.textInverse, fontSize: 15, ...font.medium, lineHeight: 20 },
  action: { color: colors.textInverse, fontSize: 15, ...font.bold, textDecorationLine: 'underline' },
});
