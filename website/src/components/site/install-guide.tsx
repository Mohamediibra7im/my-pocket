"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ArrowUpRight, Download, ListChecks, RotateCw, ShieldCheck } from "lucide-react";
import { useMessages, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { APK_URL, REPO_URL } from "@/lib/site";

type Step = { title: string; body: string; mock: { head: string; text: string; no: string; yes: string } };

/**
 * Opens as the APK starts downloading. Chrome warns about any APK, and Play Protect blocks apps
 * from outside Google Play that read SMS, with no way past it. No website can switch those off, so this
 * shows each step (Play Protect off, install, back on) before people meet the wall and give up.
 */
/** `started`: opened by a download (the default); otherwise from the "How to install" button. */
export function InstallGuide({
  open,
  onOpenChange,
  started = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  started?: boolean;
}) {
  const t = useTranslations("install");
  const steps = (useMessages() as { install: { steps: Step[] } }).install.steps;
  // Focus starts on the title, so a tall guide opens at its top instead of scrolled to the last button.
  const title = useRef<HTMLHeadingElement>(null);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm transition-opacity duration-300 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6">
          <Dialog.Popup
            initialFocus={title}
            className="max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto lg:max-w-4xl rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl outline-none scroll-panel transition-[opacity,translate] duration-300 ease-out data-[ending-style]:translate-y-6 data-[ending-style]:opacity-0 data-[starting-style]:translate-y-6 data-[starting-style]:opacity-0 sm:p-6 motion-reduce:transition-none">
            <Dialog.Title ref={title} tabIndex={-1} className="text-xl font-semibold outline-none">{t("title")}</Dialog.Title>
            <Dialog.Description className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t(started ? "lead" : "leadGuide")}</Dialog.Description>

            {/* Two columns on large screens, so all four steps fit without scrolling. */}
            <ol className="mt-5 space-y-4 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:gap-y-5 lg:space-y-0">
              {steps.map((step, i) => (
                <li key={step.title} className="flex gap-3">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{step.title}</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                    {/* What Android shows, with the button to tap ringed. */}
                    <div aria-hidden className="mt-2.5 rounded-xl border border-border bg-background/60 p-3 text-xs">
                      <p className="font-medium">{step.mock.head}</p>
                      {step.mock.text && <p className="mt-0.5 text-muted-foreground" dir="auto">{step.mock.text}</p>}
                      <div className="mt-2.5 flex justify-end gap-2">
                        {step.mock.no && <span className="px-2 py-1 text-muted-foreground">{step.mock.no}</span>}
                        <span className="rounded-md px-2 py-1 font-semibold text-primary ring-2 ring-primary/70">{step.mock.yes}</span>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>

            <p className="mt-5 flex gap-2 rounded-xl bg-muted/60 p-3 text-sm leading-relaxed text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-foreground" />
              <span>
                {t("trust")}{" "}
                <a href={REPO_URL} target="_blank" rel="noopener" className="inline-flex items-center gap-0.5 font-medium text-foreground underline underline-offset-4">
                  {t("source")}
                  <ArrowUpRight className="size-3.5 rtl:-scale-x-100" />
                </a>
              </span>
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <a href={APK_URL} download className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                {started ? <RotateCw className="size-3.5" /> : <Download className="size-3.5" />}
                {t(started ? "again" : "get")}
              </a>
              <Dialog.Close className="h-10 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {t("close")}
              </Dialog.Close>
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Opens the install steps without downloading, for people who want to read them first. */
export function InstallGuideButton({ className }: { className?: string }) {
  const t = useTranslations("install");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex h-13 items-center gap-2 rounded-xl border border-border px-5 text-base font-medium transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring outline-none",
          className,
        )}
      >
        <ListChecks className="size-5" />
        {t("open")}
      </button>
      <InstallGuide open={open} onOpenChange={setOpen} started={false} />
    </>
  );
}
