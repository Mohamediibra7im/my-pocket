import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Logo } from "@/components/site/logo";
import { SplitBar } from "@/components/site/split-bar";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  const t = useTranslations("notFound");
  const meta = useTranslations("meta");
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center px-4 py-28 text-center sm:py-36">
      <title>{`${meta("notFoundTitle")} | ${meta("siteName")}`}</title>
      <Logo size={76} intro />
      <p className="mt-8 text-7xl font-semibold tracking-tight text-muted-foreground/40 tabular-nums">404</p>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{t("title")}</h1>
      <p className="mt-3 text-muted-foreground">{t("body")}</p>
      <SplitBar className="mt-8 h-1.5 w-48" />
      <Link href="/" className={cn(buttonVariants({ size: "lg" }), "mt-10 h-11 rounded-xl px-5 text-[15px]")}>
        {t("home")}
      </Link>
    </section>
  );
}
