# Shake assets: setup and usage guide

This covers the illustrations (phones, check circle, spinner), the handshake image, onboarding and first-run tips: how to get them running, where they show up, how to use them in new screens, and how to change their colors.

---

## 1. Get the code in place

Pick **one** of these.

**A. Replace with the zip**
1. Unzip `Shake-main-hifi.zip`.
2. Copy its contents over your project folder (or use it as your project folder).

**B. Apply the patch to your own copy** (keeps your git history)
1. Put `shake-hifi-onboarding.patch` anywhere on your computer.
2. Open a terminal in the **repo root** (the folder that has `frontend/` and `backend/` in it):
   ```bash
   cd path/to/Shake-main
   git apply --check path/to/shake-hifi-onboarding.patch   # dry run: prints nothing if OK
   git apply path/to/shake-hifi-onboarding.patch
   ```
3. Copy `handshake.png` into `frontend/src/assets/onboarding/` (the patch creates that folder).
   The patch can't carry images, and **the app won't build without this file**.
   ```bash
   cp path/to/handshake.png frontend/src/assets/onboarding/handshake.png
   ```

---

## 2. Run it

No new packages are needed: everything is drawn with `react-native-svg`, which is already in `package.json`.

```bash
cd frontend
npm install
```

Then start the app the way you already do. Shake has its own native module (`modules/shake-nearby`), so it runs as a development build rather than in Expo Go:

```bash
npx expo run:ios        # first time, or after native changes: builds and installs the app
npx expo start          # after that: starts the bundler; open the installed Shake app
```

Save any file and the app reloads with the change.

---

## 3. Where each asset shows up

| Asset | Screen | How to see it |
| --- | --- | --- |
| `handshake.png` + gradient "Shake" | Onboarding (first launch) | Fresh install, or turn on `SHOW_ONBOARDING_EVERY_LAUNCH` (section 6) |
| `PhonesIdle` look | Send screen ("Tap to Send") | Shake on It → pick a type → Confirm the form |
| `PhonesSent` look (cloud, faces, rays) | Send screen after sending | Tap the phones and send to someone nearby |
| `PhonesBurst` rays | Incoming shake sheet | Have someone nearby send you a shake |
| `PhonesNearby` | Nearby picker, while nobody's found yet | Tap the phones on the send screen with no one around |
| `Spinner` | Dashboard while loading; under "Sent" while waiting; on a person while sending | Pull up the app with a slow connection, or send a shake |
| `Spinner done` → check | Under "Sent" when your friend accepts | Have the other person accept |
| `CheckCircle` | "Handshake complete!" (blue), "You got paid!" (green) | Finish a shake / mark an IOU paid |

On the send screen and incoming sheet the phones are animated (they wiggle, knock together, and the cloud, faces and rays pop in), but they're drawn with exactly the same shapes and colors as the static illustrations.

---

## 4. Using an asset in a new screen

```js
import {
  PhonesIdle, PhonesBurst, PhonesSent, PhonesNearby,
  CheckCircle, Spinner,
} from '../components/illustrations';   // adjust ../ to where your file is
```

### Phones (`PhonesIdle`, `PhonesBurst`, `PhonesSent`, `PhonesNearby`)

```jsx
<PhonesBurst width={240} />        // set width…
<PhonesSent height={180} />        // …or height; the other follows
```

| Prop | What it does |
| --- | --- |
| `width` or `height` | Size on screen in points |
| `tint` | `'bet'`, `'dare'`, `'iou'` or `'favor'`: use that shake type's colors |
| `ink`, `paper`, `accent`, `screen` | Override one color (see section 5) |
| `style`, `accessibilityLabel` | Passed through like any view |

### CheckCircle

```jsx
<CheckCircle size={64} />
<CheckCircle size={64} tint="bet" />
```

| Prop | What it does |
| --- | --- |
| `size` | Width and height in points |
| `tint`, `accent`, `ink`, `mark` | Colors: `accent` = fill, `ink` = ring, `mark` = the check |

### Spinner

```jsx
<Spinner />                      // spins: waiting for something
<Spinner progress={0.6} />       // fills to 60%: something with known progress
<Spinner done />                 // closes the ring and turns into the check circle
```

| Prop | What it does |
| --- | --- |
| `size` | Width and height (default 48) |
| `thickness` | Ring width in points (default scales with size) |
| `progress` | 0 to 1. Leave it out to spin |
| `done` | Switch to the check circle |
| `onDoneShown` | Called once the check has popped in, e.g. to move to the next screen |
| `color`, `trackColor` | Arc and track colors |
| `tint`, `accent`, `ink` | Colors of the check shown when done |

A typical "waiting → complete" flow:

```jsx
const [accepted, setAccepted] = useState(false);

<Spinner size={24} done={accepted} onDoneShown={() => navigation.navigate('Done')} />
```

---

## 5. Changing colors

Colors are never written inside the illustrations. They come from the theme, so you change them in one place.

**Everywhere at once.** Edit the roles in `frontend/src/theme/themes.js`:

```js
illustrationInk: n[1000],             // outlines, faces, check ring
illustrationPaper: n[0],              // plain phone screens
illustrationAccent: typeHues.iou.solid,   // rays, cloud, rings, check fill
illustrationScreen: typeHues.iou.subtle,  // tinted phone screens
illustrationOnAccent: n[1000],        // the check mark
spinnerTrack: n[250],
spinnerArc: n[1000],
```

Each role appears twice, once in `light` and once in `dark`. To change the blue itself, change `typeHues.iou` in `palette.js`. That also changes IOU cards everywhere.

**For one shake type.** `tint` swaps in that type's solid and subtle colors:

```jsx
<PhonesSent width={240} tint="dare" />   // pink
```

**For one spot.** Pass the color:

```jsx
<CheckCircle size={56} accent="#34C66C" ink="#000000" />
<Spinner color="#F769A9" trackColor="#FEF0F6" />
```

Prefer theme roles or `tint` over hex values, so a later rebrand only touches the theme.

---

## 6. Design switches (development builds only)

`frontend/src/devFlags.js`:

| Flag | Use it to |
| --- | --- |
| `SHOW_ONBOARDING_EVERY_LAUNCH` | Review onboarding without reinstalling |
| `RESET_TIPS_ON_LAUNCH` | See every first-run tip again |
| `SHOW_NEARBY_DEBUG` | Open the nearby-sharing test screen |
| `THEME_MODE` | `'light'`, `'dark'` or `'system'` |

Set one to `true`, save, and the app reloads. They're ignored in release builds.

---

## 7. Adding a new illustration later

1. Export the drawing from Figma as SVG and note its size (the `viewBox`).
2. If it reuses phones, rays, faces or the cloud, build it from `components/illustrations/parts.js`. Otherwise draw it with `react-native-svg` shapes (`Circle`, `Rect`, `Path`…).
3. Take colors from `useIllustrationColors(...)`, never hex values, so `tint` and theme changes work.
4. Add it to `components/illustrations/index.js` so it can be imported with the others.
5. If it needs a new color role, add it to **both** themes in `themes.js`.

`CheckCircle.js` is the shortest example to copy.

---

## 8. Troubleshooting

| Problem | Fix |
| --- | --- |
| `Unable to resolve "../../assets/onboarding/handshake.png"` | The image is missing. See section 1, step B3. |
| Onboarding doesn't appear | It only shows on first launch. Turn on `SHOW_ONBOARDING_EVERY_LAUNCH`. |
| A tip doesn't appear | Each tip shows once. Turn on `RESET_TIPS_ON_LAUNCH`. |
| Changed a theme color but an older screen didn't change | Older screens use the light theme's fixed colors. The illustrations always follow the theme. |
| `git apply` says "patch does not apply" | Run it from the repo root, and check your copy hasn't changed in the same lines. |
