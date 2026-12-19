import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { APK_URL } from "@/lib/site";
import { Credit } from "./credit";
import { Logo } from "./logo";
import { SplitBar } from "./split-bar";

export async function Footer() {
  const t = await getTranslations("footer");
  const name = (await getTranslations("meta"))("siteName");
  return (
    <footer className="border-t border-border/70">
      <div className="mx-auto max-w-6xl px-4 pt-14 pb-10 sm:px-6">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm space-y-4">
            <div className="flex items-center gap-2.5 font-semibold">
              <Logo size={36} />
              <span>{name}</span>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">{t("tagline")}</p>
          </div>
          <nav className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
            <Link href="/privacy" className="text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">
              {t("privacy")}
            </Link>
            <a href={APK_URL} download className="text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">
              {t("download")}
            </a>
          </nav>
        </div>
        <SplitBar className="mt-12 h-1.5" />
        <div className="mt-5 flex flex-wrap justify-between gap-3 text-xs text-muted-foreground">
          <span dir="ltr">{t("rights")}</span>
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <Credit />
          </span>
        </div>
      </div>
    </footer>
  );
}
