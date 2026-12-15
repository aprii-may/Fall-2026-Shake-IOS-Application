import { Text, View } from 'react-native';
import { makeStyles, useTypeColors } from '../theme';
import TypeIcon from './TypeIcon';

// The shake card on Ready to Shake / Sent / Incoming Shake / It's a Shake! (Figma
// 3.1–4.3): type-tinted, title, date, then who and the terms, type symbol top right.
export default function SummaryCard({ type, title, date, names, detail, style }) {
  const styles = useStyles();
  const hue = useTypeColors(type);
  return (
    <View style={[styles.card, { backgroundColor: hue.subtle }, style]}>
      <Text style={styles.title} numberOfLines={2}>{title}</Text>
      {date ? <Text style={styles.date} numberOfLines={1}>{date}</Text> : null}
      {names ? <Text style={styles.names} numberOfLines={1}>{names}</Text> : null}
      {detail ? <Text style={styles.detail} numberOfLines={1}>{detail}</Text> : null}
      <View style={styles.icon}>
        <TypeIcon type={type} />
      </View>
    </View>
  );
}

// The featured "Shake Card" from Figma (as on Home): padding 20/16/32/16, 4pt gap,
// Heading 1 title, Heading 2 date, names in Medium 20, the detail in Body.
const useStyles = makeStyles((t, { font, radius, type }) => ({
  card: { borderRadius: radius.lg, paddingTop: 20, paddingHorizontal: 16, paddingBottom: 32, gap: 4 },
  title: { ...type.heading1, letterSpacing: -0.32, paddingRight: 32, color: t.colors.textPrimary },
  date: { ...type.heading2, color: t.colors.textPrimary },
  names: { ...font.medium, fontSize: 20, lineHeight: 26, letterSpacing: -0.05, color: t.colors.textSecondary },
  detail: { ...type.body, color: t.colors.textSecondary },
  icon: { position: 'absolute', right: 16, top: 20 },
}));
