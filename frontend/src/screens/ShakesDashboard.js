import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  LayoutAnimation,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Dropdown from '../components/Dropdown';
import { Bell, Plus } from '../components/Icons';
import ShakeCard from '../components/ShakeCard';
import ShakeDetail from '../components/ShakeDetail';
import Coachmark from '../components/ui/Coachmark';
import { Spinner } from '../components/illustrations';
import { useToast } from '../components/Toast';
import { EASE, ms } from '../motion';
import { cancelShake } from '../services/shares';
import { confirmCompletion, disputeCompletion, markPaid, nudge, requestCompletion } from '../services/tickets';
import { TYPE_IDS, TYPES } from '../shakeTypes';
import { colors, font, typeColors } from '../theme';

const HEADER_H = 100; // below the status bar
const LIST_TOP = 113; // where the first card starts, below the status bar
const GAP = 12;
const CARD_X = 31;
const PILL_W = 186; // "Shake on It": hugs its label
const CTA_H = 52; // Figma Button, Large

const FILTERS = [{ value: 'all', label: 'All' }, ...TYPE_IDS.map((t) => ({ value: t, label: TYPES[t].label }))];

// Cards slide to their new places when the list changes; removed ones fade out.
const moveCards = () =>
  LayoutAnimation.configureNext({
    duration: ms(420),
    update: { type: 'easeInEaseOut' },
    delete: { type: 'easeIn', property: 'opacity', duration: ms(170) },
  });

const emptyUpcoming = (filter) => {
  if (filter === 'all') return 'No Shakes Added Yet';
  return filter === 'iou' ? 'No upcoming IOUs' : `No upcoming ${TYPES[filter].label.toLowerCase()}s`;
};

// Moves its child down by `by` pixels (the featured card above it grew).
function Pushed({ by, style, children }) {
  const y = useRef(new Animated.Value(by)).current;
  useEffect(() => {
    Animated.timing(y, { toValue: by, duration: ms(550), easing: EASE, useNativeDriver: true }).start();
  }, [by, y]);
  return <Animated.View style={[style, { transform: [{ translateY: y }] }]}>{children}</Animated.View>;
}

// shakes      from useShakes (App.js)
// onShakePress  (rect) opens the create flow, growing out of the button at rect
// focus       { id, nonce, scroll } highlights a new card (and scrolls to it)
// ctaBump     change it to make the button bounce (the create flow closed into it)
// onBellPress opens Notifications (Figma 1.2); unread > 0 shows a dot on the bell
export default function ShakesDashboard({ shakes, onShakePress, focus, ctaBump, onBellPress, unread }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const toast = useToast();

  const { upcoming, past, loading, error, setDone, refresh } = shakes;

  const [filter, setFilter] = useState('all');
  const [menuOpen, setMenuOpen] = useState(false);
  const [featuredId, setFeaturedId] = useState(null);
  const [grows, setGrows] = useState({}); // id -> how much taller it is when featured
  const [flash, setFlash] = useState({}); // id -> nonce
  const [detail, setDetail] = useState(null); // { id, rect }: the card's place on screen
  const [scrolled, setScrolled] = useState(false);
  const [mini, setMini] = useState(false);

  const scrollRef = useRef(null);
  const scrollY = useRef(0);
  const layouts = useRef({}); // id -> { y, h } inside the list
  const busy = useRef(new Set());
  const shownOnce = useRef(false);
  const focusDone = useRef(null);

  const visible = (s) => filter === 'all' || s.type === filter;
  const up = upcoming.filter(visible);
  const pastShown = past.filter(visible);
  const cards = [...up, ...pastShown];

  // The featured card is the first one still at least half visible below the header.
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const updateFeatured = useCallback(() => {
    const line = scrollY.current + HEADER_H + insets.top;
    let next = null;
    for (const c of cardsRef.current) {
      const l = layouts.current[c.id];
      if (!l) continue;
      next = c.id;
      if (l.y + l.h / 2 > line) break;
    }
    setFeaturedId(next);
  }, [insets.top]);

  useEffect(updateFeatured, [filter, upcoming, past, updateFeatured]);

  useEffect(() => {
    if (!loading) shownOnce.current = true;
  }, [loading]);

  const onGrow = useCallback((id, px) => setGrows((g) => (g[id] === px ? g : { ...g, [id]: px })), []);

  // Highlight a card, show all types if it's filtered out, and bring it into view.
  // focus.open also opens its details (View Shake, a Notifications row).
  useEffect(() => {
    if (!focus || focusDone.current === focus.nonce) return;
    const shake = upcoming.find((s) => s.id === focus.id) ?? past.find((s) => s.id === focus.id);
    if (!shake) return; // wait for the list to reload
    focusDone.current = focus.nonce;
    if (filter !== 'all' && filter !== shake.type) setFilter('all');
    if (!focus.open) setFlash((f) => ({ ...f, [shake.id]: focus.nonce }));
    setTimeout(() => {
      const l = layouts.current[shake.id];
      const y = (focus.scroll || focus.open) && l ? Math.max(0, l.y - HEADER_H - insets.top - 12) : 0;
      scrollRef.current?.scrollTo({ y, animated: !focus.open });
      if (focus.open) {
        scrollY.current = y;
        openDetail(shake, cardsRef.current.findIndex((c) => c.id === shake.id));
      }
    }, 150);
  }, [focus, upcoming, past, filter, insets.top]);

  const chooseFilter = (value) => {
    moveCards();
    setFilter(value);
    setTimeout(() => setMenuOpen(false), ms(120));
  };

  const save = (id, done) => setDone(id, done).catch(() => toast("Couldn't save that. Try again."));

  // Mark as complete (from the detail screen): the card moves to Past Shakes (with
  // Undo). Move to Upcoming: back again.
  const toggleDone = (shake, isDone) => {
    if (busy.current.has(shake.id)) return;
    busy.current.add(shake.id);
    moveCards();
    save(shake.id, !isDone).finally(() => busy.current.delete(shake.id));
    if (isDone) toast('Moved back to Upcoming');
    else
      toast(`“${shake.title}” moved to Past Shakes`, {
        action: 'Undo',
        onAction: () => {
          moveCards();
          save(shake.id, false);
        },
      });
  };

  // The detail view grows out of the card's background.
  const openDetail = (shake, index) => {
    setMenuOpen(false);
    const l = layouts.current[shake.id] ?? { y: 0, h: 0 };
    const featured = shake.id === featuredId;
    setDetail({
      id: shake.id,
      rect: { x: CARD_X, y: l.y - scrollY.current + pushFor(index), w: width - CARD_X * 2 + 1, h: l.h + (featured ? grow : 0) },
    });
  };

  const detailShake = detail && cards.find((s) => s.id === detail.id);
  const detailDone = detailShake ? past.some((s) => s.id === detailShake.id) : false;

  // After an action on the details screen. arg: the bet's winner for 'complete'.
  // Nudge from the details screen. A second tap while one is sending is ignored
  // (it would come back as "already nudged").
  const nudging = useRef(false);
  const sendNudge = () => {
    if (nudging.current || !detailShake) return;
    nudging.current = true;
    const { id, friend, title } = detailShake;
    nudge(id)
      .then(() => toast(`Nudged ${friend} about “${title}”`, { top: true }))
      .catch((e) => toast(e.message.includes('429') ? `You already nudged ${friend} in the last hour` : "Couldn't send the nudge. Try again.", { top: true }))
      .finally(() => {
        nudging.current = false;
      });
  };

  const run = (promise, success, failure) =>
    promise.then(() => {
      if (success) toast(success);
      refresh();
    }).catch(() => toast(failure));

  const closeDetail = (action, arg) => {
    setDetail(null);
    if (!detailShake) return;
    const { id, friend, title } = detailShake;
    if (action === 'toggle') toggleDone(detailShake, detailDone);
    if (action === 'complete') run(requestCompletion(id, arg), `Waiting for ${friend} to confirm`, "Couldn't mark it complete. Try again.");
    if (action === 'confirm') run(confirmCompletion(id), `“${title}” moved to Past Shakes`, "Couldn't confirm. Try again.");
    if (action === 'dispute') run(disputeCompletion(id), `Back to Upcoming. ${friend} will see you disagreed.`, "Couldn't send that. Try again.");
    if (action === 'cancel') run(cancelShake(id), 'Shake canceled', "Couldn't cancel. They may have just answered.");
    if (action === 'paid') {
      markPaid(detailShake.id)
        .then(() => {
          toast(`Marked as paid. ${detailShake.friend} will see it.`);
          refresh();
        })
        .catch(() => toast("Couldn't mark it paid. Try again."));
    }
  };

  const onScroll = (e) => {
    const y = e.nativeEvent.contentOffset.y;
    scrollY.current = y;
    setScrolled(y > 4);
    setMini(y > 40);
    updateFeatured();
  };

  // Everything after the featured card moves down by however much it grew.
  const featuredIndex = cards.findIndex((c) => c.id === featuredId);
  const featuredInPast = featuredIndex >= up.length;
  const grow = featuredIndex >= 0 ? grows[featuredId] ?? 0 : 0;
  const pushFor = (index) => (featuredIndex >= 0 && index > featuredIndex ? grow : 0);
  const pushAfterUp = featuredIndex >= 0 && !featuredInPast ? grow : 0;

  const renderCard = (shake, index, mode) => (
    <View
      key={shake.id}
      style={index === 0 || index === up.length ? null : styles.gap}
      onLayout={(e) => {
        const { y, height } = e.nativeEvent.layout;
        layouts.current[shake.id] = { y, h: height };
        updateFeatured();
      }}
    >
      <ShakeCard
        shake={shake}
        mode={mode}
        featured={shake.id === featuredId}
        push={pushFor(index)}
        onGrow={onGrow}
        flash={flash[shake.id]}
        appearDelay={shownOnce.current ? 110 : 140 + index * 45}
        onPress={() => openDetail(shake, index)}
      />
    </View>
  );

  const firstLayout = up[0] ? layouts.current[up[0].id] : null;

  const upcomingNote = loading ? 'Loading shakes…' : error ? "Couldn't load shakes. Check your connection." : emptyUpcoming(filter);

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => setMenuOpen(false)}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + LIST_TOP,
          paddingBottom: insets.bottom + 260,
          paddingLeft: CARD_X, // Figma 1.1: list at x 21 with 10pt padding, cards 341 wide
          paddingRight: CARD_X - 1,
        }}
      >
        {up.map((s, i) => renderCard(s, i, 'upcoming'))}

        {/* First-run tip under the first card (Figma "Track Your Shakes") */}
        {firstLayout && (
          <Coachmark
            id="trackShakes"
            when={!detail && !menuOpen}
            arrow="up"
            arrowX={(width - CARD_X * 2 + 1) / 2}
            delay={900}
            style={{
              // onLayout's y already includes the list's top padding
              top: firstLayout.y + firstLayout.h + (featuredId === up[0].id ? grow : 0) + 6,
              left: CARD_X,
              right: CARD_X - 1,
            }}
          />
        )}
        {up.length === 0 && loading && (
          <View style={styles.loading} accessibilityLiveRegion="polite">
            <Spinner size={28} thickness={3} accessibilityLabel="Loading shakes" />
            <Text style={styles.loadingText}>Loading shakes…</Text>
          </View>
        )}
        {up.length === 0 && !loading && (
          <Pushed key="upEmpty" by={0}>
            <Text style={styles.empty}>{upcomingNote}</Text>
          </Pushed>
        )}

        <Pushed key="pastTitle" by={pushAfterUp} style={styles.pastTitleWrap}>
          <Text style={styles.big}>Past Shakes</Text>
        </Pushed>

        {pastShown.map((s, i) => renderCard(s, up.length + i, 'past'))}
        {pastShown.length === 0 && filter !== 'all' && (
          <Pushed key="pastEmpty" by={pushAfterUp}>
            <Text style={styles.empty}>No past shakes of this type</Text>
          </Pushed>
        )}
      </ScrollView>

      <View style={[styles.header, { height: insets.top + HEADER_H, paddingTop: insets.top + 9 }]}>
        <Text style={styles.big}>Upcoming Shakes</Text>
        <Pressable
          onPress={onBellPress}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
          style={({ pressed }) => [styles.bell, { top: insets.top + 12 }, pressed && { opacity: 0.5 }]}
        >
          <Bell />
          {unread > 0 && <View style={styles.bellDot} />}
        </Pressable>
        <View style={styles.filter}>
          <Dropdown
            label={filter === 'all' ? 'Type' : TYPES[filter].label}
            options={FILTERS}
            selected={filter}
            onSelect={chooseFilter}
            open={menuOpen}
            onOpenChange={setMenuOpen}
          />
        </View>
        <View style={[styles.headerLine, { opacity: scrolled ? 1 : 0 }]} />
      </View>

      <BottomFade height={insets.bottom + 100} />
      <ShakeButton
        mini={mini}
        width={width}
        height={height}
        bottom={Math.max(insets.bottom, 20) + 5} // Figma 1.1: 39pt above the bottom edge
        bump={ctaBump}
        onPress={onShakePress}
      />

      {detailShake && (
        <ShakeDetail
          key={detailShake.id}
          shake={detailShake}
          done={detailDone}
          from={detail.rect}
          onDismiss={closeDetail}
          onNudge={sendNudge}
        />
      )}
    </View>
  );
}

// White fade behind the "Shake on It" button.
const BottomFade = ({ height }) => (
  <View pointerEvents="none" style={[styles.fade, { height }]}>
    <Svg width="100%" height="100%">
      <Defs>
        <LinearGradient id="fade" x1="0" y1="1" x2="0" y2="0">
          <Stop offset="0.45" stopColor={colors.background} stopOpacity="1" />
          <Stop offset="1" stopColor={colors.background} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#fade)" />
    </Svg>
  </View>
);

// "Shake on It" pill that shrinks to a round "+" button once the list scrolls.
//   bump     change it to make the button bounce
//   onPress  (rect) where the button is on screen
function ShakeButton({ mini, width, height, bottom, bump, onPress }) {
  const small = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(0)).current;
  const bounce = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (!bump) return;
    bounce.setValue(1.04);
    Animated.timing(bounce, { toValue: 1, duration: ms(380), easing: EASE, useNativeDriver: false }).start();
  }, [bump, bounce]);

  const press = () => {
    const w = mini ? CTA_H : PILL_W;
    onPress({ x: mini ? width - 20 - CTA_H : (width - PILL_W) / 2, y: height - bottom - CTA_H, w, h: CTA_H });
  };

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: ms(600), delay: ms(380), easing: EASE, useNativeDriver: false }).start();
  }, [enter]);

  useEffect(() => {
    Animated.timing(small, { toValue: mini ? 1 : 0, duration: ms(600), easing: EASE, useNativeDriver: false }).start();
  }, [mini, small]);

  const range = { inputRange: [0, 1] };
  return (
    <Animated.View
      style={[
        styles.cta,
        {
          bottom,
          left: small.interpolate({ ...range, outputRange: [(width - PILL_W) / 2, width - 20 - CTA_H] }),
          width: small.interpolate({ ...range, outputRange: [PILL_W, CTA_H] }),
          opacity: enter,
          transform: [
            { translateY: enter.interpolate({ ...range, outputRange: [30, 0] }) },
            { scale: Animated.multiply(bounce, pressed ? 0.95 : 1) },
          ],
        },
      ]}
    >
      <Pressable
        onPress={press}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        accessibilityRole="button"
        accessibilityLabel="Shake on It"
        style={StyleSheet.absoluteFill}
      >
        <Animated.View
          style={[
            styles.ctaPill,
            {
              opacity: small.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' }),
              transform: [
                { translateX: small.interpolate({ ...range, outputRange: [0, 100] }) },
                { scale: small.interpolate({ ...range, outputRange: [1, 0.7] }) },
              ],
            },
          ]}
        >
          <Text style={styles.ctaText}>Shake on It</Text>
        </Animated.View>
        <Animated.View
          style={[
            styles.ctaMini,
            {
              opacity: small.interpolate({ inputRange: [0.5, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [
                { rotate: small.interpolate({ ...range, outputRange: ['-90deg', '0deg'] }) },
                { scale: small.interpolate({ ...range, outputRange: [0.4, 1] }) },
              ],
            },
          ]}
        >
          <Plus />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  big: { fontSize: 32, ...font.bold, lineHeight: 39, color: colors.textPrimary },

  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    backgroundColor: colors.background,
    paddingLeft: 21,
    paddingRight: 20,
  },
  filter: { marginTop: 8, alignSelf: 'flex-start' },
  bell: { position: 'absolute', right: 24 },
  bellDot: { position: 'absolute', top: 2, right: 3, width: 10, height: 10, borderRadius: 5, backgroundColor: typeColors.dare.solid, borderWidth: 1.5, borderColor: colors.background },
  headerLine: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: colors.border },

  gap: { marginTop: GAP },
  pastTitleWrap: { marginTop: 32, marginBottom: GAP },
  // Figma 1.1 empty state: plain grey text, no box
  empty: {
    paddingVertical: 22,
    paddingHorizontal: 8,
    color: colors.subtle,
    fontSize: 20,
    ...font.semibold,
  },

  loading: { alignItems: 'center', gap: 10, paddingVertical: 22 },
  loadingText: { fontSize: 17, ...font.medium, color: colors.placeholder },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 4 },
  cta: {
    position: 'absolute',
    height: CTA_H,
    zIndex: 6,
    borderRadius: CTA_H / 2,
    overflow: 'hidden',
    backgroundColor: colors.button,
  },
  ctaPill: { position: 'absolute', left: 0, top: 0, width: PILL_W, height: CTA_H, alignItems: 'center', justifyContent: 'center' },
  ctaMini: { position: 'absolute', right: 0, top: 0, width: CTA_H, height: CTA_H, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: colors.textInverse, fontSize: 24, ...font.bold, lineHeight: 32 },
});
