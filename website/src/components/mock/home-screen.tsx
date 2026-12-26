"use client";

import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { ACCOUNTS } from "@/components/site/split-bar";
import { currency, egp } from "@/lib/format";
import { Donut } from "./donut";

/** What's left in each account in the sample month. */
export const LEFT = { family: 1500, daily: 4250, personal: 2180, growth: 2000, savings: 3000, buffer: 2000 } as const;

/** The app's Home: the month's donut and the accounts. */
export function HomeScreen({ delay = 0.6 }: { delay?: number }) {
  const t = useTranslations("homeMock");
  const names = useTranslations("accounts");
  const locale = useLocale();
  const parts = ACCOUNTS.map((key) => ({ key, value: LEFT[key], label: names(key), color: `var(--${key})` }));

  return (
    <div className="flex flex-col gap-3 px-4 pt-3 pb-4">
      <div>
        <div className="text-[19px] font-semibold tracking-tight">
          {t("title")}
        </div>
        <div className="text-[11px] text-muted-foreground">{t("date")}</div>
      </div>
      <Donut parts={parts} title={t("leftMonth")} size={196} stroke={20} delay={delay} />
      <div className="rounded-2xl border border-border bg-card px-3 py-1">
        {ACCOUNTS.slice(0, 5).map((key, i) => (
          <motion.div
            key={key}
            initial={{ opacity: 0, x: locale === "ar" ? 10 : -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: delay + 0.9 + i * 0.08 }}
            className="flex items-center gap-2.5 border-border py-2 not-last:border-b"
          >
            <span className="size-2.5 rounded-[3px]" style={{ background: `var(--${key})` }} />
            <span className="flex-1 text-[12px]">{names(key)}</span>
            <span className="text-[12px] tabular-nums">
              {egp(LEFT[key])} <span className="text-muted-foreground">{currency(locale)}</span>
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
