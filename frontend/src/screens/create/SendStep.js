import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from '../../components/Icons';
import NearbySheet from '../../components/NearbySheet';
import HandshakeArt from '../../components/HandshakeArt';
import SummaryCard from '../../components/SummaryCard';
import Button from '../../components/ui/Button';
import Rise from '../../components/Rise';
import Coachmark from '../../components/ui/Coachmark';
import { Spinner } from '../../components/illustrations';
import { warning } from '../../haptics';
import { useShareResponses } from '../../hooks/useShareResponses';
import { EASE, ms } from '../../motion';
import { colors, font } from '../../theme';

const NO_ANSWER_MS = 60000;
const OFFLINE_NOTICE = "Can't reach the server. You can still see who's nearby; tap someone to try again.";

// Two labels that swap places: the first slides up and out, the second rises in.
function Swap({ on, first, second, style }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: on ? 1 : 0, duration: ms(550), easing: EASE, useNativeDriver: true }).start();
  }, [on, v]);
  const range = { inputRange: [0, 1] };
  return (
    <View style={style}>
      <Animated.View
        style={[styles.swapItem, { opacity: v.interpolate({ ...range, outputRange: [1, 0] }), transform: [{ translateY: v.interpolate({ ...range, outputRange: [0, -14] }) }] }]}
      >
        {first}
      </Animated.View>
      <Animated.View
        style={[styles.swapItem, { opacity: v, transform: [{ translateY: v.interpolate({ ...range, outputRange: [14, 0] }) }] }]}
      >
        {second}
      </Animated.View>
    </View>
  );
}

// "Ready to Shake?" (Figma 3.1): tap the phones or "Share Shake" to pick a nearby
// person. Once sent (3.2) the screen says "Sent" and waits for their answer; it has
// no buttons. Back leaves it pending on Home. After a minute with no answer it
// offers Try again (pick someone again) or Keep waiting.
//   summary     { type, title, detail, date } shown on the card
//   subtitle    e.g. "Bet · Who gets a higher grade", for the picker
//   share       useShareSession() from ShakeCreation
//   onAccepted  (peer) they shook on it
//   onDeclined  (peer) they declined (ShakeCreation shows 3.3)
//   onLeave     (peer) Back while waiting: the shake stays pending (Figma 3.2)
export default function SendStep({ summary, subtitle, share, onBack, onAccepted, onDeclined, onLeave, play }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const st = Math.max(insets.top, 20);
  // The layout is drawn for a 874pt-tall iPhone; shorter screens get it scaled to fit.
  const stageH = st + 757;
  const fit = Math.min(1, (height - Math.max(insets.bottom, 20)) / stageH);
  const [picker, setPicker] = useState(false);
  const [sentTo, setSentTo] = useState(null); // the peer it was sent to
  const [sent, setSent] = useState(false);
  const sentTimer = useRef(null);
  const away = useRef(false); // backed out to the form
  useEffect(() => {
    away.current = false;
  }, [play]);
  const responses = useShareResponses(share.sharing?.ticketId);
  const answer = sentTo ? responses[sentTo.userId] : null;

  // No answer after a minute: offer to try again (Figma 3.1 open question).
  const [stale, setStale] = useState(false);
  const [waitRound, setWaitRound] = useState(0);
  useEffect(() => {
    setStale(false);
    if (!sent || answer) return undefined;
    const t = setTimeout(() => setStale(true), NO_ANSWER_MS);
    return () => clearTimeout(t);
  }, [sent, sentTo, answer, waitRound]); // sentTo: "Try again" with someone else restarts the wait

  const reset = () => {
    clearTimeout(sentTimer.current);
    setSent(false);
    setSentTo(null);
  };

  useEffect(() => {
    if (!answer) return undefined;
    if (away.current) return undefined; // they already backed out (the shake was canceled)
    if (answer === 'declined') {
      warning();
      onDeclined(sentTo);
      reset();
      // A new pick gets a new ticket: a declined share can't be sent again.
      share.cancel().catch(() => {});
      return undefined;
    }
    const t = setTimeout(() => onAccepted(sentTo), ms(700)); // It's a Shake! plays the success haptic
    return () => clearTimeout(t);
  }, [answer]); // only when their answer arrives

  const onSent = (peer) => {
    if (away.current) return; // they backed out while it was sending (the ticket was canceled)
    setPicker(false);
    setSentTo(peer);
    sentTimer.current = setTimeout(() => setSent(true), ms(330));
  };

  const back = async () => {
    away.current = true;
    if (sentTo && !answer) {
      setPicker(false);
      onLeave(sentTo); // it stays pending: Home shows "Waiting for ..."
      return;
    }
    setPicker(false);
    try {
      await share.cancel();
    } catch (e) {
      if (e.accepted && sentTo) {
        onAccepted(sentTo); // they accepted first
        return;
      }
      // Otherwise still go back; the shake stays open for the other person until they answer.
    }
    reset();
    onBack();
  };

  return (
    <View style={styles.screen}>
      <Pressable onPress={back} hitSlop={8} accessibilityLabel="Back" style={[styles.back, { top: st + 22 }]}>
        <ArrowLeft />
      </Pressable>

      <View style={[styles.stage, { height: stageH, transform: [{ scale: fit }] }]} pointerEvents="box-none">
        <Rise play={play} delay={200} style={[styles.titleWrap, { top: st + 124 }]}>
          <Swap
            on={sent}
            style={styles.title}
            first={<Text style={styles.titleText}>Ready to Shake?</Text>}
            second={<Text style={styles.titleText}>Sent</Text>}
          />
        </Rise>

        {/* Waiting for their answer: spins, then turns into a check when they accept */}
        {sent && sentTo ? (
          <View style={[styles.waiting, { top: st + 170 }]} accessibilityLiveRegion="polite">
            <Spinner size={18} thickness={2.5} done={answer === 'accepted'} />
            <Text style={styles.waitingText} numberOfLines={1}>
              {answer === 'accepted' ? `${sentTo.displayName} shook on it!` : `Waiting for ${sentTo.displayName}…`}
            </Text>
          </View>
        ) : null}

        <Rise play={play} delay={245} style={[styles.artWrap, { top: st + 184 }]}>
          <Pressable onPress={() => !sent && setPicker(true)} accessibilityLabel="Tap to send">
            <HandshakeArt type={summary.type} />
          </Pressable>
        </Rise>

        <Rise play={play} delay={290} style={[styles.card, { top: st + 440 }]}>
          <SummaryCard type={summary.type} title={summary.title} date={summary.date} detail={summary.detail} />
        </Rise>

        {!sent && (
          <Rise play={play} delay={335} style={[styles.buttonWrap, { top: st + 662 }]}>
            <Button label="Share Shake" onPress={() => setPicker(true)} />
          </Rise>
        )}
        {stale && (
          <View style={[styles.buttonWrap, styles.stale, { top: st + 640 }]} accessibilityLiveRegion="polite">
            <Text style={styles.waitingText}>No answer from {sentTo?.displayName ?? 'them'} yet.</Text>
            <View style={styles.staleRow}>
              <Button label="Try again" size="small" onPress={() => setPicker(true)} />
              <Button label="Keep waiting" size="small" variant="secondary" onPress={() => setWaitRound((n) => n + 1)} />
            </View>
          </View>
        )}

        {/* First-run tips above the button (Figma "Share Your Shake", then "Review & Respond") */}
        <Coachmark
          id="shareShake"
          when={!sent && !picker}
          arrow="down"
          arrowX={(width - 48) / 2}
          delay={800}
          style={{ bottom: stageH - (st + 662) + 4, left: 24, right: 24 }}
        />
      </View>

      <NearbySheet
        visible={picker}
        subtitle={subtitle}
        onSend={share.send}
        onSent={onSent}
        notice={share.sharing?.offline ? OFFLINE_NOTICE : null}
        onClose={() => setPicker(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  back: { position: 'absolute', left: 20, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', zIndex: 4 },
  stage: { position: 'absolute', top: 0, left: 0, right: 0, transformOrigin: 'top' },
  titleWrap: { position: 'absolute', left: 0, right: 0 },
  waiting: { position: 'absolute', left: 24, right: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  waitingText: { fontSize: 16, lineHeight: 20, ...font.medium, color: colors.textSecondary },
  title: { height: 40 },
  swapItem: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  titleText: { fontSize: 32, ...font.bold, lineHeight: 40, color: colors.textPrimary, textAlign: 'center' },
  artWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  card: { position: 'absolute', left: 31, right: 30 }, // Figma 3.2: 341pt card at x 31
  buttonWrap: { position: 'absolute', left: 24, right: 24 },
  stale: { alignItems: 'center', gap: 10 },
  staleRow: { flexDirection: 'row', gap: 10 },
});
