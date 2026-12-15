import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from '../components/Icons';
import Button from '../components/ui/Button';
import { EASE, ms } from '../motion';
import { getPendingShares } from '../services/shares';
import { makeStyles, useTheme } from '../theme';
import { dueLabel, formatDotted, isToday, timeAgo } from '../utils/dates';

const SOON_DAYS = 14; // "Coming up": active shakes due within two weeks

// What each Activity kind says (Figma 1.2 Recent).
function describe(item) {
  const who = item.actor?.username ?? 'Someone';
  const title = `“${item.ticket?.title ?? 'a shake'}”`;
  const amount = item.ticket?.details?.amount;
  switch (item.kind) {
    case 'accepted': return `${who} accepted ${title}`;
    case 'declined': return `${who} declined ${title}`;
    case 'nudged': return `${who} nudged you about ${title}`;
    case 'completion_requested': return `${who} marked ${title} complete`;
    case 'completed': return `${who} confirmed ${title} is done`;
    case 'disputed': return `${who} disputed ${title}`;
    case 'paid': return amount ? `${who} paid you ${amount} for ${title}` : `${who} paid you for ${title}`;
    case 'canceled': return `${who} canceled ${title}`;
    default: return title;
  }
}

const openLink = (link) => Linking.openURL(/^https?:\/\//i.test(link) ? link : `https://${link}`).catch(() => {});

// Notifications (Figma 1.2). Slides in from the right over the dashboard.
//   upcoming      active shakes (useShakes), for "Coming up"
//   activity      useActivity(): { items, markAllRead }
//   onOpenShake   (ticketId) close this and show that shake's details
//   onAnswer      (share) show a pending shake again, to accept or decline ("Not now" earlier)
//   onClose       back to the dashboard
export default function NotificationsScreen({ upcoming, activity, onOpenShake, onAnswer, onClose }) {
  const styles = useStyles();
  const { typeColors, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(width)).current;
  const [invites, setInvites] = useState([]);

  useEffect(() => {
    Animated.timing(x, { toValue: 0, duration: ms(420), easing: EASE, useNativeDriver: true }).start();
    getPendingShares().then(setInvites).catch(() => {});
  }, [x]);

  const leaving = useRef(false); // a double tap leaves once
  const leave = (after) => {
    if (leaving.current) return;
    leaving.current = true;
    Animated.timing(x, { toValue: width, duration: ms(320), easing: EASE, useNativeDriver: true }).start(() => {
      onClose();
      after?.();
    });
  };

  const soonLimit = Date.now() + SOON_DAYS * 864e5;
  const comingUp = upcoming.filter((s) => !s.pending && s.date && s.date.getTime() < soonLimit);
  const today = activity.items.filter((a) => isToday(a.created_at));
  const earlier = activity.items.filter((a) => !isToday(a.created_at));
  const hueOf = (type) => typeColors[type] ?? { solid: colors.textSecondary, subtle: colors.surface, text: colors.textSecondary };

  const shakeRow = ({ key, type, title, sub, action, onPress }) => {
    const hue = hueOf(type);
    return (
      <Pressable key={key} onPress={onPress} style={({ pressed }) => [styles.shakeRow, { backgroundColor: hue.subtle }, pressed && styles.pressed]}>
        <View style={[styles.bar, { backgroundColor: hue.solid }]} />
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
          <Text style={[styles.rowSub, { color: hue.text }]} numberOfLines={1}>{sub}</Text>
        </View>
        {action}
      </Pressable>
    );
  };

  const activityRow = (item) => {
    const declined = item.kind === 'declined' || item.kind === 'disputed' || item.kind === 'canceled';
    const hue = hueOf(item.ticket?.type);
    const accent = declined ? colors.negative : hue.solid;
    return (
      <Pressable
        key={item.activity_id}
        // A canceled shake isn't on Home any more, so there's nothing to open.
        disabled={!item.ticket || item.kind === 'canceled'}
        onPress={() => leave(() => onOpenShake(item.ticket.ticket_id))}
        style={({ pressed }) => [styles.activity, pressed && styles.pressed]}
      >
        <View style={[styles.avatar, { backgroundColor: declined ? `${colors.negative}22` : hue.subtle }]}>
          <Text style={[styles.avatarText, { color: declined ? colors.negative : hue.text }]}>
            {(item.actor?.username ?? '?').slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={styles.rowText}>
          <Text style={styles.activityText}>{describe(item)}</Text>
          <Text style={styles.time}>{timeAgo(item.created_at)}</Text>
        </View>
        {!item.read_at && <View style={[styles.unread, { backgroundColor: accent }]} />}
      </Pressable>
    );
  };

  return (
    <Animated.View style={[styles.screen, { transform: [{ translateX: x }] }]}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 2, paddingHorizontal: 21, paddingBottom: insets.bottom + 40 }}>
        <Pressable onPress={() => leave()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back" style={styles.back}>
          <ArrowLeft />
        </Pressable>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Notifications</Text>
          {activity.unread > 0 && (
            <Pressable onPress={activity.markAllRead} hitSlop={8} accessibilityRole="button">
              <Text style={styles.markRead}>Mark all read</Text>
            </Pressable>
          )}
        </View>

        {invites.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.section}>Waiting for you</Text>
            {invites.map((share) =>
              shakeRow({
                key: share.ticket_id,
                type: share.ticket?.type,
                title: share.ticket?.title ?? 'A new Shake',
                sub: `${share.from?.username ?? 'Someone'} sent you a Shake`,
                onPress: () => leave(() => onAnswer(share)),
                action: <Button label="Answer" size="small" onPress={() => leave(() => onAnswer(share))} />,
              })
            )}
          </View>
        )}

        <View style={styles.block}>
        <View style={styles.sectionRow}>
          <Text style={styles.section}>Coming up</Text>
          {comingUp.length > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{comingUp.length}</Text>
            </View>
          )}
        </View>
        {comingUp.length === 0 && <Text style={styles.empty}>Nothing due in the next two weeks.</Text>}
        {comingUp.map((s) => {
          const pay = s.type === 'iou' && s.role === 'creator' && !s.paidAt && s.details.link;
          return shakeRow({
            key: s.id,
            type: s.type,
            title: s.title,
            sub: `${dueLabel(s.date)} · ${formatDotted(s.date)}`,
            onPress: () => leave(() => onOpenShake(s.id)),
            action: pay ? <Button label="Pay" size="small" onPress={() => openLink(s.details.link)} /> : null,
          });
        })}
        </View>

        <Text style={styles.section}>Recent</Text>
        {activity.items.length === 0 && <Text style={styles.empty}>Nothing yet. Accepts, nudges and payments show up here.</Text>}
        {today.length > 0 && <Text style={styles.group}>TODAY</Text>}
        {today.map(activityRow)}
        {earlier.length > 0 && <Text style={styles.group}>EARLIER</Text>}
        {earlier.map(activityRow)}
      </ScrollView>
    </Animated.View>
  );
}

// Sizes and text styles from Figma 1.2 (Header, Upcoming Row, Activity Row, Badge).
const useStyles = makeStyles((t, { font, radius, type }) => ({
  screen: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 30, backgroundColor: t.colors.background },
  back: { width: 44, height: 44, marginLeft: -8, justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 24 },
  title: { ...type.heading1, letterSpacing: -0.32, color: t.colors.textPrimary },
  markRead: { ...font.semibold, fontSize: 14, lineHeight: 18, color: t.colors.textSecondary },
  block: { gap: 12, paddingBottom: 28 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  section: { ...type.heading2, color: t.colors.textPrimary },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: t.typeColors.dare.solid },
  badgeText: { ...font.semibold, fontSize: 12, lineHeight: 16, color: t.colors.textPrimary },
  group: { ...font.semibold, fontSize: 12, lineHeight: 14, letterSpacing: 0.72, color: t.colors.textSecondary, marginTop: 12 },
  empty: { ...type.body, color: t.colors.textSecondary },
  shakeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.lg, padding: 16 },
  bar: { width: 12, height: 44, borderRadius: 6 },
  rowText: { flex: 1 },
  rowTitle: { ...type.title, color: t.colors.textPrimary },
  rowSub: { ...font.semibold, fontSize: 14, lineHeight: 18 },
  activity: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: t.colors.border },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { ...font.bold, fontSize: 20, lineHeight: 26 },
  activityText: { ...font.medium, fontSize: 16, lineHeight: 22, color: t.colors.textPrimary },
  time: { ...font.regular, fontSize: 14, lineHeight: 18, color: t.colors.textSecondary },
  unread: { width: 10, height: 10, borderRadius: 5 },
  pressed: { opacity: 0.7 },
}));
