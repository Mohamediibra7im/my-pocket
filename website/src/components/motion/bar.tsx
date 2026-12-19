"use client";

import { motion, useInView } from "motion/react";
import { useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * A progress bar that fills the first time its track is seen. The track is watched, not the fill:
 * a fill scaled to 0 has no size, so the browser never reports it as visible.
 */
export function Bar({
  value,
  className,
  fillClassName,
  delay = 0.3,
  duration = 1.1,
}: {
  value: number;
  className?: string;
  fillClassName?: string;
  delay?: number;
  duration?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, margin: "-5% 0px" });
  return (
    <div ref={ref} className={cn("overflow-hidden rounded-[3px] bg-raised", className)}>
      <motion.div
        className={cn("h-full origin-[0%_50%] rounded-[inherit] rtl:origin-[100%_50%]", fillClassName)}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: seen ? value : 0 }}
        transition={{ delay, duration, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  );
}
