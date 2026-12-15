import { useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import DeclinedScreen from '../components/DeclinedScreen';
import ItsAShake from '../components/ItsAShake';
import { useShareSession } from '../hooks/useShareSession';
import { EASE, ms } from '../motion';
import { canOfferWallet } from '../services/wallet';
import { FIELDS, hasMoneySwitch, mainDetail, namesLine, typeLabel } from '../shakeTypes';
import { formatDotted } from '../utils/dates';
import { paymentLink } from '../utils/links';
import FormStep, { formatAmount } from './create/FormStep';
import SendStep from './create/SendStep';
import TypeStep from './create/TypeStep';

const ORDER = ['type', 'form', 'send', 'done'];

const NEW_FORM = { type: 'bet', title: '', deadline: null, money: true, moneyPref: true, vals: {} };

// The type-specific fields to save, from what the form shows.
function detailsOf({ type, money, vals }) {
  const clean = (v) => (v ?? '').trim();
  const details = {};
  if (hasMoneySwitch(type)) {
    details.monetary = money;
    if (money && clean(vals.link)) details.link = paymentLink(vals.link);
  }
  if (type === 'iou') {
    if (money && formatAmount(vals.amount)) details.amount = formatAmount(vals.amount);
    if (!money && clean(vals.item)) details.item = clean(vals.item);
  }
  FIELDS[type].forEach(([k]) => {
    if (clean(vals[k])) details[k] = clean(vals[k]);
  });
  return details;
}

// One screen of the flow. It slides in from the right going forward, and the one
// it replaces slides a little left and fades. `fade` swaps by fading instead.
function Panel({ place, fade, children }) {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(place === 'cur' ? 0 : place === 'left' ? -0.28 : 1)).current;
  const shown = useRef(new Animated.Value(place === 'left' ? 0 : 1)).current;
  const grow = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (fade && place === 'cur') {
      x.setValue(0);
      shown.setValue(0);
      grow.setValue(1.05);
      Animated.parallel([
        Animated.timing(shown, { toValue: 1, duration: ms(520), easing: EASE, useNativeDriver: true }),
        Animated.timing(grow, { toValue: 1, duration: ms(520), easing: EASE, useNativeDriver: true }),
      ]).start();
      return;
    }
    Animated.parallel([
      Animated.timing(x, { toValue: place === 'cur' ? 0 : place === 'left' ? -0.28 : 1, duration: ms(600), easing: EASE, useNativeDriver: true }),
      Animated.timing(shown, { toValue: place === 'left' ? 0 : 1, duration: ms(500), easing: EASE, useNativeDriver: true }),
    ]).start();
  }, [place, fade, x, shown, grow]);

  return (
    <Animated.View
      pointerEvents={place === 'cur' ? 'auto' : 'none'}
      style={[
        styles.panel,
        place === 'cur' && styles.current,
        {
          opacity: shown,
          transform: [{ translateX: Animated.multiply(x, width) }, { scale: grow }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

// The "Shake on It" flow: type → form → Ready to Shake? → It's a Shake! (Figma 2.1–4.3).
//   myName           your username, for the It's a Shake! card ("Amanda Owes Chris")
//   onClose(result)  null if the user backed out, else { ticketId, title, friend }
export default function ShakeCreation({ myName, onClose }) {
  const [step, setStep] = useState('type');
  const [entered, setEntered] = useState({ type: 1, form: 0, send: 0, done: 0 }); // replays entrances
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(NEW_FORM);
  const [friend, setFriend] = useState(null);
  const [declined, setDeclined] = useState(null); // the peer who declined (3.3 is showing)
  const share = useShareSession();

  const go = (next) => {
    Keyboard.dismiss();
    if (ORDER.indexOf(next) > ORDER.indexOf(step)) setEntered((e) => ({ ...e, [next]: e[next] + 1 }));
    setStep(next);
  };

  const confirmType = () => {
    if (!selected) return;
    if (selected !== form.type) setForm((f) => ({ ...f, type: selected, money: hasMoneySwitch(selected) && f.moneyPref }));
    go('form');
  };

  const confirmForm = () => {
    share.open({
      title: form.title.trim(),
      type: form.type,
      details: detailsOf(form),
      description: (form.vals.desc ?? '').trim(), // always sent: a missing one gets the database's default text
      deadline: form.deadline.toISOString(),
    });
    go('send');
  };

  // Backing out of the whole flow: a shake nobody accepted is canceled.
  const quit = () => {
    share.cancel().catch(() => {});
    share.close();
    onClose(null);
  };

  // After "{Name} declined": back to Choose type with a fresh draft (Figma 3.3),
  // behind the declined screen until it fades out.
  const restart = () => {
    setForm(NEW_FORM);
    setSelected(null);
    go('type');
  };

  // Back on Sent before they answered: the shake stays pending on Home (Figma 3.2).
  const leavePending = (peer) => {
    const result = { ticketId: share.sharing?.ticketId, title: form.title.trim(), friend: peer.displayName, pending: true };
    share.close();
    onClose(result);
  };

  const finish = () => {
    const result = { ticketId: share.sharing?.ticketId, title: form.title.trim(), friend: friend?.displayName };
    share.close();
    onClose(result);
  };

  const place = (name) => (name === step ? 'cur' : ORDER.indexOf(name) < ORDER.indexOf(step) ? 'left' : 'right');
  const details = detailsOf(form);
  const date = form.deadline ? formatDotted(form.deadline) : '';

  return (
    <View style={styles.root}>
      <StatusBar barStyle={step === 'type' && !declined ? 'light-content' : 'dark-content'} animated />

      <Panel place={place('type')}>
        <TypeStep selected={selected} onSelect={setSelected} onConfirm={confirmType} onBack={quit} play={entered.type} />
      </Panel>

      <Panel place={place('form')}>
        <FormStep form={form} setForm={setForm} onBack={() => go('type')} onConfirm={confirmForm} play={entered.form} />
      </Panel>

      <Panel place={place('send')}>
        <SendStep
          summary={{ type: form.type, title: form.title.trim(), detail: mainDetail(form.type, details) || (form.vals.desc ?? '').trim(), date }}
          subtitle={`${typeLabel(form.type)} · ${form.title.trim()}`}
          share={share}
          onBack={() => go('form')}
          onAccepted={(peer) => {
            setFriend(peer);
            go('done');
          }}
          onDeclined={setDeclined}
          onLeave={leavePending}
          play={entered.send}
        />
      </Panel>

      <Panel place={place('done')} fade>
        {step === 'done' && (
          <ItsAShake
            shake={{
              type: form.type,
              title: form.title.trim(),
              date: form.deadline,
              names: friend ? namesLine(form.type, myName, friend.displayName) : '',
              detail: mainDetail(form.type, details) || (form.vals.desc ?? '').trim(),
            }}
            onView={finish}
            walletTicketId={share.sharing?.ticketId && canOfferWallet(share.sharing.draft) ? share.sharing.ticketId : null}
          />
        )}
      </Panel>

      {declined && <DeclinedScreen name={declined.displayName ?? 'They'} onDone={restart} onHidden={() => setDeclined(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  panel: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
  current: { zIndex: 1 },
});
