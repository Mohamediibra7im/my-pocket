"use client";

import { AnimatePresence, motion, useInView } from "motion/react";
import { useLocale } from "next-intl";
import { useRef, useState } from "react";
import { egp, currency } from "@/lib/format";

type Part = { key: string; value: number; label: string; color: string };

/**
 * The app's donut: what's left in each account as a ring. Segments draw in one after another;
 * hover or tap one to see it alone, like in the app.
 */
export function Donut({ parts, title, size = 200, stroke = 22, delay = 0.4 }: { parts: Part[]; title: string; size?: number; stroke?: number; delay?: number }) {
  const locale = useLocale();
  const [selected, setSelected] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true });
  const total = parts.reduce((s, p) => s + p.value, 0);
  const r = (size - stroke - 12) / 2;
  const c = 2 * Math.PI * r;
  const gap = 4;
  const segments = parts.map((p, i) => {
    const share = p.value / total;
    const start = (parts.slice(0, i).reduce((s, q) => s + q.value, 0) / total) * c;
    return { ...p, start, share, len: Math.max(0, share * c - gap) };
  });
  const active = segments.find((s) => s.key === selected);

  return (
    <div ref={ref} className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="block" aria-label={title} role="img">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--border)" strokeWidth={stroke} fill="none" />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {segments.map((s, i) => (
            <motion.circle
              key={s.key}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeDashoffset={-s.start}
              initial={{ strokeDasharray: `0 ${c}` }}
              animate={{ strokeDasharray: seen ? `${s.len} ${c}` : `0 ${c}`, strokeWidth: selected === s.key ? stroke + 8 : stroke, strokeOpacity: selected && selected !== s.key ? 0.3 : 1 }}
              transition={{ strokeDasharray: { duration: 0.9, delay: delay + i * 0.12, ease: [0.22, 1, 0.36, 1] }, default: { duration: 0.25 } }}
              className="cursor-pointer"
              style={{ pointerEvents: "stroke" }}
              onPointerEnter={(e) => e.pointerType === "mouse" && setSelected(s.key)}
              onPointerLeave={(e) => e.pointerType === "mouse" && setSelected(null)}
              onClick={() => setSelected(selected === s.key ? null : s.key)}
            >
              <title>{`${s.label}: ${Math.round(s.share * 100)}%`}</title>
            </motion.circle>
          ))}
        </g>
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={active?.key ?? "total"}
            initial={{ opacity: 0, scale: 0.9, filter: "blur(4px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.9, filter: "blur(4px)" }}
            transition={{ duration: 0.2 }}
            className="flex flex-col items-center"
          >
            <span className="text-[11px] text-muted-foreground">{active ? active.label : title}</span>
            <span className="text-[22px] font-semibold tracking-tight tabular-nums" style={active ? { color: active.color } : undefined}>
              {egp(active ? active.value : total)}
            </span>
            <span className="text-[10px] text-muted-foreground">{active ? `${Math.round(active.share * 100)}%` : currency(locale)}</span>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
