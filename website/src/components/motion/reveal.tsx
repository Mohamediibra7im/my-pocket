"use client";

import { motion, type HTMLMotionProps } from "motion/react";
import { Fragment } from "react";

const ease = [0.22, 1, 0.36, 1] as const;

/** Rises into place once, when scrolled to. */
export function Reveal({ delay = 0, y = 28, ...props }: HTMLMotionProps<"div"> & { delay?: number; y?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-12% 0px" }}
      transition={{ duration: 0.8, ease, delay }}
      {...props}
    />
  );
}

/**
 * A heading whose words rise out of a mask one after another. Splitting on spaces keeps Arabic
 * words whole, so letters stay joined.
 */
export function RevealText({
  text,
  as: Tag = "h2",
  className,
  delay = 0,
  immediate = false,
}: {
  text: string;
  as?: "h1" | "h2" | "h3" | "p";
  className?: string;
  delay?: number;
  immediate?: boolean;
}) {
  const words = text.split(" ");
  const MotionTag = motion[Tag];
  const shown = { transition: { staggerChildren: 0.07, delayChildren: delay } };
  return (
    <MotionTag
      className={className}
      initial="hidden"
      {...(immediate ? { animate: "shown" } : { whileInView: "shown", viewport: { once: true, margin: "-10% 0px" } })}
      variants={{ hidden: {}, shown }}
      aria-label={text}
    >
      {words.map((w, i) => (
        <Fragment key={i}>
        <span aria-hidden className="inline-block overflow-hidden pb-[0.14em] align-bottom -mb-[0.14em]">
          <motion.span
            className="inline-block"
            variants={{
              hidden: { y: "105%", opacity: 0 },
              shown: { y: "0%", opacity: 1, transition: { duration: 0.9, ease } },
            }}
          >
            {w}
          </motion.span>
        </span>
        {i < words.length - 1 && " "}
        </Fragment>
      ))}
    </MotionTag>
  );
}
