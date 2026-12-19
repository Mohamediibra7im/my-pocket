import { FileLock2, ShieldCheck, Smartphone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Reveal, RevealText } from "@/components/motion/reveal";
import { Link } from "@/i18n/navigation";

const icons = [Smartphone, ShieldCheck, FileLock2];

export async function PrivacyBand() {
  const t = await getTranslations("privacy");
  const points = t.raw("points") as { title: string; body: string }[];
  return (
    <section id="privacy" className="px-3 sm:px-4">
      <div className="mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-[#151311] text-[#F3ECE2] dark:bg-card">
        <div className="relative mx-auto grid max-w-6xl gap-14 px-6 py-20 sm:px-10 md:py-28 lg:grid-cols-[1fr_1fr]">
          <div className="relative">
            <RevealText text={t("title")} className="text-[clamp(2.4rem,6vw,4.25rem)] leading-[1.02] font-semibold tracking-[-0.035em] rtl:leading-[1.2] rtl:tracking-normal" />
            <Reveal delay={0.15}>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-[#C9BFB2]">{t("lead")}</p>
              <Link
                href="/privacy"
                className="mt-8 inline-flex items-center gap-2 rounded-lg text-[15px] font-medium text-[#F3ECE2] underline decoration-[#F3ECE2]/30 underline-offset-[6px] transition-colors hover:decoration-[#F3ECE2]"
              >
                {t("link")}
              </Link>
            </Reveal>
          </div>
          <div className="relative space-y-3">
            {points.map((p, i) => {
              const Icon = icons[i];
              return (
                <Reveal key={p.title} delay={0.1 + i * 0.12}>
                  <div className="flex gap-4 rounded-2xl border border-white/8 bg-white/[0.03] p-5 transition-colors hover:bg-white/[0.06]">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#7CBE8E]/15 text-[#7CBE8E]">
                      <Icon className="size-5" />
                    </span>
                    <div>
                      <h3 className="font-medium">{p.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-[#B5AA9C]">{p.body}</p>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
