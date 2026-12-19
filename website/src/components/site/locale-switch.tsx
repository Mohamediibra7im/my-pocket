"use client";

import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** One tap to the other language, same page. */
export function LocaleSwitch() {
  const t = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const other = locale === "ar" ? "en" : "ar";
  return (
    <Link
      href={pathname}
      locale={other}
      hrefLang={other}
      aria-label={t("languageLabel")}
      className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "gap-2 px-3 text-sm")}
      lang={other}
    >
      <Languages className="size-4" />
      {t("language")}
    </Link>
  );
}
