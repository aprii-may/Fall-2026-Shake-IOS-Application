import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EASE, ms } from '../motion';
import { canOfferWallet } from '../services/wallet';
import { FIELDS, typeLabel } from '../shakeTypes';
import { makeStyles, useTypeColors } from '../theme';
import AddToWalletButton from './AddToWalletButton';
import { LinkIcon } from './Icons';
import Reveal from './Reveal';
import Button from './ui/Button';

// The type's fields with values, as [label, value] rows (Figma 5.1–5.6).
function fieldRows(shake) {
  const v = shake.details;
  if (shake.type === 'iou') return [v.monetary ? ['Amount Owed', v.amount] : ['Item', v.item]].filter(([, x]) => x);
  return (FIELDS[shake.type] ?? []).map(([k, label]) => [label, v[k]]).filter(([, x]) => x);
}

const openLink = (link) => Linking.openURL(/^https?:\/\//i.test(link) ? link : `https://${link}`).catch(() => {});

// Details for one shake (Figma 5.1–5.6): a type-tinted sheet that grows out of its
// dashboard card and shrinks back into it.
//   from       the card's place on screen { x, y, w, h }
//   onDismiss  (action) after the closing animation: null (back), 'toggle'
//              (mark done / move to Upcoming) or 'paid' (mark an IOU paid)
//              'complete' (with the bet's winner id), 'confirm', 'dispute', 'cancel'
//   onNudge    the "Give {name} a Nudge" link
export default function ShakeDetail({ shake, done, from, onDismiss, onNudge }) {
  const styles = useStyles();
  const hue = useTypeColors(shake.type);
  const insets = useSafeAreaInsets();
  const clip = useRef(new Animated.Value(0)).current; // the window grows from the card
  const shown = useRef(new Animated.Value(0)).current; // the content inside it
  const actions = useRef(new Animated.Value(0)).current;
  const gone = useRef(new Animated.Value(1)).current; // hides the empty window once it is back on the card
  const closing = useRef(false);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(clip, { toValue: 1, duration: ms(560), easing: EASE, useNativeDriver: false }),
      Animated.timing(shown, { toValue: 1, duration: ms(560), easing: EASE, useNativeDriver: true }),
      Animated.timing(actions, { toValue: 1, duration: ms(500), delay: ms(160), easing: EASE, useNativeDriver: true }),
    ]).start();
  }, [clip, shown, actions]);

  const close = (action = null, arg) => {
    if (closing.current) return;
    closing.current = true;
    Animated.parallel([
      Animated.timing(actions, { toValue: 0, duration: ms(150), useNativeDriver: true }),
      Animated.timing(shown, { toValue: 0, duration: ms(420), easing: EASE, useNativeDriver: true }),
      Animated.timing(clip, { toValue: 0, duration: ms(480), easing: EASE, useNativeDriver: false }),
      Animated.sequence([
        Animated.delay(ms(440)),
        Animated.timing(gone, { toValue: 0, duration: ms(40), useNativeDriver: true }),
      ]),
    ]).start(() => onDismiss(action, arg));
  };
  const [pickingWinner, setPickingWinner] = useState(false); // a bet asks "Who won?" first

  const me = shake.role === 'creator' ? shake.creatorId : shake.recipientId;
  const them = shake.role === 'creator' ? shake.recipientId : shake.creatorId;
  const nameOf = (id) => (id === me ? 'You' : shake.friend);
  const owesIou = shake.type === 'iou' && shake.role === 'creator' && shake.friend;
  const asked = !done && shake.completionBy === me; // I marked it complete (5.2)
  const askedMe = !done && shake.completionBy && shake.completionBy === them; // they did: confirm or dispute

  // The buttons at the bottom, by state (Figma 3.2, 5.1–5.3).
  let primary;
  let secondary = null;
  if (done) primary = { label: 'Move to Upcoming', action: 'toggle' };
  else if (shake.pending) primary = { label: 'Cancel shake', action: 'cancel' };
  else if (askedMe) {
    primary = { label: 'Confirm', action: 'confirm' };
    secondary = { label: 'Dispute', action: 'dispute' };
  } else if (asked) primary = { label: `Waiting for ${shake.friend}…`, disabled: true };
  else if (owesIou && !shake.paidAt) primary = { label: 'Mark as paid', action: 'paid' };
  else if (shake.type === 'bet') primary = { label: 'Mark as complete', pick: true };
  else primary = { label: 'Mark as complete', action: 'complete' };

  const status = done
    ? 'Completed'
    : shake.pending
      ? `Waiting for ${shake.friend}`
      : asked || askedMe
        ? 'Awaiting confirmation'
        : shake.paidAt
          ? 'Paid'
          : 'Upcoming';
  const note = askedMe
    ? `${shake.friend} marked this complete${shake.winnerId ? ` and says ${shake.winnerId === me ? 'you' : 'they'} won` : ''}.`
    : null;
  const date = shake.date
    ? shake.date.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: '2-digit' })
    : 'No deadline';
  const rows = fieldRows(shake);
  const link = shake.details.link;
  // The pass, for later too (both people can add it).
  const wallet = !done && !shake.pending && canOfferWallet(shake);

  const range = { inputRange: [0, 1] };
  const rise = Math.max(0, from.y - 70);

  return (
    <Animated.View style={[styles.layer, { opacity: gone }]}>
      <Reveal progress={clip} from={from} radius={16} style={{ backgroundColor: hue.subtle }}>
        <Animated.View
          style={{
            flex: 1,
            opacity: shown,
            transform: [
              { translateY: shown.interpolate({ ...range, outputRange: [rise, 0] }) },
              { scale: shown.interpolate({ ...range, outputRange: [0.92, 1] }) },
            ],
          }}
        >
          <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 23, paddingBottom: insets.bottom + 150 }}>
            <Pressable onPress={() => close()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" style={styles.grabWrap}>
              <View style={styles.grab} />
            </Pressable>
            <Text style={styles.title}>{shake.title}</Text>
            <View style={styles.chips}>
              <Text style={styles.chip}>{typeLabel(shake.type)}</Text>
              <Text style={styles.chip}>{date}</Text>
            </View>
            <Text style={[styles.status, done ? styles.statusDone : styles.statusUpcoming]}>{status}</Text>
            {note ? <Text style={styles.note}>{note}</Text> : null}
            <View style={styles.card}>
              <Row label="Who" value={shake.names} styles={styles} first />
              {rows.map(([label, value]) => (
                <Row key={label} label={label} value={value} styles={styles} />
              ))}
              {shake.winnerId ? <Row label="Winner" value={nameOf(shake.winnerId)} styles={styles} /> : null}
              {shake.description ? <Row label="Description" value={shake.description} styles={styles} /> : null}
              {link ? (
                <Pressable onPress={() => openLink(link)} accessibilityRole="link" style={styles.linkRow}>
                  <LinkIcon />
                  <Text style={styles.linkText} numberOfLines={1}>Venmo/Zelle Link</Text>
                </Pressable>
              ) : null}
            </View>
            {wallet ? <AddToWalletButton ticketId={shake.id} style={styles.wallet} /> : null}
          </ScrollView>
        </Animated.View>

        <Animated.View
          style={[
            styles.actions,
            {
              bottom: Math.max(insets.bottom, 20) - 8,
              opacity: actions,
              transform: [{ translateY: actions.interpolate({ ...range, outputRange: [30, 0] }) }],
            },
          ]}
        >
          {pickingWinner ? (
            <>
              <Text style={styles.ask}>Who won?</Text>
              <View style={styles.pickRow}>
                <Button label="I won" size="small" onPress={() => close('complete', me)} />
                <Button label={`${shake.friend} won`} size="small" onPress={() => close('complete', them)} />
              </View>
              <Pressable onPress={() => setPickingWinner(false)} style={styles.link}>
                <Text style={styles.nudge}>Not yet</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Button
                label={primary.label}
                disabled={primary.disabled}
                onPress={() => (primary.pick ? setPickingWinner(true) : close(primary.action))}
              />
              {secondary ? (
                <Pressable onPress={() => close(secondary.action)} style={styles.link}>
                  <Text style={styles.nudge}>{secondary.label}</Text>
                </Pressable>
              ) : null}
            </>
          )}
          {!done && !shake.pending && !askedMe && !pickingWinner && shake.friend ? (
            <Pressable onPress={onNudge} style={styles.link}>
              <Text style={styles.nudge}>Give {shake.friend} a Nudge</Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </Reveal>
    </Animated.View>
  );
}

const Row = ({ label, value, styles, first }) => (
  <View style={[styles.row, first && styles.firstRow]}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={styles.rowValue}>{value}</Text>
  </View>
);

const useStyles = makeStyles((t, { font }) => ({
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 20 },
  grabWrap: { alignSelf: 'center', paddingVertical: 10, marginBottom: 18 },
  grab: { width: 100, height: 4, borderRadius: 2, backgroundColor: t.colors.textPrimary },
  // Text and chip sizes from Figma 5.x (Details Section, DropDown, Status).
  title: { fontSize: 24, lineHeight: 32, ...font.bold, color: t.colors.textPrimary },
  chips: { flexDirection: 'row', gap: 8, marginTop: 8 },
  chip: {
    overflow: 'hidden',
    borderRadius: 8,
    backgroundColor: t.colors.background,
    paddingTop: 9,
    paddingBottom: 8,
    paddingHorizontal: 8,
    fontSize: 20,
    lineHeight: 24,
    ...font.medium,
    color: t.colors.textPrimary,
  },
  status: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    marginTop: 10,
    borderRadius: 8,
    paddingTop: 6,
    paddingBottom: 5,
    paddingHorizontal: 14,
    fontSize: 14,
    lineHeight: 17,
    ...font.regular,
    color: t.colors.textInverse,
  },
  statusUpcoming: { backgroundColor: t.typeColors.favor.solid },
  statusDone: { backgroundColor: t.typeColors.bet.solid },
  card: { marginTop: 14, backgroundColor: t.colors.background, borderRadius: 24, paddingHorizontal: 18, paddingBottom: 6 }, // Figma: 355pt card, 319pt rows
  // Lines go between rows (Figma 5.x), so none under the last one.
  row: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: t.colors.border },
  firstRow: { borderTopWidth: 0 },
  rowLabel: { fontSize: 20, lineHeight: 28, ...font.medium, color: t.colors.textPrimary },
  rowValue: { fontSize: 16, lineHeight: 24, ...font.regular, marginTop: 2, color: t.colors.textPrimary },
  note: { marginTop: 10, fontSize: 15, lineHeight: 20, ...font.medium, color: t.colors.textPrimary },
  ask: { fontSize: 20, lineHeight: 26, ...font.semibold, color: t.colors.textPrimary, marginBottom: 10 },
  pickRow: { flexDirection: 'row', gap: 10 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, borderTopWidth: 1, borderTopColor: t.colors.border },
  linkText: { fontSize: 16, lineHeight: 24, ...font.regular, color: t.colors.textPrimary },
  wallet: { marginTop: 20 },
  actions: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 2 },
  link: { paddingVertical: 10, paddingHorizontal: 16 },
  nudge: { fontSize: 15, ...font.medium, color: t.colors.textPrimary, textDecorationLine: 'underline' },
}));
