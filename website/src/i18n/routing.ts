import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["ar", "en"],
  defaultLocale: "en",
  // English lives at "/" itself (no redirect, so link previews read its tags); Arabic at "/ar".
  localePrefix: "as-needed",
  // No cookie, so the site sets none.
  localeDetection: false,
  localeCookie: false,
});

export type Locale = (typeof routing.locales)[number];
