# My Pocket

**Every pound has a place.** (In Arabic: **محفظتي**.) A budgeting app that splits your income into accounts, reads your bank and wallet SMS to record spending, and keeps everything on your phone.

Android app built with Expo. Arabic and English, light and dark. No account, no server, no tracking.

**Download:** [my-pocket-eg.vercel.app](https://my-pocket-eg.vercel.app) (Arabic: [/ar](https://my-pocket-eg.vercel.app/ar)) · [Releases](https://github.com/Mohamediibra7im/my-pocket/releases)

To install, open the APK on your Android phone and allow installing from your browser when asked. The app tells you when there's a new version (Settings → App updates, plus a notification).

## What it does

- **Setup in a minute.** On first run you choose the language, how your income comes in (a monthly salary on a set day, or income that varies), what goes to family and daily needs, and turn on bank messages.
- **Monthly split.** Fixed amounts are paid first (Family, Daily). The rest is shared out by percent (Personal, Savings, Buffer, Growth). You can rename, recolour, add or delete accounts; deleting one merges it into another (Personal into Daily, say). Extra income such as raises, freelance work or gifts has its own split. You choose which accounts are in each.
- **Bank and wallet messages.** It reads SMS from banks and wallets (NBE, Banque Misr, CIB, QNB, InstaPay, Vodafone Cash, Fawry, Telda and more), in Arabic or English, and shows a notification for each one, even with the app closed. Some banks (Telda, for card payments) announce a payment only in their own app: turn on **Bank app notifications** in Settings to read those too, from the apps of the banks your cards are named after and no others. A payment announced both ways counts once. Mark one account as **main** (Settings → Accounts) and clear payments are recorded right away; unclear ones and money coming in wait in **Review**. Each card or wallet can pay from one account or several (Settings → Cards & wallets). You can also paste a message, or add spending by hand.
- **Subscriptions.** Renewals and free trials, each paid from the account you choose, with a pot that saves for them. A payment your bank already texted about counts once.
- **Debts, goals, expected money and transfers** between accounts.
- **Monthly PDF report**, **backup and restore** to a file, **fingerprint lock**, **home-screen widgets** and **reminders** (salary day, sending to family, moving to savings, renewals and debts).
- **Arabic and English.** Switch in **Settings → Language & look**. The app restarts so the layout flips to right-to-left. Arabic uses Readex Pro, the Arabic companion of the app's Latin font Lexend.
- **Light and dark.** Auto (follows the phone), Light or Dark, in the same place.

## Run it

```bash
npm install
```

```bash
npx expo start
```

SMS reading and widgets use native code, so they need a development build rather than Expo Go:

```bash
npx expo run:android
```

On a phone with Samsung Dual Messenger (or any second Android user), install only for the main user, or Android makes a second copy of the app:

```bash
adb install --user 0 app.apk
```

## Build and release

Builds run on EAS ([`eas.json`](eas.json)).

```bash
npx eas-cli@latest build --platform android --profile preview
```

The `preview` profile makes an installable APK (arm64). To release it:

1. Copy the APK to `website/public/my-pocket.apk`.
2. Put the build's runtime version (from `npx eas-cli@latest build:view <id>`) in `website/public/version.json`. Installed apps compare it with their own and offer the new APK.
3. Commit and push: Vercel deploys the site from `website/`.
4. Optionally attach the APK to a GitHub release (`gh release create vX.Y.Z website/public/my-pocket.apk`).

Code-only changes can ship as over-the-air updates:

```bash
npx eas-cli@latest update --channel preview
```

The runtime version uses the `fingerprint` policy. Any native change (a new native package, `app.json` plugins, fonts in the widget list, `userInterfaceStyle`) needs a new build; an OTA update won't reach it.

## Checks

```bash
npx tsc --noEmit
```

```bash
npx expo lint
```

```bash
npm test
```

## How it's put together

| Path | What's there |
| --- | --- |
| `src/app/` | Screens (Expo Router). `(tabs)/` is Home, Activity, Subscriptions, Settings. `welcome.tsx` is the first-run setup. |
| `src/components/` | Shared UI: cards, pickers, donut, tab bar, motion. |
| `src/core/` | Plain logic with tests: budget split, SMS parser, cycles, reminders, reports, backups. No React. |
| `src/db/` | SQLite schema and queries (`expo-sqlite`), small settings in the key-value store, SMS sync, notifications, widgets. |
| `src/i18n/` | `lang.ts` (current language, `defineStrings`, right-to-left switch) and `common.ts` (shared words, plurals, currency). |
| `src/theme.ts` | Dark and light palettes, `useTheme()`, fonts per language. |
| `src/widgets/` | Android home-screen widgets. |
| `modules/sms-reader/` | Local Expo module (Kotlin) that reads the SMS inbox and bank apps' notifications, and wakes the app when one arrives. |
| `website/` | The Next.js site (English at `/`, Arabic at `/ar`), privacy policy, the APK and `version.json`. See [website/README.md](website/README.md). |

**Money** is stored in piasters (whole numbers), so sums never drift. A balance is never stored: it is summed from transactions.

**Strings** live next to the code that shows them. Each screen starts with:

```ts
const s = defineStrings({
  en: { title: 'Debts' },
  ar: { title: 'الديون' },
});
```

The Arabic object must have exactly the English shape, so a missing translation is a type error. Tests run in English.

## Privacy

Everything stays on the phone: the SQLite database, settings and backups (files you save yourself). SMS and bank apps' notifications are read on the device only to find payments; other apps' notifications are dropped unread. The app has no analytics and no server. Policy: `/privacy` on the website.

## Credits

Made by [Mohamed Ibrahim](https://www.mohamediibrahim.dev/).
