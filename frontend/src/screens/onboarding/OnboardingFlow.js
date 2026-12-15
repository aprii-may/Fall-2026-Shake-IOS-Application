import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import Button from '../../components/ui/Button';
import GradientText from '../../components/ui/GradientText';
import PageDots from '../../components/ui/PageDots';
import TextField from '../../components/ui/TextField';
import { useToast } from '../../components/Toast';
import { EASE, ms } from '../../motion';
import { saveProfileName } from '../../onboarding/useOnboarding';
import { makeStyles, useTheme } from '../../theme';

const HANDSHAKE = require('../../assets/onboarding/handshake.png');
const PAGES = 3;
const NAME_MAX = 30; // the backend's limit for a display name

// Figma "0 · Onboarding": Welcome → what Shake is → Set Up Your Profile.
// The handshake stays put while the text below it swipes between pages.
//   onDone()  called after the profile page is finished
export default function OnboardingFlow({ onDone }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const toast = useToast();

  const scrollX = useRef(new Animated.Value(0)).current;
  const position = Animated.divide(scrollX, width);
  const pager = useRef(null);
  const [page, setPage] = useState(0);

  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const lastRef = useRef(null);

  const keyboard = useKeyboardShown();
  const shrink = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(shrink, { toValue: keyboard ? 1 : 0, duration: ms(320), easing: EASE, useNativeDriver: true }).start();
  }, [keyboard, shrink]);

  // Figma puts the art 185pt from the top of an 874pt screen; shorter phones get less.
  const heroTop = Math.min(185, height * 0.2);
  const HERO = 268;

  const goTo = (i) => pager.current?.scrollTo({ x: i * width, animated: true });

  const finish = async () => {
    const name = `${first.trim()} ${last.trim()}`.trim();
    if (!first.trim()) {
      setError('Add your first name so friends know who you are.');
      return;
    }
    if (name.length > NAME_MAX) {
      setError(`Keep it under ${NAME_MAX} characters.`);
      return;
    }
    Keyboard.dismiss();
    setSaving(true);
    const saved = await saveProfileName(name);
    setSaving(false);
    if (!saved) toast("We'll save your name once you're back online.");
    onDone();
  };

  const next = () => (page < PAGES - 1 ? goTo(page + 1) : finish());

  const heroStyle = {
    top: heroTop,
    opacity: shrink.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    transform: [
      { translateY: shrink.interpolate({ inputRange: [0, 1], outputRange: [0, -heroTop] }) },
      { scale: shrink.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }) },
    ],
  };

  return (
    <View style={styles.screen}>
      <Glows position={position} width={width} />

      <Animated.View pointerEvents="none" style={[styles.hero, heroStyle]}>
        <Image source={HANDSHAKE} style={{ width: HERO, height: HERO }} resizeMode="contain" accessibilityIgnoresInvertColors />
      </Animated.View>

      <KeyboardAvoidingView style={StyleSheet.absoluteFill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          style={styles.fill}
        >
          {/* 1. Welcome */}
          <View style={[styles.page, { width, paddingTop: heroTop + HERO - 28 }]}>
            <Text style={styles.heading} accessibilityRole="header">
              Welcome to
            </Text>
            <GradientText fontSize={32} width={110}>
              Shake
            </GradientText>
          </View>

          {/* 2. What it is */}
          <View style={[styles.page, { width, paddingTop: heroTop + HERO - 28 }]}>
            <Text style={styles.heading} accessibilityRole="header">
              Shake
            </Text>
            <Text style={styles.about}>
              Shake on bets, favors, IOUs, dares with your friends. Keep your friends accountable without the awkwardness.
            </Text>
          </View>

          {/* 3. Set Up Your Profile */}
          <Animated.View
            style={[
              styles.page,
              styles.profile,
              {
                width,
                paddingTop: heroTop + HERO - 24,
                transform: [{ translateY: shrink.interpolate({ inputRange: [0, 1], outputRange: [0, -(heroTop + HERO - 24) + insets.top + 24] }) }],
              },
            ]}
          >
            <Text style={[styles.heading, styles.profileTitle]} accessibilityRole="header">
              Set Up Your Profile
            </Text>
            <View style={styles.fields}>
              <TextField
                label="First Name"
                value={first}
                onChangeText={(v) => {
                  setFirst(v);
                  setError(null);
                }}
                error={error}
                autoCapitalize="words"
                autoComplete="given-name"
                textContentType="givenName"
                returnKeyType="next"
                maxLength={NAME_MAX}
                onSubmitEditing={() => lastRef.current?.focus()}
                submitBehavior="submit"
              />
              <TextField
                ref={lastRef}
                label="Last Name"
                value={last}
                onChangeText={setLast}
                autoCapitalize="words"
                autoComplete="family-name"
                textContentType="familyName"
                returnKeyType="done"
                maxLength={NAME_MAX}
                onSubmitEditing={finish}
              />
            </View>
          </Animated.View>
        </Animated.ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 20) + 5 }]}>
          <PageDots count={PAGES} position={position} />
          <Button
            label={page === PAGES - 1 ? (saving ? 'Saving…' : 'Next') : 'Next'}
            onPress={next}
            disabled={saving}
            accessibilityLabel={page === PAGES - 1 ? 'Finish setup' : 'Next page'}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

// Soft pink and blue glows behind the welcome page (Figma Ellipse 17 and 16).
// They fade out as you swipe past the first page.
function Glows({ position, width }) {
  const { colors } = useTheme();
  const opacity = position.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' });
  const glow = (id, color) => (
    <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
      <Stop offset="0" stopColor={color} stopOpacity="0.22" />
      <Stop offset="0.55" stopColor={color} stopOpacity="0.08" />
      <Stop offset="1" stopColor={color} stopOpacity="0" />
    </RadialGradient>
  );
  // Positions are Figma's, scaled from its 402pt-wide frame.
  const s = width / 402;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <Svg width="100%" height="100%">
        <Defs>
          {glow('warm', colors.glowWarm)}
          {glow('cool', colors.glowCool)}
        </Defs>
        <Ellipse cx={(-298 + 272) * s} cy={(-215 + 326) * s} rx={272 * s} ry={326 * s} fill="url(#warm)" />
        <Ellipse cx={(175 + 272) * s} cy={(324 + 326) * s} rx={272 * s} ry={326 * s} fill="url(#cool)" />
      </Svg>
    </Animated.View>
  );
}

function useKeyboardShown() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setShown(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}

const useStyles = makeStyles((t, { space, type }) => ({
  screen: { flex: 1, backgroundColor: t.colors.background },
  fill: { flex: 1 },
  hero: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  page: { alignItems: 'center', paddingHorizontal: 20 },
  heading: { ...type.heading1, lineHeight: 41, color: t.colors.textPrimary, textAlign: 'center' },
  about: { ...type.body, color: t.colors.textPrimary, textAlign: 'center', maxWidth: 259, marginTop: 4 },
  profile: { alignItems: 'stretch' },
  profileTitle: { marginBottom: space[2] },
  fields: { gap: space[3] },
  footer: { alignItems: 'center', gap: 9 },
}));
