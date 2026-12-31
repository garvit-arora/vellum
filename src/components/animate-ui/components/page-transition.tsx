"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";

export type PageTransitionEffect = "slide" | "fade" | "scale" | "blur";

const VARIANTS: Record<
  PageTransitionEffect,
  {
    initial: { opacity: number; x?: number; y?: number; scale?: number; filter?: string };
    animate: { opacity: number; x?: number; y?: number; scale?: number; filter?: string };
    exit: { opacity: number; x?: number; y?: number; scale?: number; filter?: string };
  }
> = {
  slide: {
    initial: { opacity: 0, x: 56 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -56 },
  },
  fade: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
  },
  scale: {
    initial: { opacity: 0, scale: 0.94 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 1.04 },
  },
  blur: {
    initial: { opacity: 0, y: 12, filter: "blur(8px)" },
    animate: { opacity: 1, y: 0, filter: "blur(0px)" },
    exit: { opacity: 0, y: -12, filter: "blur(6px)" },
  },
};

export function PageTransition({
  effect = "slide",
  pageKey,
  className = "",
  children,
}: {
  effect?: PageTransitionEffect;
  pageKey: string | number;
  className?: string;
  children: React.ReactNode;
}) {
  const v = VARIANTS[effect];
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={pageKey}
        initial={v.initial}
        animate={v.animate}
        exit={v.exit}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export function PageTransitionShared({
  name,
  className = "",
  children,
}: {
  name: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <motion.div
      layoutId={name}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
