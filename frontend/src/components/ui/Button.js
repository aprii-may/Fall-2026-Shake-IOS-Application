import { Pressable, Text } from 'react-native';
import { makeStyles } from '../../theme';

// Figma "Button": a pill.
//   variant  'primary' (main action on a screen) | 'secondary' (Cancel, Decline) | 'ghost'
//   size     'large' (52px pill, screen-level CTAs) | 'small' (40px, in-card actions)
//            | 'block' (full-width 75px, radius 16: It's a Shake! in Figma 4.3)
export default function Button({ label, onPress, variant = 'primary', size = 'large', disabled, style, accessibilityLabel }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.base,
        styles[size],
        styles[variant],
        pressed && styles[`${variant}Pressed`],
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Text style={[styles.label, size === 'small' && styles.labelSmall, size === 'block' && styles.labelBlock, styles[`${variant}Label`]]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t, { radius, size, space, type }) => ({
  base: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: space[2],
    paddingHorizontal: space[8],
    borderRadius: radius.full,
  },
  large: { height: size.buttonLarge, minWidth: 116 },
  small: { height: size.buttonSmall, paddingHorizontal: space[5] },
  block: { height: 75, alignSelf: 'stretch', borderRadius: radius.lg },
  primary: { backgroundColor: t.colors.actionPrimary },
  primaryPressed: { backgroundColor: t.colors.actionPrimaryPressed },
  secondary: { backgroundColor: t.colors.actionSecondary },
  secondaryPressed: { backgroundColor: t.colors.border },
  ghost: { backgroundColor: 'transparent' },
  ghostPressed: { backgroundColor: t.colors.backgroundSecondary },
  pressed: { transform: [{ scale: 0.96 }] },
  disabled: { opacity: 0.4 },
  label: { ...type.heading2 },
  labelSmall: { ...type.title },
  labelBlock: { ...type.label, lineHeight: 28 },
  primaryLabel: { color: t.colors.actionOnPrimary },
  secondaryLabel: { color: t.colors.actionOnSecondary },
  ghostLabel: { color: t.colors.textPrimary },
}));
