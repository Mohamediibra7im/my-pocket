"use client";

import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { RevealText } from "@/components/motion/reveal";

const ease = [0.22, 1, 0.36, 1] as const;
const colors = ["bg-family", "bg-daily", "bg-savings"];

export function Steps() {
  const t = useTranslations("steps");
  const items = t.raw("items") as { title: string; body: string }[];
  return (
    <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6 md:py-32">
      <RevealText text={t("title")} className="max-w-2xl text-[clamp(2.1rem,5vw,3.5rem)] leading-[1.06] font-semibold tracking-[-0.03em] rtl:leading-[1.2] rtl:tracking-normal" />
      <motion.ol
        className="relative mt-16 grid gap-12 md:grid-cols-3 md:gap-8"
        initial="hidden"
        whileInView="shown"
        viewport={{ once: true, margin: "-15% 0px" }}
      >
        {/* The thread that joins the steps, drawn as you arrive. */}
        <motion.span
          aria-hidden
          className="absolute top-5 hidden h-px w-full origin-[0%_50%] bg-border md:block rtl:origin-[100%_50%]"
          variants={{ hidden: { scaleX: 0 }, shown: { scaleX: 1, transition: { duration: 1.2, ease } } }}
        />
        {items.map((s, i) => (
          <motion.li
            key={s.title}
            className="relative"
            variants={{ hidden: { opacity: 0, y: 20 }, shown: { opacity: 1, y: 0, transition: { delay: 0.2 + i * 0.25, duration: 0.7, ease } } }}
          >
            <span className={`relative grid size-10 place-items-center rounded-xl text-base font-semibold text-background ${colors[i]}`}>{i + 1}</span>
            <h3 className="mt-6 text-xl font-semibold tracking-tight">{s.title}</h3>
            <p className="mt-2 max-w-sm leading-relaxed text-muted-foreground">{s.body}</p>
          </motion.li>
        ))}
      </motion.ol>
    </section>
  );
}
