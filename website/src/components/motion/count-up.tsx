"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { egp } from "@/lib/format";

/** A number that counts from `from` to `to` the first time it's seen. Text only: no re-renders per frame. */
export function CountUp({
  to,
  from = 0,
  duration = 1.4,
  delay = 0,
  className,
}: {
  to: number;
  from?: number;
  duration?: number;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduce = useReducedMotion();
  const decimals = Number.isInteger(to) && Number.isInteger(from) ? 0 : 2;

  useEffect(() => {
    const el = ref.current;
    if (!el || !inView) return;
    if (reduce) {
      el.textContent = egp(to, decimals);
      return;
    }
    const controls = animate(from, to, {
      duration,
      delay,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => (el.textContent = egp(decimals ? Math.round(v * 100) / 100 : Math.round(v), decimals)),
    });
    return () => controls.stop();
  }, [inView, reduce, from, to, decimals, duration, delay]);

  return (
    <span ref={ref} className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      {egp(from, decimals)}
    </span>
  );
}
