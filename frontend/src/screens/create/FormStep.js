import DateTimePicker from '@react-native-community/datetimepicker';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Keyboard,
  LayoutAnimation,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Dropdown from '../../components/Dropdown';
import { ArrowLeft } from '../../components/Icons';
import Rise from '../../components/Rise';
import Coachmark from '../../components/ui/Coachmark';
import { useToast } from '../../components/Toast';
import { EASE, ms } from '../../motion';
import { FIELDS, hasMoneySwitch, TYPE_IDS, TYPES } from '../../shakeTypes';
import { colors, font, typeColors } from '../../theme';
import { endOfDayIn, formatShort } from '../../utils/dates';
import { isPaymentContact } from '../../utils/links';

const TYPE_OPTIONS = TYPE_IDS.map((t) => ({ value: t, label: TYPES[t].label }));

// Figma placeholders (2.3a–f) where they differ from the field's label.
const placeholderFor = (type, key, label, money) => {
  if (key === 'reward' && money) return '$0.00';
  if (key === 'reward' && type === 'favor') return 'Returning the favor?';
  return label;
};

// "20" -> "$20.00"; anything that isn't a number -> "".
export function formatAmount(text = '') {
  const n = parseFloat(text.replace(/[^0-9.]/g, ''));
  return Number.isNaN(n) ? '' : `$${n.toFixed(2)}`;
}

// A quick side-to-side shake for a missing field.
function useNudge() {
  const x = useRef(new Animated.Value(0)).current;
  const nudge = () => {
    x.setValue(0);
    Animated.timing(x, { toValue: 1, duration: ms(450), useNativeDriver: true }).start();
  };
  // A nudge cut short (its field unmounted mid-shake) would leave the field shifted.
  const reset = () => {
    x.stopAnimation();
    x.setValue(0);
  };
  const style = {
    transform: [
      { translateX: x.interpolate({ inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1], outputRange: [0, -8, 7, -5, 3, 0] }) },
    ],
  };
  return [style, nudge, reset];
}

function Field({ label, children }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

// A rounded grey text field that darkens while typing.
// Single-line fields draw their own placeholder: iOS sometimes lays the native one
// out ~6pt low (seen on the Venmo/Zelle field), while typed text stays centered.
function Input({ multiline, style, placeholder, ...props }) {
  const [focused, setFocused] = useState(false);
  const field = (
    <TextInput
      {...props}
      multiline={multiline}
      placeholder={multiline ? placeholder : undefined}
      accessibilityLabel={props.accessibilityLabel ?? placeholder}
      placeholderTextColor="#AFAFAF"
      autoComplete="off"
      autoCorrect={false}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        setFocused(false);
        props.onBlur?.(e);
      }}
      style={[multiline ? styles.area : styles.input, styles.ring, focused && styles.focused, !multiline ? null : style]}
    />
  );
  if (multiline) return field;
  return (
    <View style={style}>
      {field}
      {!props.value ? (
        <View pointerEvents="none" style={styles.placeholderBox}>
          <Text style={styles.placeholder} numberOfLines={1}>{placeholder}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Toggle({ on, onPress }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: on ? 1 : 0, duration: ms(450), easing: EASE, useNativeDriver: false }).start();
  }, [on, v]);
  return (
    <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="Monetary">
      <Animated.View
        style={[styles.track, { backgroundColor: v.interpolate({ inputRange: [0, 1], outputRange: [colors.toggleOff, colors.toggleOn] }) }]}
      >
        <Animated.View style={[styles.knob, { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 22] }) }] }]} />
      </Animated.View>
    </Pressable>
  );
}

// The form: title, type, deadline, and the fields for the chosen type.
//   form      { type, title, deadline, money, moneyPref, vals }
//   setForm   (updater) changes it (kept by ShakeCreation so Back keeps the answers)
//   onConfirm the form is complete
export default function FormStep({ form, setForm, onBack, onConfirm, play }) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const st = Math.max(insets.top, 20);
  const sb = Math.max(insets.bottom, 20);
  const [openMenu, setOpenMenu] = useState(null); // 'type' | 'deadline' (the calendar)
  const [bodyPlay, setBodyPlay] = useState(0);
  const [titleNudge, nudgeTitle] = useNudge();
  const [deadlineNudge, nudgeDeadline] = useNudge();
  const [linkNudge, nudgeLink, resetLinkNudge] = useNudge();
  const [linkError, setLinkError] = useState(false); // shows a hint under the Venmo/Zelle field
  const titleRef = useRef(null);
  const linkRef = useRef(null);
  const [titleFocused, setTitleFocused] = useState(false);
  const body = useRef(new Animated.Value(1)).current;

  const { type, money, vals } = form;
  useEffect(resetLinkNudge, [money]); // the link field shows or hides
  const setVal = (k, v) => setForm((f) => ({ ...f, vals: { ...f.vals, [k]: v } }));

  // Opening a menu closes the keyboard, so the field being typed in finishes
  // (e.g. the amount becomes "$20.00").
  const openMenuFor = (name) => (open) => {
    if (open) Keyboard.dismiss();
    setOpenMenu(open ? name : null);
  };

  const chooseType = (t) => {
    setTimeout(() => setOpenMenu(null), ms(120));
    if (t === type) return;
    // The fields fade out, change, and rise back in.
    Animated.timing(body, { toValue: 0, duration: ms(140), useNativeDriver: true }).start(() => {
      setForm((f) => ({ ...f, type: t, money: hasMoneySwitch(t) && f.moneyPref }));
      body.setValue(1);
      setBodyPlay((n) => n + 1);
    });
  };

  const toggleMoney = () => {
    LayoutAnimation.configureNext({ duration: ms(500), update: { type: 'easeInEaseOut' }, create: { type: 'easeInEaseOut', property: 'opacity' }, delete: { type: 'easeInEaseOut', property: 'opacity' } });
    setForm((f) => ({ ...f, money: !f.money, moneyPref: !f.money }));
  };

  const confirm = () => {
    if (!form.title.trim()) {
      nudgeTitle();
      titleRef.current?.focus();
      toast('Give your shake a title', { top: true });
      return;
    }
    if (!form.deadline) {
      nudgeDeadline();
      Keyboard.dismiss();
      setTimeout(() => setOpenMenu('deadline'), 60);
      return;
    }
    if (money && !isPaymentContact(vals.link)) {
      setLinkError(true);
      nudgeLink();
      linkRef.current?.focus();
      return;
    }
    Keyboard.dismiss();
    onConfirm();
  };

  const extra = FIELDS[type] ?? [];
  const hue = typeColors[type];
  // Fields rise in when the form opens and after the type changes (both only count up).
  const rise = (i) => ({ play: play + bodyPlay, delay: 220 + i * 45 });
  let n = 2; // body items rise after the title and the dropdowns

  return (
    <View style={styles.screen}>
      <View style={[styles.head, { height: st + 172, backgroundColor: hue.subtle }]}>
        <Pressable
          onPress={() => {
            setOpenMenu(null);
            onBack();
          }}
          hitSlop={8}
          accessibilityLabel="Back"
          style={[styles.back, { top: st + 22 }]}
        >
          <ArrowLeft />
        </Pressable>
        <Rise play={play} delay={220} style={[styles.titleWrap, { top: st + 63 }]}>
          <Animated.View style={titleNudge}>
            <TextInput
              ref={titleRef}
              value={form.title}
              onChangeText={(title) => setForm((f) => ({ ...f, title }))}
              placeholder="Add Title"
              placeholderTextColor={titleFocused ? colors.placeholder : hue.text}
              onFocus={() => setTitleFocused(true)}
              onBlur={() => setTitleFocused(false)}
              maxLength={32}
              returnKeyType="done"
              autoComplete="off"
              style={styles.title}
            />
          </Animated.View>
        </Rise>
        <Rise play={play} delay={265} style={[styles.dds, { top: st + 109 }]}>
          <Dropdown
            label={TYPES[type].label}
            options={TYPE_OPTIONS}
            selected={type}
            onSelect={chooseType}
            open={openMenu === 'type'}
            onOpenChange={openMenuFor('type')}
            width={107}
            pointsDown
          />
          <Animated.View style={deadlineNudge}>
            <Dropdown
              label={form.deadline ? formatShort(form.deadline) : 'Deadline'}
              options={[]}
              open={openMenu === 'deadline'}
              onOpenChange={openMenuFor('deadline')}
              width={123}
              pointsDown
            />
          </Animated.View>
        </Rise>
      </View>

      <Animated.View style={[styles.bodyWrap, { top: st + 172, opacity: body }]}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={() => setOpenMenu(null)}
          contentContainerStyle={{ paddingTop: 12, paddingHorizontal: 20, paddingBottom: sb + 110 }}
          showsVerticalScrollIndicator={false}
        >
          {hasMoneySwitch(type) && (
            <Rise {...rise(n++)} style={styles.firstField}>
              <View style={styles.moneyRow}>
                <Text style={styles.label}>Monetary?</Text>
                <Toggle on={money} onPress={toggleMoney} />
              </View>
              {money && (
                <Animated.View style={linkNudge}>
                  <Input
                    ref={linkRef}
                    value={vals.link ?? ''}
                    onChangeText={(v) => {
                      setVal('link', v);
                      setLinkError(false);
                    }}
                    placeholder="Venmo/Zelle Link"
                    keyboardType="url"
                    autoCapitalize="none"
                    style={styles.linkInput}
                  />
                  {linkError && (
                    <Text style={styles.linkError}>Enter a Venmo link like venmo.com/u/name, or a Zelle email or phone number.</Text>
                  )}
                </Animated.View>
              )}
            </Rise>
          )}

          {type === 'iou' && (
            <Rise {...rise(n++)}>
              {money ? (
                <Field label="Amount Owed">
                  <Input
                    value={vals.amount ?? ''}
                    onChangeText={(v) => setVal('amount', v)}
                    onBlur={() => setVal('amount', formatAmount(vals.amount))}
                    placeholder="$0.00"
                    keyboardType="decimal-pad"
                  />
                </Field>
              ) : (
                <Field label="Item">
                  <Input value={vals.item ?? ''} onChangeText={(v) => setVal('item', v)} placeholder="Item" />
                </Field>
              )}
            </Rise>
          )}

          {extra.map(([k, label]) => {
            // With Monetary on, a reward is an amount: numbers only (Figma comment #4).
            const amount = k === 'reward' && money;
            return (
              <Rise key={`${type}-${k}`} {...rise(n++)}>
                <Field label={label}>
                  <Input
                    value={vals[k] ?? ''}
                    onChangeText={(v) => setVal(k, v)}
                    onBlur={amount ? () => setVal(k, formatAmount(vals[k])) : undefined}
                    keyboardType={amount ? 'decimal-pad' : 'default'}
                    placeholder={placeholderFor(type, k, label, money)}
                  />
                </Field>
              </Rise>
            );
          })}

          <Rise {...rise(n++)}>
            <Field label="Description">
              <Input
                multiline
                value={vals.desc ?? ''}
                onChangeText={(v) => setVal('desc', v)}
                placeholder="Additional Info"
                textAlignVertical="top"
              />
            </Field>
          </Rise>
        </ScrollView>
      </Animated.View>

      <View pointerEvents="none" style={[styles.fade, { height: sb + 86 }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="formFade" x1="0" y1="1" x2="0" y2="0">
              <Stop offset="0.55" stopColor={colors.background} stopOpacity="1" />
              <Stop offset="1" stopColor={colors.background} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#formFade)" />
        </Svg>
      </View>

      <View style={[styles.confirmWrap, { bottom: sb + 6 }]}>
        <Pressable onPress={confirm} style={({ pressed }) => [styles.confirm, pressed && styles.pressed]}>
          <Text style={styles.confirmText}>Confirm</Text>
        </Pressable>
      </View>

      {/* First-run tip, pointing at the Deadline dropdown (Figma "Set the Terms") */}
      <Coachmark
        id="setTerms"
        when={!openMenu}
        variant="dark"
        arrow="up"
        arrowX={188}
        scrim
        delay={650}
        style={{ top: st + 152, left: 20, right: 20, maxWidth: 330 }}
      />

      <DeadlinePicker
        visible={openMenu === 'deadline'}
        top={st + 160}
        value={form.deadline ?? endOfDayIn(1)}
        onDone={(date) => {
          setOpenMenu(null);
          if (date) setForm((f) => ({ ...f, deadline: new Date(Math.max(date, Date.now())) })); // never in the past
        }}
      />
    </View>
  );
}

// Figma "Dropdown for shake edit pages - Deadline": a calendar card under the
// dropdowns, with a Time row. Tapping outside it keeps the picked date.
function DeadlinePicker({ visible, top, value, onDone }) {
  const [date, setDate] = useState(value);
  useEffect(() => {
    if (visible) setDate(value);
  }, [visible]); // only when it opens: value is a new Date on every render
  const pick = (_, d) => d && setDate(d);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => onDone(date)}>
      <Pressable style={styles.scrim} onPress={() => onDone(date)} accessibilityLabel="Done" />
      <View style={[styles.calendar, { top }]}>
        <DateTimePicker
          value={date}
          mode="date"
          display="inline"
          minimumDate={new Date()}
          accentColor={colors.textPrimary}
          themeVariant="light"
          onValueChange={pick}
        />
        <View style={styles.timeRow}>
          <Text style={styles.timeLabel}>Time</Text>
          <DateTimePicker value={date} mode="time" display="compact" minimumDate={new Date()} themeVariant="light" onValueChange={pick} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  head: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3 },
  back: { position: 'absolute', left: 20, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  titleWrap: { position: 'absolute', left: 29, right: 24 },
  title: { height: 34, padding: 0, fontSize: 24, ...font.bold, lineHeight: 32, color: colors.textPrimary },
  dds: { position: 'absolute', left: 29, flexDirection: 'row', gap: 8, zIndex: 5 },

  bodyWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  firstField: { marginTop: 0 },
  field: { marginTop: 17 },
  label: { fontSize: 20, ...font.medium, lineHeight: 28, color: colors.textPrimary, marginBottom: 4 },
  input: {
    height: 40,
    borderRadius: 24,
    backgroundColor: colors.surface,
    paddingHorizontal: 11, // 13 in the prototype, less the 2pt ring
    fontSize: 16,
    ...font.regular,
    color: colors.textPrimary,
  },
  area: {
    height: 141,
    borderRadius: 8,
    backgroundColor: colors.surface,
    paddingVertical: 12,
    paddingHorizontal: 7, // 14 and 9 in the prototype, less the ring
    fontSize: 20,
    ...font.medium,
    color: colors.textPrimary,
  },
  // Lines up with the typed text: padding 11 + the 2pt ring.
  placeholderBox: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'center', paddingHorizontal: 13 },
  placeholder: { fontSize: 16, ...font.regular, color: colors.placeholder },
  // The ring is always there (clear) so focusing doesn't move the text.
  ring: { borderWidth: 2, borderColor: 'transparent' },
  focused: { backgroundColor: colors.inputPressed, borderColor: colors.inputRing },
  linkInput: { marginTop: 9 },
  linkError: { fontSize: 14, lineHeight: 18, ...font.medium, color: colors.negative, marginTop: 6, marginHorizontal: 4 },
  moneyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  track: { width: 64, height: 28, borderRadius: 100, justifyContent: 'center' },
  knob: {
    position: 'absolute',
    top: 2,
    left: 2,
    width: 38,
    height: 24,
    borderRadius: 100,
    backgroundColor: colors.background,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
  },

  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 2 },
  confirmWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 3 },
  confirm: {
    width: 250, // Figma 2.1–2.3 Confirm: 250x50
    height: 50,
    borderRadius: 24,
    backgroundColor: colors.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.96 }] },
  confirmText: { fontSize: 24, ...font.bold, lineHeight: 32, color: colors.textInverse },

  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.08)' },
  calendar: {
    position: 'absolute',
    left: 20,
    right: 20,
    backgroundColor: colors.background,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    shadowColor: colors.textPrimary,
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
  },
  timeRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  timeLabel: { fontSize: 17, ...font.medium, color: colors.textPrimary },
});
