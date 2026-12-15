import { Animated, View } from 'react-native';
import { makeStyles, useTheme } from '../../theme';

// The onboarding carousel dots (12px, 4px apart).
//   count     how many pages
//   position  Animated value: the page index, fractional while swiping
export default function PageDots({ count, position }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.row} accessibilityRole="progressbar" accessibilityLabel={`${count} pages`}>
      {Array.from({ length: count }, (_, i) => {
        const near = { inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: 'clamp' };
        return (
          <View key={i} style={styles.dot}>
            <Animated.View style={[styles.fill, { backgroundColor: colors.pageDotActive, opacity: position.interpolate(near) }]} />
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t, { radius }) => ({
  row: { flexDirection: 'row', gap: 4, alignSelf: 'center' },
  dot: { width: 12, height: 12, borderRadius: radius.full, backgroundColor: t.colors.pageDot, overflow: 'hidden' },
  fill: { flex: 1 },
}));
