import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions } from 'react-native';
import { EASE, ms } from '../motion';
import { typeLabel } from '../shakeTypes';
import { formatLong } from '../utils/dates';
import DoneScreen from './DoneScreen';
import { useToast } from './Toast';

// "You got paid!": slides up when the person who owes you an IOU marks it paid.
//   shake   from useShakes (an IOU you're owed, with paidAt set); null hides it
//   onDone  (shake) after it slides away; the IOU then moves to Past Shakes
export default function PaidScreen({ shake, onDone }) {
  const { height } = useWindowDimensions();
  const toast = useToast();
  const [shown, setShown] = useState(null);
  const [thanked, setThanked] = useState(false);
  const [play, setPlay] = useState(0);
  const y = useRef(new Animated.Value(height)).current;

  useEffect(() => {
    if (!shake || shown) return;
    setShown(shake);
    setThanked(false);
    setPlay((n) => n + 1);
    y.setValue(height);
    Animated.timing(y, { toValue: 0, duration: ms(650), easing: EASE, useNativeDriver: true }).start();
  }, [shake]); // only when a paid IOU shows up

  if (!shown) return null;

  const done = () => {
    Animated.timing(y, { toValue: height, duration: ms(650), easing: EASE, useNativeDriver: true }).start(() => {
      setShown(null);
      onDone(shown);
    });
  };

  const sayThanks = () => {
    setThanked(true);
    toast(`Sent ${shown.friend} a thank-you`, { top: true });
  };

  const received = shown.details.amount || shown.details.item || '—';
  return (
    <Animated.View style={[styles.screen, { transform: [{ translateY: y }] }]}>
      <DoneScreen
        paid
        heading="You got paid!"
        subtitle={`${shown.friend} paid you back. Nice work.`}
        rows={[
          [typeLabel(shown.type), shown.title],
          ['You received', received],
          ['From', shown.friend],
          ['Received on', formatLong(new Date(shown.paidAt))],
        ]}
        play={play}
        actions={[
          { label: 'Done', onPress: done },
          { label: thanked ? 'Thanks sent' : 'Say thanks', onPress: sayThanks, secondary: true, disabled: thanked },
        ]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 70 },
});
