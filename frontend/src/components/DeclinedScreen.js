import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { EASE, ms } from '../motion';
import { makeStyles } from '../theme';
import { Spinner } from './illustrations';
import PageDots from './ui/PageDots';

const SHOWN_MS = 1500;
const SWAP_MS = 800; // ShakeCreation slides back to 2.1 behind this screen, out of sight

// "{Name} declined" (Figma 3.3): not interactive. A loader and progress dots for
// about 1.5s. onDone() goes back to 2.1 with a fresh draft underneath, then this
// fades out and calls onHidden().
export default function DeclinedScreen({ name, onDone, onHidden }) {
  const styles = useStyles();
  const shown = useRef(new Animated.Value(0)).current;
  const dots = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(shown, { toValue: 1, duration: ms(300), easing: EASE, useNativeDriver: true }).start();
    Animated.timing(dots, { toValue: 2, duration: ms(SHOWN_MS), useNativeDriver: false }).start();
    // Waits, not animations: not shortened by Reduce Motion.
    const swap = setTimeout(onDone, SWAP_MS);
    const hide = setTimeout(() => {
      Animated.timing(shown, { toValue: 0, duration: ms(300), easing: EASE, useNativeDriver: true }).start(onHidden);
    }, SHOWN_MS);
    return () => {
      clearTimeout(swap);
      clearTimeout(hide);
    };
  }, []); // once, when it appears

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, { opacity: shown }]} accessibilityLiveRegion="polite">
      <Spinner size={64} />
      <Text style={styles.title}>{name} declined</Text>
      <Text style={styles.sub}>Taking you back to Create a shake…{'\n'}Talk it over in person and try again.</Text>
      <PageDots count={3} position={dots} />
    </Animated.View>
  );
}

// Figma 3.3: Heading 1 title, 12pt regular subtitle 12pt below it.
const useStyles = makeStyles((t, { font, type }) => ({
  screen: { zIndex: 10, backgroundColor: t.colors.background, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  title: { ...type.heading1, letterSpacing: -0.32, color: t.colors.textPrimary, textAlign: 'center' },
  sub: { ...font.regular, fontSize: 12, lineHeight: 15, marginTop: -4, color: t.colors.textSecondary, textAlign: 'center' },
}));
