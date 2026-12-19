"use client";

import { Info } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { HomeScreen } from "@/components/mock/home-screen";
import { Phone } from "@/components/mock/phone";
import { RevealText } from "@/components/motion/reveal";
import { DownloadButton } from "@/components/site/download-button";
import { InstallGuideButton } from "@/components/site/install-guide";
import { Logo } from "@/components/site/logo";
import { SAMPLE } from "@/components/site/split-bar";

const ease = [0.22, 1, 0.36, 1] as const;
// The fan keeps the app's bright account colours in both themes: on paper they read as cards, not ink.
const fan = { family: "#7B9BD1", daily: "#E8825A", personal: "#C795BF", growth: "#5DB5AE", savings: "#7CBE8E", buffer: "#EBB84A" };

export function Hero() {
  const t = useTranslations("hero");
  const d = useTranslations("download");
  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 pt-10 pb-20 sm:px-6 md:pt-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-8 lg:pt-20 lg:pb-28">
        <div className="relative z-10">
          <Logo size={68} intro idle className="mb-8" />
          <RevealText
            as="h1"
            immediate
            delay={0.35}
            text={t("title")}
            className="text-[clamp(2.9rem,8vw,5.6rem)] leading-[1.02] font-semibold tracking-[-0.035em] text-balance rtl:leading-[1.15] rtl:tracking-normal"
          />
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.8, ease }}
            className="mt-6 max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground sm:text-xl"
          >
            {t("lead")}
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 1, ease }}
            className="mt-9 flex flex-col items-start gap-4"
          >
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <DownloadButton />
              <InstallGuideButton />
            </div>
            <span className="text-sm text-muted-foreground">{d("meta")}</span>
            <p className="flex max-w-md items-start gap-2 text-[13px] leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" />
              {d("steps")}
            </p>
          </motion.div>
        </div>

        <div className="relative mx-auto">
          {/* The salary's six colours, fanned behind the phone. */}
          <div aria-hidden className="absolute inset-x-0 top-0 bottom-[14%] -z-0 flex justify-center">
            {SAMPLE.parts.map((p, i) => (
              <motion.span
                key={p.key}
                className="absolute bottom-0 h-[92%] w-[50%] rounded-[2.25rem] opacity-90 dark:opacity-75"
                initial={{ rotate: 0, opacity: 0, scale: 0.85 }}
                animate={{ rotate: (i - 2.5) * 9, opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 70, damping: 14, delay: 0.5 + i * 0.06 }}
                style={{ transformOrigin: "50% 100%", background: fan[p.key] }}
              />
            ))}
          </div>
          <motion.div
            initial={{ y: 60, opacity: 0, rotate: 3 }}
            animate={{ y: 0, opacity: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 60, damping: 16, delay: 0.25 }}
            className="relative"
          >
            <Phone tab={0}>
              <HomeScreen delay={0.9} />
            </Phone>
            <SmsToast />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

/** A bank message dropping in over the phone, the way it arrives on Android. */
function SmsToast() {
  const t = useTranslations("hero");
  return (
    <motion.div
      initial={{ y: -24, opacity: 0, scale: 0.96 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 22, delay: 2.4 }}
      className="absolute inset-x-[-18px] top-12 z-10 rounded-2xl border border-border bg-card/95 p-3 shadow-[0_18px_40px_-18px_rgb(20_14_8/0.5)] backdrop-blur sm:inset-x-[-34px]"
    >
      <div className="mb-1 flex items-center gap-2 text-[11px] text-muted-foreground">
        <span className="grid size-5 place-items-center rounded-md bg-family text-[8px] font-bold text-background">SMS</span>
        <span className="font-medium text-foreground">{t("smsFrom")}</span>
        <span className="ms-auto">{t("smsNow")}</span>
      </div>
      <p className="line-clamp-2 text-[12.5px] leading-snug">{t("smsText")}</p>
    </motion.div>
  );
}
