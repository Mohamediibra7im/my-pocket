import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["ar", "en"],
  defaultLocale: "en",
  // "/" always opens English; no cookie, so the site sets none.
  localeDetection: false,
  localeCookie: false,
});

export type Locale = (typeof routing.locales)[number];
