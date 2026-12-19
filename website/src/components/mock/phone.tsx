"use client";

import { House, List, Plus, Repeat, Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const tabIcons = [House, List, Repeat, Settings];

/**
 * An Android phone drawn in CSS: the frame every app screen on the site sits in. The screen follows
 * the site's theme, as the app follows the phone's. `tab` lights up that item in the app's tab bar.
 */
export function Phone({ children, className, tab }: { children: React.ReactNode; className?: string; tab?: 0 | 1 | 2 | 3 }) {
  const t = useTranslations("homeMock");
  const labels = t.raw("tabs") as string[];
  return (
    <div
      className={cn(
        "relative aspect-[9/19] w-[290px] rounded-[2.75rem] bg-(--phone-shell) p-[10px] shadow-[0_0_0_1px_rgb(255_255_255/0.06)_inset,0_40px_80px_-30px_rgb(20_14_8/0.55),0_18px_36px_-18px_rgb(20_14_8/0.35)]",
        className,
      )}
    >
      <div className="relative flex h-full flex-col overflow-hidden rounded-[2.2rem] bg-background text-foreground">
        {/* Status bar with the punch-hole camera */}
        <div className="flex h-8 shrink-0 items-center justify-between px-6 pt-1 text-[10px] font-medium text-foreground/70" dir="ltr">
          <span>12:30</span>
          <span className="absolute top-2.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-black ring-1 ring-white/5" />
          <span className="h-2 w-3 rounded-[2px] border border-current" />
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
        {tab !== undefined && (
          <div className="flex shrink-0 items-center justify-around border-t border-border bg-card px-1 pt-2 pb-3" aria-hidden>
            {tabIcons.map((Icon, i) => (
              <div key={i} className="contents">
                {i === 2 && (
                  <span className="grid size-8 place-items-center rounded-[10px] bg-foreground text-background">
                    <Plus className="size-4" strokeWidth={2.6} />
                  </span>
                )}
                <span className={cn("flex w-12 flex-col items-center gap-0.5 text-[8.5px]", i === tab ? "font-semibold text-foreground" : "text-muted-foreground")}>
                  <Icon className="size-4" strokeWidth={i === tab ? 2.2 : 1.7} />
                  {labels[i]}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
