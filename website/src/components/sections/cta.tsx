"use client";

import { Info } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { RevealText } from "@/components/motion/reveal";
import { DownloadButton } from "@/components/site/download-button";
import { InstallGuideButton } from "@/components/site/install-guide";
import { Logo } from "@/components/site/logo";
import { SAMPLE, accountBg } from "@/components/site/split-bar";
import { cn } from "@/lib/utils";

export function Cta() {
  const t = useTranslations("cta");
  const d = useTranslations("download");
  return (
    <section className="mx-auto max-w-6xl px-4 py-24 text-center sm:px-6 md:py-32">
      <div className="mx-auto mb-8 flex justify-center">
        <Logo size={72} intro="view" />
      </div>
      <RevealText text={t("title")} className="mx-auto max-w-3xl text-[clamp(2.4rem,6.5vw,4.75rem)] leading-[1.02] font-semibold tracking-[-0.035em] text-balance rtl:leading-[1.2] rtl:tracking-normal" />
      <p className="mt-5 text-lg text-muted-foreground">{t("lead")}</p>
      <motion.div
        className="mx-auto mt-10 flex h-2 max-w-md gap-1"
        initial="hidden"
        whileInView="shown"
        viewport={{ once: true }}
        aria-hidden
      >
        {SAMPLE.parts.map((p, i) => (
          <motion.span
            key={p.key}
            className={cn("rounded-[3px]", accountBg[p.key])}
            style={{ flexGrow: p.amount }}
            variants={{ hidden: { scaleY: 0, opacity: 0 }, shown: { scaleY: 1, opacity: 1, transition: { delay: 0.2 + i * 0.07, type: "spring", stiffness: 300, damping: 15 } } }}
          />
        ))}
      </motion.div>
      <div className="mt-10 flex flex-col items-center gap-4">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <DownloadButton />
          <InstallGuideButton />
        </div>
        <p className="flex max-w-md items-start gap-2 text-start text-[13px] leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          {d("steps")}
        </p>
      </div>
    </section>
  );
}
