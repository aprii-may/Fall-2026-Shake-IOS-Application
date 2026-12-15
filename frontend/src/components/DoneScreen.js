import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EASE, ms } from '../motion';
import { colors, font } from '../theme';
import { CheckCircle } from './illustrations';
import Rise from './Rise';
import Button from './ui/Button';

// The check-pill screen shared by "Handshake complete!" and "You got paid!".
//   rows     [label, value] pairs for the summary box
//   play     change it to replay the entrance
//   paid     lighter check pill (You got paid!)
//   actions  buttons under the summary
export default function DoneScreen({ heading, subtitle, rows, play, paid, actions }) {
  const insets = useSafeAreaInsets();
  const pop = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!play) return;
    pop.setValue(0);
    Animated.timing(pop, { toValue: 1, duration: ms(560), delay: ms(paid ? 260 : 80), easing: EASE, useNativeDriver: true }).start();
  }, [play, pop, paid]);

  const base = paid ? 360 : 220;
  return (
    <View
      style={[
        styles.screen,
        { paddingTop: Math.max(insets.top, 20) + 86, paddingBottom: Math.max(insets.bottom, 20) + 14 },
      ]}
    >
      <View style={styles.content}>
        <Animated.View
          style={[
            {
              opacity: pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
              transform: [{ scale: pop.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.4, 1.08, 1] }) }],
            },
          ]}
        >
          <CheckCircle size={96} tint={paid ? 'bet' : undefined} accessibilityLabel={paid ? 'Paid' : 'Done'} />
        </Animated.View>
        <Rise play={play} delay={base}>
          <Text style={styles.heading}>{heading}</Text>
        </Rise>
        <Rise play={play} delay={base + 45}>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </Rise>
        <Rise play={play} delay={base + 90} style={styles.summary}>
          {rows.map(([label, value]) => (
            <View key={label} style={styles.row}>
              <Text style={styles.rowLabel}>{label}</Text>
              <Text style={styles.rowValue} numberOfLines={1}>{value}</Text>
            </View>
          ))}
        </Rise>
      </View>
      <View style={styles.actions}>
        {actions.map((a, i) => (
          <Rise key={i} play={play} delay={base + (paid ? 135 + i * 45 : 200)}>
            <Button label={a.label} onPress={a.onPress} disabled={a.disabled} variant={a.secondary ? 'secondary' : 'primary'} style={styles.button} />
          </Rise>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.doneSurface, paddingHorizontal: 24, justifyContent: 'space-between' },
  content: { alignItems: 'center', gap: 20 },
  heading: { fontSize: 32, ...font.bold, lineHeight: 39, color: colors.textPrimary, textAlign: 'center' },
  subtitle: { fontSize: 16, lineHeight: 19, ...font.regular, color: colors.doneText, maxWidth: 300, textAlign: 'center' },
  summary: {
    alignSelf: 'stretch',
    backgroundColor: colors.background,
    borderWidth: 2.5,
    borderColor: colors.textPrimary,
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  rowLabel: { fontSize: 14, lineHeight: 20, ...font.regular, color: colors.doneText },
  rowValue: { flexShrink: 1, fontSize: 14, lineHeight: 20, ...font.semibold, color: colors.textPrimary, textAlign: 'right' },
  actions: { gap: 12 },
  button: { alignSelf: 'stretch' },
});
