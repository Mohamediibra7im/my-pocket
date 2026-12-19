import { ArrowUpRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { AUTHOR } from "@/lib/site";

/** "Made by …" with the developer's portfolio; the underline draws in on hover. */
export async function Credit() {
  const t = await getTranslations("footer");
  return (
    <span>
      {t.rich("credit", {
        link: (chunks) => (
          <a
            href={AUTHOR.url}
            target="_blank"
            rel="noopener"
            className="group relative inline-flex items-center gap-0.5 font-medium text-foreground"
          >
            {chunks}
            <ArrowUpRight className="size-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
            <span
              aria-hidden
              className="absolute inset-x-0 -bottom-0.5 h-px origin-[0%_50%] scale-x-0 bg-[linear-gradient(90deg,var(--family),var(--daily),var(--personal),var(--growth),var(--savings),var(--buffer))] transition-transform duration-500 ease-out group-hover:scale-x-100 rtl:origin-[100%_50%]"
            />
          </a>
        ),
      })}
    </span>
  );
}
