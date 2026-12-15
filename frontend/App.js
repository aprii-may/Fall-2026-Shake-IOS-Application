import { useFonts } from 'expo-font';
import { useEffect, useRef, useState } from 'react';
import { Animated, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import IncomingShakeSheet from './src/components/IncomingShakeSheet';
import ItsAShake from './src/components/ItsAShake';
import PaidScreen from './src/components/PaidScreen';
import Reveal from './src/components/Reveal';
import { ToastProvider, useToast } from './src/components/Toast';
import { useActivity } from './src/hooks/useActivity';
import { AuthProvider, useAuth } from './src/hooks/useAuth';
import { useIncomingShares } from './src/hooks/useIncomingShares';
import { useNearbyPresence } from './src/hooks/useNearbyPresence';
import { useProfile } from './src/hooks/useProfile';
import { useShakes } from './src/hooks/useShakes';
import { canOfferWallet } from './src/services/wallet';
import { DEV } from './src/devFlags';
import { EASE, ms } from './src/motion';
import { mainDetail, namesLine } from './src/shakeTypes';
import { CoachmarkProvider } from './src/onboarding/coachmarks';
import { syncPendingName, useOnboarding } from './src/onboarding/useOnboarding';
import DebugScreen from './src/screens/DebugScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import ShakeCreation from './src/screens/ShakeCreation';
import OnboardingFlow from './src/screens/onboarding/OnboardingFlow';
import ShakesDashboard from './src/screens/ShakesDashboard';
import { colors, FONT_FILES, ThemeProvider } from './src/theme';

function Home() {
  const toast = useToast();
  const [creationMounted, setCreationMounted] = useState(false);
  const [focus, setFocus] = useState(null); // new card to highlight on the dashboard

  // 0 = dashboard, 1 = the create flow fills the screen. It grows out of the
  // "Shake on It" button (ctaRect) and shrinks back into it.
  const open = useRef(new Animated.Value(0)).current;
  const content = useRef(new Animated.Value(1)).current;
  const [ctaRect, setCtaRect] = useState(null);
  const [ctaBump, setCtaBump] = useState(0);
  const closing = useRef(false);

  // Dashboard -> ShakeCreation
  const openCreation = (rect) => {
    closing.current = false;
    setCtaRect(rect);
    setCreationMounted(true);
    open.setValue(0);
    content.setValue(1);
    // Start once the flow has mounted, so mounting doesn't slow the first frames.
    requestAnimationFrame(() =>
      Animated.timing(open, { toValue: 1, duration: ms(600), easing: EASE, useNativeDriver: false }).start()
    );
  };

  // ShakeCreation -> Dashboard. result is set when they shook on it.
  const closeCreation = (result) => {
    if (closing.current) return; // a second tap while it shrinks
    closing.current = true;
    if (result) shakes.refresh();
    Animated.timing(content, { toValue: 0, duration: ms(200), useNativeDriver: false }).start();
    Animated.timing(open, { toValue: 0, duration: ms(540), easing: EASE, useNativeDriver: false }).start(({ finished }) => {
      if (!finished) return;
      setCreationMounted(false);
      setCtaBump((n) => n + 1);
      if (result?.pending) {
        // Left "Sent" before they answered: it waits on Home (Figma 3.2).
        setFocus({ id: result.ticketId, nonce: Date.now(), scroll: true });
        toast(`Waiting for ${result.friend}. It's on Home.`);
      } else if (result) {
        setFocus({ id: result.ticketId, nonce: Date.now(), open: true }); // View Shake
      }
    });
  };

  // Nearby sharing
  const { session } = useAuth();
  const userId = session?.user?.id;
  const profile = useProfile(userId);

  // A name from onboarding that couldn't be saved then (offline, not signed in yet).
  useEffect(() => {
    if (userId) syncPendingName();
  }, [userId]);
  const shakes = useShakes(userId);

  // Stay visible even if the backend can't be reached: same default name the
  // database gives new users, replaced by the real one once it loads.
  const displayName = profile?.username ?? (userId ? `Shake user ${userId.slice(0, 4)}` : undefined);
  useNearbyPresence({ displayName, userId });
  const incoming = useIncomingShares(userId);
  const activity = useActivity(userId);
  const [notifications, setNotifications] = useState(false);
  const openShake = (id) => setFocus({ id, nonce: Date.now(), open: true });

  // A shake someone sent: once accepted, "It's a Shake!" (Figma 4.3), then View Shake
  // brings its new card into view.
  const [sealed, setSealed] = useState(null);
  const onAccepted = (share) => {
    shakes.refresh();
    setSealed(share);
  };
  const viewSealed = () => {
    openShake(sealed.ticket_id);
    setSealed(null);
  };

  // An IOU you're owed that the other person marked paid: "You got paid!", then
  // it moves to Past Shakes.
  const paidSeen = useRef(new Set());
  const paid = shakes.upcoming.find(
    (s) => s.type === 'iou' && s.role === 'recipient' && s.paidAt && !paidSeen.current.has(s.id)
  );
  const onPaidDone = (shake) => {
    paidSeen.current.add(shake.id);
    shakes
      .setDone(shake.id, true)
      .then(() => toast(`“${shake.title}” moved to Past Shakes`))
      .catch(() => {
        paidSeen.current.delete(shake.id);
        toast("Couldn't save that. Try again.");
      });
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" />
      {/* App starts here. Stays mounted so scroll position and Type selection are kept. */}
      <ShakesDashboard
        shakes={shakes}
        onShakePress={openCreation}
        focus={focus}
        ctaBump={ctaBump}
        onBellPress={() => setNotifications(true)}
        unread={activity.unread}
      />
      {notifications && (
        <NotificationsScreen
          upcoming={shakes.upcoming}
          activity={activity}
          onOpenShake={openShake}
          onAnswer={incoming.present}
          onClose={() => setNotifications(false)}
        />
      )}

      {creationMounted && (
        // The outer view takes taps outside the window while it grows or shrinks.
        <View style={styles.creation}>
          <Reveal progress={open} from={ctaRect} radius={24} style={styles.window}>
            <Animated.View style={[styles.fill, { opacity: content }]}>
              <ShakeCreation myName={displayName} onClose={closeCreation} />
            </Animated.View>
          </Reveal>
        </View>
      )}

      <IncomingShakeSheet
        share={incoming.current}
        canceled={incoming.canceled}
        myName={displayName}
        onAnswer={incoming.answer}
        onDismiss={incoming.dismiss}
        onAccepted={onAccepted}
      />
      <PaidScreen shake={paid ?? null} onDone={onPaidDone} />
      {sealed && (
        <ItsAShake
          shake={{
            type: sealed.ticket?.type,
            title: sealed.ticket?.title ?? 'Shake',
            date: sealed.ticket?.deadline ? new Date(sealed.ticket.deadline) : null,
            names: namesLine(sealed.ticket?.type, sealed.from?.username, displayName), // Figma 4.3: "Amanda Owes Chris"
            detail: mainDetail(sealed.ticket?.type, sealed.ticket?.details) || sealed.ticket?.description || '',
          }}
          onView={viewSealed}
          walletTicketId={canOfferWallet(sealed.ticket) ? sealed.ticket_id : null}
        />
      )}
    </View>
  );
}

// Onboarding on first launch, then the app.
function Root() {
  const onboarding = useOnboarding();
  if (!onboarding.ready) return <View style={styles.root} />;
  if (!onboarding.done) return <OnboardingFlow onDone={onboarding.complete} />;
  return <Home />;
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  // A moment at launch; avoids text jumping to Inter. On an error, go on with the system font.
  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider mode={DEV.THEME_MODE}>
        <AuthProvider>
          {DEV.SHOW_NEARBY_DEBUG ? (
            <SafeAreaView style={styles.root}>
              <DebugScreen />
            </SafeAreaView>
          ) : (
            <ToastProvider>
              <CoachmarkProvider>
                <Root />
              </CoachmarkProvider>
            </ToastProvider>
          )}
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  // zIndex: above the dashboard's floating header and button.
  creation: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 50 },
  // Black like the button, so the flow looks like the button growing.
  window: { backgroundColor: colors.button },
  fill: { flex: 1 },
});
