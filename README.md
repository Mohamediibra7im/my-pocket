# My Pocket

**Every pound has a place.** (In Arabic: **محفظتي**.) A budgeting app that splits your income into accounts, reads your bank and wallet SMS to record spending, and keeps everything on your phone.

Android app built with Expo. Arabic and English, light and dark. No account, no server, no tracking.

Website: [`website/`](website/) (Next.js, deployed on Vercel). The APK is downloaded from there.

## What it does

- **Setup in a minute.** On first run you choose the language, how your income comes in (a monthly salary on a set day, or income that varies), what goes to family and daily needs, and turn on bank messages.
- **Monthly split.** Fixed amounts are paid first (Family, Daily). The rest is shared out by percent (Personal, Savings, Buffer, Growth). You can rename, recolour, add or delete accounts. Extra income such as raises, freelance work or gifts has its own split.
- **Bank and wallet messages.** It reads SMS from banks and wallets (NBE, Banque Misr, CIB, QNB, InstaPay, Vodafone Cash, Fawry, Telda and more), in Arabic or English, and records each spend in the right account. Anything unclear waits in **Review**. You can also paste a message, or add spending by hand.
- **This week.** Your personal money spread over the weeks of the month, so you know what you can spend now.
- **Subscriptions.** Renewals and free trials, with a pot that saves for them.
- **Debts, goals, expected money and transfers** between accounts.
- **Monthly PDF report**, **backup and restore** to a file, **fingerprint lock**, **home-screen widgets** and **reminders** (salary day, sending to family, moving to savings, month-end leftovers, renewals and debts).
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

The `preview` profile makes an installable APK (arm64). To release it, copy the APK into `website/public/my-pocket.apk` and redeploy the site.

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
| `modules/sms-reader/` | Local Expo module (Kotlin) that reads the SMS inbox. |
| `website/` | The Next.js marketing site and privacy policy. |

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

Everything stays on the phone: the SQLite database, settings and backups (files you save yourself). SMS are read on the device only to find bank and wallet messages. The app has no analytics and no server. Policy: `/privacy` on the website.

## Credits

Made by [Mohamed Ibrahim](https://www.mohamediibrahim.dev/).
