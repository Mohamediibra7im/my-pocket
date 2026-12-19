"use client";

import { motion, type Variants } from "motion/react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { cn } from "@/lib/utils";

const spring = { type: "spring", stiffness: 260, damping: 18 } as const;

const wallet: Variants = {
  hidden: { y: 26, opacity: 0 },
  shown: { y: 0, opacity: 1, transition: { ...spring, delay: 0.1 } },
};
const card: Variants = {
  hidden: { y: 40 },
  shown: { y: 0, transition: { type: "spring", stiffness: 210, damping: 13, delay: 0.38 } },
  hover: { y: -7, transition: { type: "spring", stiffness: 420, damping: 14 } },
};
const chip: Variants = {
  hidden: { scale: 0, opacity: 0 },
  shown: { scale: 1, opacity: 1, transition: { ...spring, stiffness: 500, delay: 0.72 } },
};
const frame: Variants = {
  hidden: { scale: 0.6, opacity: 0, rotate: -8 },
  shown: { scale: 1, opacity: 1, rotate: 0, transition: spring },
  hover: { rotate: -4, scale: 1.04, transition: spring },
};

/**
 * The app icon drawn in SVG, so its parts can move: a rounded tile, a dark wallet, and a cream card
 * with a gold chip half out of it. `intro` plays the wallet settling and the card sliding up;
 * hovering lifts the card. Reduced motion is handled by the MotionConfig in Providers.
 */
export function Logo({ size = 40, intro = false, idle = false, className }: { size?: number; intro?: boolean | "view"; idle?: boolean; className?: string }) {
  const id = useId().replace(/:/g, "");
  const name = useTranslations("meta")("siteName");
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={name}
      className={cn("shrink-0 overflow-visible", className)}
      initial={intro ? "hidden" : false}
      {...(intro === "view" ? { whileInView: "shown", viewport: { once: true } } : { animate: "shown" })}
      whileHover="hover"
      variants={frame}
      style={{ transformOrigin: "center" }}
    >
      <defs>
        <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2B2723" />
          <stop offset="1" stopColor="#1A1816" />
        </linearGradient>
        <linearGradient id={`${id}-leather`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3A352F" />
          <stop offset="1" stopColor="#221F1C" />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <rect width="120" height="120" rx="27" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <rect width="120" height="120" fill={`url(#${id}-tile)`} />
        <motion.g
          variants={card}
          animate={idle ? { y: [0, -4, 0], transition: { duration: 2.4, repeat: Infinity, repeatDelay: 2.6, ease: "easeInOut", delay: 1.4 } } : undefined}
        >
          <rect x="33" y="24" width="54" height="44" rx="6" fill="#F3ECE2" />
          <motion.rect
            x="40"
            y="32"
            width="11"
            height="8.5"
            rx="2"
            fill="#E7B855"
            variants={chip}
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
          />
        </motion.g>
        <motion.g variants={wallet}>
          <rect x="-6" y="50" width="132" height="80" rx="10" fill={`url(#${id}-leather)`} />
          <line x1="26" y1="63" x2="94" y2="63" stroke="#4A443C" strokeWidth="1.6" strokeLinecap="round" />
        </motion.g>
      </g>
      <rect x="0.5" y="0.5" width="119" height="119" rx="26.5" fill="none" stroke="#ffffff" strokeOpacity="0.06" />
    </motion.svg>
  );
}
