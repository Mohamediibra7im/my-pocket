"use client";

import { Download } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { InstallGuide } from "@/components/site/install-guide";
import { APK_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

/** The APK link: a plain <a download> (it's a file, not a page) that also opens the install steps. */
export function DownloadButton({ size = "lg", className, label }: { size?: "sm" | "lg"; className?: string; label?: string }) {
  const t = useTranslations("download");
  const [guide, setGuide] = useState(false);
  return (
    <>
    <motion.a
      href={APK_URL}
      download
      // The download goes ahead as usual; the guide opens beside it.
      onClick={() => setGuide(true)}
      type="application/vnd.android.package-archive"
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={cn(
        "group relative inline-flex items-center justify-center gap-2.5 overflow-hidden rounded-xl bg-primary font-medium text-primary-foreground shadow-[0_1px_0_0_rgb(255_255_255/0.12)_inset,0_10px_30px_-12px_rgb(0_0_0/0.5)] outline-none",
        size === "lg" ? "h-13 px-6 text-base" : "h-10 px-4 text-sm",
        className,
      )}
    >
      {/* A sheen that crosses the button on hover. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 -start-1/2 w-1/3 -skew-x-12 bg-linear-to-r from-transparent via-white/25 to-transparent opacity-0 transition-all duration-700 group-hover:start-[120%] group-hover:opacity-100 dark:via-black/10"
      />
      <Download className={cn("transition-transform group-hover:translate-y-0.5", size === "lg" ? "size-5" : "size-4")} />
      {label ?? t("cta")}
    </motion.a>
    <InstallGuide open={guide} onOpenChange={setGuide} />
    </>
  );
}
