import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { DownloadButton } from "./download-button";
import { LocaleSwitch } from "./locale-switch";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

export async function Header() {
  const t = await getTranslations("nav");
  const name = (await getTranslations("meta"))("siteName");
  const links = [
    { href: "/#features", label: t("features") },
    { href: "/#privacy", label: t("privacy") },
    { href: "/#faq", label: t("faq") },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <a
        href="#main"
        className="sr-only rounded-lg bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:absolute focus:start-4 focus:top-3"
      >
        {t("skip")}
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Link href="/" aria-label={t("home")} className="-ms-1 flex items-center gap-2.5 rounded-lg p-1 font-semibold tracking-tight">
          <Logo size={34} />
          <span className="text-[17px]">{name}</span>
        </Link>
        <nav className="ms-6 hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <LocaleSwitch />
          <ThemeToggle />
          <DownloadButton size="sm" label={t("download")} className="ms-2 hidden sm:inline-flex" />
        </div>
      </div>
    </header>
  );
}
