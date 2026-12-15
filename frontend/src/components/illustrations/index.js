// Illustrations drawn in code, so they stay sharp at any size and every color
// comes from the theme. Import from here:
//
//   import { PhonesBurst, PhonesSent, CheckCircle, Spinner } from '../components/illustrations';
//
//   <PhonesBurst width={240} />                  theme colors (IOU blue accent)
//   <PhonesSent width={240} tint="favor" />      recolored for a favor
//   <CheckCircle size={56} accent="#34C66C" />   one color overridden
//   <Spinner />  <Spinner progress={0.5} />  <Spinner done />
//
// How recoloring works is in colors.js.

export { PhonesBurst, PhonesIdle, PhonesNearby, PhonesSent } from './Phones';
export { default as CheckCircle } from './CheckCircle';
export { default as Spinner } from './Spinner';
export { useIllustrationColors } from './colors';
