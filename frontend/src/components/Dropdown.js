import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { EASE, ms } from '../motion';
import { colors, font } from '../theme';
import { ChevronUp } from './Icons';

// Figma "Dropdown for shake edit pages": a bordered button, and a menu that unfolds
// below it with the selected option first and highlighted.
//   label       text on the button
//   options     [{ value, label }]; empty for a button that opens something else
//               (the Deadline calendar): it only reports onOpenChange
//   selected    value shown first and highlighted in the menu
//   open        controlled by the parent, so it can close menus on scroll or open
//               one when a field is missing; onOpenChange(nextOpen) asks to change it
//   pointsDown  the arrow points down while closed (the form's dropdowns in Figma 2.3;
//               Home's Type filter points up)
export default function Dropdown({ label, options, selected, onSelect, open, onOpenChange, width = 109, menuWidth = width, pointsDown }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [menuShown, setMenuShown] = useState(open);

  useEffect(() => {
    if (open) setMenuShown(true);
    Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: ms(open ? 400 : 200),
      easing: EASE,
      useNativeDriver: true,
    }).start(({ finished }) => finished && !open && setMenuShown(false));
  }, [open, progress]);

  // The label slides up into place when it changes.
  const labelIn = useRef(new Animated.Value(1)).current;
  const firstLabel = useRef(true);
  useEffect(() => {
    if (firstLabel.current) {
      firstLabel.current = false;
      return;
    }
    labelIn.setValue(0);
    Animated.timing(labelIn, { toValue: 1, duration: ms(300), easing: EASE, useNativeDriver: true }).start();
  }, [label, labelIn]);

  const [pressed, setPressed] = useState(false);
  const range = { inputRange: [0, 1] };
  const ordered = [...options.filter((o) => o.value === selected), ...options.filter((o) => o.value !== selected)];

  return (
    <View style={[styles.wrap, { width }]}>
      <Pressable
        onPress={() => onOpenChange(!open)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={[styles.button, { width }, pressed && styles.pressed]}
      >
        <Animated.Text
          numberOfLines={1}
          style={[
            styles.label,
            {
              opacity: labelIn,
              transform: [{ translateY: labelIn.interpolate({ ...range, outputRange: [6, 0] }) }],
            },
          ]}
        >
          {label}
        </Animated.Text>
        <Animated.View
          style={[styles.arrow, { transform: [{ rotate: progress.interpolate({ ...range, outputRange: pointsDown ? ['180deg', '0deg'] : ['0deg', '180deg'] }) }] }]}
        >
          <ChevronUp />
        </Animated.View>
      </Pressable>

      {menuShown && options.length > 0 && (
        <Animated.View
          style={[
            styles.menu,
            {
              width: menuWidth,
              opacity: progress,
              transform: [
                { translateY: progress.interpolate({ ...range, outputRange: [-8, 0] }) },
                { scaleY: progress.interpolate({ ...range, outputRange: [0.5, 1] }) },
              ],
            },
          ]}
        >
          {ordered.map((o, i) => {
            // Items fade in one after another, 30ms apart.
            const start = Math.min(i * 0.08, 0.5);
            const itemIn = progress.interpolate({ inputRange: [start, start + 0.5], outputRange: [0, 1], extrapolate: 'clamp' });
            return (
              <Pressable
                key={o.value}
                onPress={() => onSelect(o.value)}
                style={({ pressed: down }) => [styles.item, i > 0 && styles.itemBorder, o.value === selected && styles.itemSelected, down && styles.itemPressed]}
              >
                <Animated.View
                  style={[
                    styles.itemRow,
                    { opacity: itemIn, transform: [{ translateY: itemIn.interpolate({ ...range, outputRange: [-6, 0] }) }] },
                  ]}
                >
                  <Text style={styles.label} numberOfLines={1}>{o.label}</Text>
                </Animated.View>
              </Pressable>
            );
          })}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { zIndex: 6 },
  button: {
    height: 41,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.background,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 7,
    paddingRight: 13,
  },
  pressed: { transform: [{ scale: 0.96 }] },
  // Out of the row, so the label can use the full width ("Deadline" in Inter
  // is just too wide to share it).
  arrow: { position: 'absolute', right: 13 },
  label: { flexShrink: 1, fontSize: 20, ...font.medium, color: colors.textPrimary },
  menu: {
    position: 'absolute',
    top: 47,
    left: 0,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    overflow: 'hidden',
    transformOrigin: 'top',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 17,
    shadowOffset: { width: 0, height: 14 },
  },
  item: { height: 33, paddingLeft: 7, paddingRight: 10, justifyContent: 'center' },
  itemBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  itemSelected: { backgroundColor: colors.surface },
  itemPressed: { backgroundColor: colors.surfaceAlt },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
