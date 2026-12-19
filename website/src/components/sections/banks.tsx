import { getTranslations } from "next-intl/server";
import { Reveal } from "@/components/motion/reveal";

const dots = ["bg-family", "bg-daily", "bg-personal", "bg-growth", "bg-savings", "bg-buffer"];

/** Bank and wallet names as text (never their logos), drifting past. */
export async function Banks() {
  const t = await getTranslations("banks");
  const names = t.raw("names") as string[];
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center gap-3 pe-3" aria-hidden={hidden || undefined}>
      {names.map((n, i) => (
        <li
          key={n}
          className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-2.5 text-[15px] whitespace-nowrap transition-colors hover:border-foreground/30"
        >
          <span className={`size-2 rounded-[2px] ${dots[i % dots.length]}`} />
          {n}
        </li>
      ))}
    </ul>
  );
  return (
    <section className="py-24 md:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Reveal className="grid gap-4 md:grid-cols-2 md:items-end">
          <h2 className="text-[clamp(1.9rem,4vw,2.75rem)] leading-[1.1] font-semibold tracking-[-0.025em] rtl:leading-[1.25] rtl:tracking-normal">{t("title")}</h2>
          <p className="leading-relaxed text-muted-foreground md:text-lg">{t("lead")}</p>
        </Reveal>
      </div>
      <div className="marquee-wrap relative mt-12 overflow-hidden mask-x-from-90% mask-x-to-100%">
        <div className="marquee flex w-max">
          {row(false)}
          {row(true)}
        </div>
      </div>
    </section>
  );
}
