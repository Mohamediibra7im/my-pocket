"use client";

import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { CountUp } from "@/components/motion/count-up";
import { Reveal, RevealText } from "@/components/motion/reveal";
import { SAMPLE, accountBg, accountText } from "@/components/site/split-bar";
import { currency } from "@/lib/format";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

/** Payday: one salary bar breaks into the six accounts. The site's signature moment. */
export function Split() {
  const t = useTranslations("split");
  const names = useTranslations("accounts");
  const locale = useLocale();
  const shareBase = SAMPLE.salary - SAMPLE.parts.filter((p) => p.kind === "fixed").reduce((s, p) => s + p.amount, 0);

  return (
    <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6 md:py-32">
      <div className="max-w-2xl">
        <RevealText text={t("title")} className="text-[clamp(2.1rem,5vw,3.5rem)] leading-[1.06] font-semibold tracking-[-0.03em] rtl:leading-[1.2] rtl:tracking-normal" />
        <Reveal delay={0.15}>
          <p className="mt-5 text-lg leading-relaxed text-pretty text-muted-foreground">{t("lead")}</p>
        </Reveal>
      </div>

      <motion.div
        className="mt-14"
        initial="hidden"
        whileInView="shown"
        viewport={{ once: true, margin: "-20% 0px" }}
      >
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <span className="text-sm text-muted-foreground">{t("salary")}</span>
          <span className="text-2xl font-semibold tracking-tight sm:text-3xl">
            <CountUp to={SAMPLE.salary} duration={1} /> <span className="text-base font-normal text-muted-foreground">{currency(locale)}</span>
          </span>
        </div>

        {/* The salary as one bar that splits: the parts pour in one after another. */}
        <div className="relative h-16 sm:h-20">
          <motion.div
            className="absolute inset-0 rounded-xl bg-foreground"
            variants={{ hidden: { opacity: 1 }, shown: { opacity: 0, transition: { delay: 1.1, duration: 0.4 } } }}
          />
          <motion.div
            className="absolute inset-0 flex"
            variants={{ hidden: { gap: "0px" }, shown: { gap: "6px", transition: { delay: 1.1, duration: 0.6, ease } } }}
          >
            {SAMPLE.parts.map((p, i) => (
              <motion.div
                key={p.key}
                className={cn("h-full rounded-lg first:rounded-s-xl last:rounded-e-xl", accountBg[p.key])}
                style={{ flexGrow: p.amount, flexBasis: 0 }}
                variants={{
                  hidden: { opacity: 0, scaleY: 0.6 },
                  shown: { opacity: 1, scaleY: 1, transition: { delay: 1 + i * 0.09, type: "spring", stiffness: 260, damping: 18 } },
                }}
                whileHover={{ y: -4 }}
              />
            ))}
          </motion.div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-6">
          {SAMPLE.parts.map((p, i) => (
            <motion.div
              key={p.key}
              variants={{ hidden: { opacity: 0, y: 14 }, shown: { opacity: 1, y: 0, transition: { delay: 1.35 + i * 0.08, duration: 0.6, ease } } }}
              className="border-s-2 ps-3"
              style={{ borderColor: `var(--${p.key})` }}
            >
              <div className={cn("text-sm font-medium", accountText[p.key])}>{names(p.key)}</div>
              <div className="mt-1 text-xl font-semibold tracking-tight">
                <CountUp to={p.amount} delay={1.4 + i * 0.08} />
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {p.kind === "fixed" ? t("fixed") : `${t("share")} ${Math.round((p.amount / shareBase) * 100)}%`}
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>

      <Reveal>
        <p className="mt-14 max-w-2xl border-t border-border pt-6 text-[15px] leading-relaxed text-muted-foreground">{t("note")}</p>
      </Reveal>
    </section>
  );
}
