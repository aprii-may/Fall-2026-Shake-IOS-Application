# Shake

- `frontend/` – Expo (React Native) app, talks to Supabase (auth) and the backend API
- `backend/` – Node.js + Express API, uses Supabase with the service role key
- `supabase/migrations/` – SQL migrations (use the Supabase CLI: `supabase init` / `supabase db push`)
- `frontend/modules/` – future local native (Swift) Expo module

## Setup
```
cd backend
npm install
cp .env.example .env   # fill in Supabase values
npm run dev 

cd frontend
npm install
cp .env.example .env  # fill in Supabase values
npm start
```

## Frontend design system

Colors, type and spacing live in `frontend/src/theme/` and come from the Shake Hifi Figma variables.

| File | What's in it |
| --- | --- |
| `palette.js` | Raw hex values (neutrals, the four type hues, the spectrum gradient). Edit colors here. |
| `themes.js` | Semantic roles for `light` and `dark` (`textPrimary`, `coachmarkDark`, `typeColors.favor.subtle`…). Both themes have the same keys. |
| `tokens.js` | `space`, `radius`, `fontSize`, `size` and the Figma text styles in `type` (heading1, heading2, title, body). |
| `ThemeProvider.js` | `useTheme()`, `useTypeColors(type)` and `makeStyles()` for components that follow light/dark. |

New components use `makeStyles` so they follow the theme:

```js
const useStyles = makeStyles((t, { space, radius, type }) => ({
  card: { backgroundColor: t.colors.surface, padding: space[4], borderRadius: radius.lg },
  title: { ...type.title, color: t.colors.textPrimary },
}));
```

Older screens still use `import { colors } from '../theme'` (light theme, same values as before). Move a screen to `makeStyles` when it should support dark mode.

Step-by-step setup and usage for the illustrations, onboarding and tips: [docs/ASSETS_GUIDE.md](docs/ASSETS_GUIDE.md).

Shared pieces are in `src/components/ui/`: `Button`, `TextField`, `PageDots`, `GradientText` and `Coachmark`.

### Onboarding and first-run tips

- First launch shows `screens/onboarding/OnboardingFlow.js` (Welcome → About → Set Up Your Profile). The name is saved with `PUT /api/me`; if the backend can't be reached it's kept on the phone and sent on the next launch.
- Tips (coachmarks) are listed in `src/onboarding/coachmarks.js` and placed with `<Coachmark id="…" />` on each screen. Each shows once.
- `src/devFlags.js` has switches for design work: show onboarding every launch, reset all tips, open the nearby debug screen, and pick the theme mode. They only apply in development builds.
- `src/assets/onboarding/handshake.png` is a placeholder. Export "Colorful 3D Handshake Icon 1" from Figma at 3x (804×804 PNG) and replace it.

### Illustrations

`src/components/illustrations/` draws the phones, check circle and loading spinner in code (react-native-svg), so they stay sharp and every color comes from the theme.

```js
import { PhonesBurst, PhonesIdle, PhonesSent, PhonesNearby, CheckCircle, Spinner } from '../components/illustrations';

<PhonesBurst width={240} />                   // theme colors (IOU blue)
<PhonesSent width={240} tint="favor" />       // a shake type's colors
<CheckCircle size={56} accent="#34C66C" />    // one color overridden
<Spinner />                                   // spinning: waiting on a friend
<Spinner progress={0.6} />                    // fills to 60%
<Spinner done />                              // closes the ring, pops in a check
```

To recolor every illustration at once, change the `illustration*` and `spinner*` roles in `theme/themes.js`. `design-assets/illustrations/` has the same drawings as plain .svg files for Figma or the web.
