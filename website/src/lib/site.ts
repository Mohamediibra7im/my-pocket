import type { Metadata } from "next";
import { routing, type Locale } from "@/i18n/routing";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://my-pocket-eg.vercel.app").replace(/\/$/, "");

/** The APK is dropped into public/ at release time; this link never changes. */
export const APK_URL = "/my-pocket.apk";

/** The public source code, linked where people decide whether to trust the APK. */
export const REPO_URL = "https://github.com/Mohamediibra7im/my-pocket";

export const ogLocale = (locale: Locale) => (locale === "ar" ? "ar_AR" : "en_US");

/** "/ar/privacy" or "/privacy" (English has no prefix). `path` is "" for the home page or "/privacy". */
export const localePath = (locale: Locale, path = "") =>
  locale === routing.defaultLocale ? path || "/" : `/${locale}${path}`;

export function languageAlternates(path = "") {
  return {
    ...Object.fromEntries(routing.locales.map((l) => [l, `${SITE_URL}${localePath(l, path)}`])),
    "x-default": `${SITE_URL}${localePath(routing.defaultLocale, path)}`,
  };
}

/** Everything a page needs for search and sharing, so each page sets it in one call. */
export function pageMetadata({
  locale,
  path = "",
  title,
  description,
  absoluteTitle = false,
  siteName,
}: {
  locale: Locale;
  path?: string;
  title: string;
  description: string;
  absoluteTitle?: boolean;
  siteName: string;
}): Metadata {
  const url = `${SITE_URL}${localePath(locale, path)}`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url, languages: languageAlternates(path) },
    openGraph: {
      type: "website",
      url,
      siteName,
      title,
      description,
      locale: ogLocale(locale),
      alternateLocale: routing.locales.filter((l) => l !== locale).map(ogLocale),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** Who made the app: credited in the footer, the metadata and the structured data. */
export const AUTHOR = { name: "Mohamed Ibrahim", url: "https://www.mohamediibrahim.dev/" };
