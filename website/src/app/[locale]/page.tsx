import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Banks } from "@/components/sections/banks";
import { Cta } from "@/components/sections/cta";
import { Faq } from "@/components/sections/faq";
import { Features } from "@/components/sections/features";
import { Hero } from "@/components/sections/hero";
import { PrivacyBand } from "@/components/sections/privacy-band";
import { SmsDemo } from "@/components/sections/sms-demo";
import { Split } from "@/components/sections/split";
import { Steps } from "@/components/sections/steps";
import type { Locale } from "@/i18n/routing";
import { JsonLd } from "@/lib/json-ld";
import { APK_URL, AUTHOR, SITE_URL, localePath, pageMetadata } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata({ locale, title: t("title"), description: t("description"), absoluteTitle: true, siteName: t("siteName") });
}

export default async function Home({ params }: PageProps<"/[locale]">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "meta" });
  const faq = await getTranslations({ locale, namespace: "faq" });
  const url = `${SITE_URL}${localePath(locale)}`;
  const alternate = locale === "ar" ? "My Pocket" : "محفظتي";

  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#org`,
        name: t("siteName"),
        alternateName: alternate,
        url: SITE_URL,
        logo: `${SITE_URL}/icon-512.png`,
        founder: { "@id": `${AUTHOR.url}#person` },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: t("siteName"),
        alternateName: alternate,
        url: SITE_URL,
        inLanguage: ["ar", "en"],
        publisher: { "@id": `${SITE_URL}/#org` },
      },
      {
        "@type": "SoftwareApplication",
        name: t("siteName"),
        alternateName: alternate,
        url,
        description: t("description"),
        operatingSystem: "Android",
        applicationCategory: "FinanceApplication",
        inLanguage: locale,
        downloadUrl: `${SITE_URL}${APK_URL}`,
        image: `${SITE_URL}/icon-512.png`,
        offers: { "@type": "Offer", price: "0", priceCurrency: "EGP" },
        publisher: { "@id": `${SITE_URL}/#org` },
        author: { "@id": `${AUTHOR.url}#person` },
        creator: { "@id": `${AUTHOR.url}#person` },
      },
      {
        "@type": "Person",
        "@id": `${AUTHOR.url}#person`,
        name: AUTHOR.name,
        alternateName: "محمد إبراهيم",
        url: AUTHOR.url,
      },
      {
        "@type": "FAQPage",
        inLanguage: locale,
        mainEntity: (faq.raw("items") as { q: string; a: string }[]).map((it) => ({
          "@type": "Question",
          name: it.q,
          acceptedAnswer: { "@type": "Answer", text: it.a },
        })),
      },
    ],
  };

  return (
    <>
      <JsonLd data={data} />
      <Hero />
      <Split />
      <SmsDemo />
      <Steps />
      <Features />
      <Banks />
      <PrivacyBand />
      <Faq />
      <Cta />
    </>
  );
}
