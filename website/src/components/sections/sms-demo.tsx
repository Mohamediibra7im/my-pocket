"use client";

import { Car, ClipboardPaste, Coffee, Languages, ShoppingCart, UtensilsCrossed } from "lucide-react";
import { animate, AnimatePresence, LayoutGroup, motion, useInView, useReducedMotion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Phone } from "@/components/mock/phone";
import { Reveal, RevealText } from "@/components/motion/reveal";
import { currency, egp } from "@/lib/format";
import { cn } from "@/lib/utils";

const STEP_MS = [1900, 2100, 3600];
const BEFORE = 4435.5;
const AMOUNT = 185.5;

/**
 * A bank message arrives, its amount and place are picked out, and the amount flies into the Daily
 * account. Loops while on screen; with reduced motion it shows the finished state.
 */
export function SmsDemo() {
  const t = useTranslations("sms");
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-25% 0px" });
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const jumped = useRef(false);
  const shown = step;

  // Reduced motion: jump to the finished state and stay there. (Read after mount, so the server
  // HTML and the first client render agree.)
  useEffect(() => {
    if (reduce) {
      if (jumped.current) return;
      const id = setTimeout(() => {
        jumped.current = true;
        setStep(2);
      }, 0);
      return () => clearTimeout(id);
    }
    if (!inView) return;
    const id = setTimeout(() => setStep((s) => (s + 1) % 3), STEP_MS[step]);
    return () => clearTimeout(id);
  }, [inView, reduce, step]);

  const steps = [t("stepArrive"), t("stepRead"), t("stepLand")];

  return (
    <section className="relative border-y border-border/70 bg-card/60">
      <div ref={ref} className="mx-auto grid max-w-6xl items-center gap-14 px-4 py-24 sm:px-6 md:py-32 lg:grid-cols-2">
        <div>
          <RevealText text={t("title")} className="text-[clamp(2.1rem,5vw,3.5rem)] leading-[1.06] font-semibold tracking-[-0.03em] text-balance rtl:leading-[1.2] rtl:tracking-normal" />
          <Reveal delay={0.15}>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground">{t("lead")}</p>
          </Reveal>

          <ol className="mt-10 space-y-2" aria-label={t("title")}>
            {steps.map((label, i) => (
              <li key={label}>
                <button
                  type="button"
                  onClick={() => setStep(i)}
                  aria-current={shown === i ? "step" : undefined}
                  className={cn(
                    "relative flex w-full items-center gap-4 overflow-hidden rounded-xl border px-4 py-3.5 text-start transition-colors duration-300",
                    shown === i ? "border-border bg-background" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-lg text-sm font-semibold tabular-nums transition-colors duration-300",
                      shown >= i ? "bg-daily text-background" : "bg-raised",
                    )}
                  >
                    {i + 1}
                  </span>
                  <span className="font-medium">{label}</span>
                  {shown === i && (
                    <motion.span
                      key={`${i}-${step}`}
                      className="absolute inset-x-0 bottom-0 h-0.5 origin-[0%_50%] bg-daily rtl:origin-[100%_50%]"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: inView ? 1 : 0 }}
                      transition={{ duration: STEP_MS[i] / 1000, ease: "linear" }}
                    />
                  )}
                </button>
              </li>
            ))}
          </ol>

          <ul className="mt-8 space-y-3 text-sm text-muted-foreground">
            <li className="flex gap-3">
              <ClipboardPaste className="mt-0.5 size-4 shrink-0" />
              {t("paste")}
            </li>
            <li className="flex gap-3">
              <Languages className="mt-0.5 size-4 shrink-0" />
              {t("languages")}
            </li>
          </ul>
        </div>

        <div className="mx-auto">
          <Phone tab={1}>
            <Screen step={shown} />
          </Phone>
        </div>
      </div>
    </section>
  );
}

function Screen({ step }: { step: number }) {
  const t = useTranslations("sms");
  const names = useTranslations("accounts");
  const locale = useLocale();
  const message = t("message");
  const [before, after] = message.split(t("amount"));
  const place = "CARREFOUR MAADI";
  const [afterAmount, afterPlace] = after.split(place);
  const read = step >= 1;
  const landed = step >= 2;

  return (
    <LayoutGroup>
      <div className="flex h-full flex-col gap-3 px-4 pt-3">
        {/* The SMS, as Android shows it */}
        <AnimatePresence>
          <motion.div
            key="sms"
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 300, damping: 24 }}
            className="rounded-2xl border border-border bg-card p-3"
          >
            <div className="mb-1.5 flex items-center gap-2 text-[10.5px] text-muted-foreground">
              <span className="grid size-5 place-items-center rounded-md bg-family text-[8px] font-bold text-background">SMS</span>
              <span className="font-medium text-foreground">{t("sender")}</span>
            </div>
            <p className="text-[12px] leading-relaxed">
              {before}
              <Mark on={read} color="daily">
                {landed ? (
                  t("amount")
                ) : (
                  <motion.span layoutId="amount" className="inline-block">
                    {t("amount")}
                  </motion.span>
                )}
              </Mark>
              {afterAmount}
              <Mark on={read} color="family">
                <span dir="ltr">{place}</span>
              </Mark>
              {afterPlace}
            </p>
          </motion.div>
        </AnimatePresence>

        {/* The Daily account */}
        <div className="rounded-2xl border border-border bg-card p-3">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="size-2.5 rounded-[3px] bg-daily" />
            <span className="font-medium text-foreground">{names("daily")}</span>
            <span className="ms-auto">{t("left")}</span>
          </div>
          <div className="mt-1 text-[24px] font-semibold tracking-tight">
            <Ticker value={landed ? BEFORE - AMOUNT : BEFORE} /> <span className="text-[12px] font-normal text-muted-foreground">{currency(locale)}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-[3px] bg-raised">
            <motion.div
              className="h-full origin-[0%_50%] rounded-[3px] bg-daily rtl:origin-[100%_50%]"
              animate={{ scaleX: (landed ? BEFORE - AMOUNT : BEFORE) / 6000 }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: landed ? 0.5 : 0 }}
            />
          </div>
        </div>

        {/* Today's payments: the new one slides in on top */}
        <div className="rounded-2xl border border-border bg-card px-3 py-1">
          <AnimatePresence initial={false}>
            {landed && (
              <motion.div
                key="new"
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <Row icon={ShoppingCart} title={t("place")} sub={t("card")} highlight>
                  −<motion.span layoutId="amount" className="inline-block" transition={{ type: "spring", stiffness: 200, damping: 22 }}>
                    {t("amount")}
                  </motion.span>
                </Row>
              </motion.div>
            )}
          </AnimatePresence>
          <motion.div layout>
            <Row icon={UtensilsCrossed} title="Talabat" sub={t("card")}>
              −240
            </Row>
          </motion.div>
          <motion.div layout>
            <Row icon={Car} title="Uber" sub={t("card")}>
              −96
            </Row>
          </motion.div>
          <motion.div layout>
            <Row icon={Coffee} title="Cilantro" sub={t("card")}>
              −85
            </Row>
          </motion.div>
        </div>
      </div>
    </LayoutGroup>
  );
}

function Mark({ on, color, children }: { on: boolean; color: "daily" | "family"; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "rounded-[5px] px-0.5 transition-[background-color,color,box-shadow] duration-500",
        on && (color === "daily" ? "bg-daily/20 text-daily shadow-[0_0_0_1px_var(--daily)]" : "bg-family/15 text-family shadow-[0_0_0_1px_var(--family)]"),
      )}
    >
      {children}
    </span>
  );
}

function Row({ icon: Icon, title, sub, children, highlight }: { icon: typeof Car; title: string; sub: string; children: React.ReactNode; highlight?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-border py-2.5">
      <span className={cn("grid size-7 place-items-center rounded-lg", highlight ? "bg-daily/20 text-daily" : "bg-raised text-muted-foreground")}>
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px]">{title}</div>
        <div className="text-[10px] text-muted-foreground">{sub}</div>
      </div>
      <span className="text-[12px] font-medium tabular-nums" dir="ltr">
        {children}
      </span>
    </div>
  );
}

/** A number that rolls to its new value. */
function Ticker({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(value);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const c = animate(last.current, value, {
      duration: 0.9,
      delay: 0.5,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => (el.textContent = egp(Math.round(v * 100) / 100, 2)),
    });
    last.current = value;
    return () => c.stop();
  }, [value]);
  return (
    <span ref={ref} style={{ fontVariantNumeric: "tabular-nums" }}>
      {egp(value, 2)}
    </span>
  );
}
