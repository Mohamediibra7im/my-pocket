"use client";

import { useTranslations } from "next-intl";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Reveal, RevealText } from "@/components/motion/reveal";

export function Faq() {
  const t = useTranslations("faq");
  const items = t.raw("items") as { q: string; a: string }[];
  return (
    <section id="faq" className="mx-auto grid max-w-6xl gap-12 px-4 py-24 sm:px-6 md:py-32 lg:grid-cols-[0.8fr_1.2fr]">
      <RevealText text={t("title")} className="text-[clamp(2.1rem,5vw,3.5rem)] leading-[1.06] font-semibold tracking-[-0.03em] rtl:leading-[1.2] rtl:tracking-normal" />
      <Reveal delay={0.1}>
        <Accordion className="border-t border-border">
          {items.map((it) => (
            <AccordionItem key={it.q} value={it.q} className="border-b border-border">
              <AccordionTrigger className="items-center py-5 text-start text-base font-medium hover:no-underline sm:text-lg [&_[data-slot=accordion-trigger-icon]]:size-5">
                {it.q}
              </AccordionTrigger>
              <AccordionContent className="pb-6 text-[15px] leading-relaxed text-muted-foreground">
                <p className="max-w-2xl">{it.a}</p>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Reveal>
    </section>
  );
}
