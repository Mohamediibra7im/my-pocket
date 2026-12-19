import type { Metadata } from "next";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { RevealText } from "@/components/motion/reveal";
import { SplitBar } from "@/components/site/split-bar";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { AUTHOR, pageMetadata } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "meta" });
  return pageMetadata({ locale, path: "/privacy", title: t("privacyTitle"), description: t("privacyDescription"), siteName: t("siteName") });
}

export default async function Privacy({ params }: PageProps<"/[locale]/privacy">) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "privacyPage" });
  const sections = t.raw("sections") as { title: string; body: string[] }[];
  const Back = locale === "ar" ? ArrowRight : ArrowLeft;

  return (
    <article className="mx-auto max-w-3xl px-4 pt-14 pb-24 sm:px-6 md:pt-20">
      <Link href="/" className="group inline-flex items-center gap-2 rounded-lg text-sm text-muted-foreground transition-colors hover:text-foreground">
        <Back className="size-4 transition-transform group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5" />
        {t("back")}
      </Link>
      <RevealText as="h1" immediate text={t("title")} className="mt-8 text-[clamp(2.5rem,7vw,4.25rem)] leading-[1.04] font-semibold tracking-[-0.035em] rtl:leading-[1.2] rtl:tracking-normal" />
      <p className="mt-4 text-sm text-muted-foreground">
        <time dateTime="2026-12-19">{t("updated")}</time>
      </p>
      <SplitBar className="mt-8 h-1.5 max-w-xs" />
      <p className="mt-10 text-lg leading-relaxed text-pretty">{t("intro")}</p>
      <div className="mt-12 space-y-12">
        {sections.map((s) => (
          <section key={s.title}>
              <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
              <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground">
                {s.body.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
          </section>
        ))}
        <section>
          <h2 className="text-xl font-semibold tracking-tight">{t("contactTitle")}</h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">
            {t.rich("contact", {
              link: (chunks) => (
                <a href={AUTHOR.url} target="_blank" rel="noopener" className="font-medium text-foreground underline underline-offset-4 decoration-foreground/30 transition-colors hover:decoration-foreground">
                  {chunks}
                </a>
              ),
            })}
          </p>
        </section>
      </div>
    </article>
  );
}
