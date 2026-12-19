"use client";

import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Bar } from "@/components/motion/bar";
import { currency, egp } from "@/lib/format";
import { cn } from "@/lib/utils";

type Item = { name: string; price: string; cycle: "month" | "year" | "trial"; when: string };

const tiles = ["bg-daily", "bg-growth", "bg-savings", "bg-family"];

/** The app's Subscriptions tab: the pot that saves for renewals, and what's coming. */
export function SubsScreen({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("subsMock");
  const locale = useLocale();
  const items = t.raw("items") as Item[];
  return (
    <div className={cn("flex flex-col gap-3", compact ? "" : "px-4 pt-3 pb-4")}>
      {!compact && <div className="text-[19px] font-semibold tracking-tight">{t("title")}</div>}
      <div className="rounded-2xl border border-border bg-card p-3">
        <div className="flex items-baseline justify-between text-[11px]">
          <span className="text-muted-foreground">{t("pot")}</span>
          <span className="tabular-nums">
            300 <span className="text-muted-foreground">{t("saved")}</span> 395 {currency(locale)}
          </span>
        </div>
        <Bar value={300 / 395} className="mt-2 h-1.5" fillClassName="bg-personal" />
      </div>
      <div className="rounded-2xl border border-border bg-card px-3 py-1">
        {items.map((s, i) => (
          <motion.div
            key={s.name}
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.4 + i * 0.09, duration: 0.5 }}
            className="flex items-center gap-2.5 border-border py-2.5 not-last:border-b"
          >
            <span className={cn("grid size-7 place-items-center rounded-lg text-[12px] font-semibold text-background", tiles[i % tiles.length])} dir="ltr">
              {s.name[0]}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px]">
                {s.name}
              </div>
              {s.cycle === "trial" ? (
                <div className="text-[10px] text-buffer">{t("trial")}</div>
              ) : (
                <div className="text-[10px] text-muted-foreground">
                  {t("renews")} {s.when}
                </div>
              )}
            </div>
            {s.cycle !== "trial" && (
              <span className="text-[11.5px] tabular-nums">
                {egp(Number(s.price))} <span className="text-muted-foreground">{t(s.cycle)}</span>
              </span>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}
