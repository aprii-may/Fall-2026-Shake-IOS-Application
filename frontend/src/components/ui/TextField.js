import { forwardRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { makeStyles, useTheme } from '../../theme';

// A labeled, rounded text field (Figma: "Set Up Your Profile" fields).
// Any other TextInput prop passes through.
const TextField = forwardRef(function TextField({ label, error, style, ...props }, ref) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.wrap, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={colors.placeholder}
        selectionColor={colors.textPrimary}
        accessibilityLabel={label}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[styles.input, focused && styles.focused, error && styles.errored]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
});

export default TextField;

const useStyles = makeStyles((t, { radius, size, space, type }) => ({
  wrap: { gap: space[1] },
  label: { ...type.title, color: t.colors.textPrimary },
  input: {
    height: size.input,
    borderRadius: radius.input,
    backgroundColor: t.colors.backgroundSecondary,
    paddingHorizontal: space[4],
    borderWidth: 1.5,
    borderColor: 'transparent',
    color: t.colors.textPrimary,
    ...type.body,
    lineHeight: undefined, // a fixed line height clips the text in single-line inputs
  },
  focused: { borderColor: t.colors.inputRing },
  errored: { borderColor: t.typeColors.dare.solid },
  error: { ...type.body, fontSize: 14, color: t.typeColors.dare.text },
}));
