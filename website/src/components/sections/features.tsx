"use client";

import { Archive, ArrowLeftRight, Bell, CalendarClock, FileText, Fingerprint, Languages, LayoutGrid, SunMoon, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { SubsScreen } from "@/components/mock/subs-screen";
import { Bar } from "@/components/motion/bar";
import { CountUp } from "@/components/motion/count-up";
import { Reveal, RevealText } from "@/components/motion/reveal";
import { currency } from "@/lib/format";
import { cn } from "@/lib/utils";

const icons: Record<string, LucideIcon> = {
  "arrow-left-right": ArrowLeftRight,
  "calendar-clock": CalendarClock,
  "file-text": FileText,
  archive: Archive,
  fingerprint: Fingerprint,
  "layout-grid": LayoutGrid,
  bell: Bell,
  languages: Languages,
  "sun-moon": SunMoon,
};
const ease = [0.22, 1, 0.36, 1] as const;

function Tile({ className, children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) {
  return (
    <Reveal delay={delay} className={cn("group relative overflow-hidden rounded-3xl border border-border bg-card p-6 sm:p-8", className)}>
      {children}
    </Reveal>
  );
}

export function Features() {
  const t = useTranslations("features");
  const locale = useLocale();
  const list = t.raw("list") as { icon: string; title: string; body: string }[];

  return (
    <section id="features" className="mx-auto max-w-6xl px-4 py-24 sm:px-6 md:py-32">
      <div className="max-w-2xl">
        <RevealText text={t("title")} className="text-[clamp(2.1rem,5vw,3.5rem)] leading-[1.06] font-semibold tracking-[-0.03em] rtl:leading-[1.2] rtl:tracking-normal" />
        <Reveal delay={0.15}>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{t("lead")}</p>
        </Reveal>
      </div>

      <div className="mt-14 grid gap-4 lg:grid-cols-3 lg:grid-rows-[auto_auto]">
        {/* Weekly money */}
        <Tile className="lg:col-span-2">
          <div className="grid gap-8 sm:grid-cols-2 sm:items-end">
            <div>
              <h3 className="text-xl font-semibold tracking-tight">{t("weekly.title")}</h3>
              <p className="mt-2 max-w-sm leading-relaxed text-muted-foreground">{t("weekly.body")}</p>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">{t("weekly.label")}</div>
              <div className="mt-1 text-5xl font-semibold tracking-tight">
                <CountUp to={1240} /> <span className="text-lg font-normal text-muted-foreground">{currency(locale)}</span>
              </div>
              <div className="mt-4 flex gap-1.5" aria-hidden>
                {[1, 0.42, 0, 0].map((fill, i) => (
                  <Bar key={i} value={fill} className="h-2 flex-1" fillClassName="bg-personal" delay={0.3 + i * 0.5} duration={0.6} />
                ))}
              </div>
              <div className="mt-2 text-xs text-muted-foreground">{t("weekly.line")}</div>
            </div>
          </div>
        </Tile>

        {/* Subscriptions */}
        <Tile className="lg:row-span-2" delay={0.1}>
          <h3 className="text-xl font-semibold tracking-tight">{t("subs.title")}</h3>
          <p className="mt-2 leading-relaxed text-muted-foreground">{t("subs.body")}</p>
          <div className="mt-6 rounded-2xl bg-background p-3">
            <SubsScreen compact />
          </div>
        </Tile>

        {/* Debts */}
        <Tile delay={0.05}>
          <h3 className="text-xl font-semibold tracking-tight">{t("debts.title")}</h3>
          <p className="mt-2 leading-relaxed text-muted-foreground">{t("debts.body")}</p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-background p-4">
              <div className="text-xs text-muted-foreground">{t("debts.owe")}</div>
              <div className="mt-1 text-2xl font-semibold text-buffer">
                <CountUp to={750} />
              </div>
            </div>
            <div className="rounded-2xl bg-background p-4">
              <div className="text-xs text-muted-foreground">{t("debts.owed")}</div>
              <div className="mt-1 text-2xl font-semibold text-savings">
                <CountUp to={1200} />
              </div>
            </div>
          </div>
        </Tile>

        {/* Goals */}
        <Tile delay={0.1}>
          <h3 className="text-xl font-semibold tracking-tight">{t("goals.title")}</h3>
          <p className="mt-2 leading-relaxed text-muted-foreground">{t("goals.body")}</p>
          <div className="mt-6 rounded-2xl bg-background p-4">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium">{t("goals.name")}</span>
              <span className="text-muted-foreground tabular-nums">
                <CountUp to={6400} /> {t("goals.of")} 10,000
              </span>
            </div>
            <Bar value={0.64} className="mt-3 h-2.5 rounded-[4px]" fillClassName="bg-savings" duration={1.4} />
          </div>
        </Tile>
      </div>

      <ul className="mt-16 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((f, i) => {
          const Icon = icons[f.icon];
          return (
            <motion.li
              key={f.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-8% 0px" }}
              transition={{ delay: (i % 3) * 0.08, duration: 0.6, ease }}
              className="group flex gap-4 border-t border-border py-6"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-foreground ring-1 ring-border transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105">
                <Icon className="size-[18px]" />
              </span>
              <div>
                <h3 className="font-medium">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </div>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}
