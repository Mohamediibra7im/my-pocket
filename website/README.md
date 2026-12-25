# My Pocket website (محفظتي)

The marketing site and privacy policy for the My Pocket Android app, and where people download the APK.

Live: https://my-pocket-eg.vercel.app (English at `/`, Arabic at `/ar`).

## Stack

- Next.js (App Router), TypeScript, Tailwind CSS v4
- shadcn/ui components on Base UI, lucide-react icons
- motion for animation (respects reduced motion)
- next-intl for Arabic and English, next-themes for light, dark and system
- Readex Pro font (Lexend's Arabic companion, the app's font)
- SEO: per-locale metadata with hreflang, sitemap, robots, JSON-LD, and OG/Twitter images drawn with `next/og`

## Scripts

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run lint
```

```bash
npm run build
```

Text lives in `messages/ar.json` and `messages/en.json`. Site URL and author are in `src/lib/site.ts`. `NEXT_PUBLIC_SITE_URL` overrides the URL.

## Releasing a new APK

The app's Settings → App updates, and a background check about twice a day, read `public/version.json`. When its `runtimeVersion` differs from the installed app's and its `versionCode` is higher, the app tells the user a new version is out and links to the APK.

1. Build it from the app folder: `npx eas-cli@latest build --platform android --profile preview`.
2. Download the APK to `public/my-pocket.apk` (it's committed, so every deploy serves it).
3. Set `runtimeVersion` and `versionCode` in `public/version.json` to the build's (shown by `npx eas-cli@latest build:view <id>`).
4. Commit and push to `main`: Vercel builds and deploys the site.

Code-only changes don't need a new APK: publish them with `npx eas-cli@latest update --channel preview` from the app folder.

## Deploy

The Vercel project `my-pocket` is connected to the GitHub repo with Root Directory `website`, so every push to `main` deploys to https://my-pocket-eg.vercel.app.
