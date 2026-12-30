"use client";

import { MotionConfig, motion, AnimatePresence, type HTMLMotionProps } from "motion/react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export const BLUR_FADE_VARIANTS = {
  initial: { opacity: 0, filter: "blur(8px)", y: 8 },
  animate: { opacity: 1, filter: "blur(0px)", y: 0 },
  exit: { opacity: 0, filter: "blur(6px)", y: -6 },
};

export const BLUR_FADE_TRANSITION = {
  duration: 0.28,
  ease: [0.22, 1, 0.36, 1] as const,
};

export function AppMotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={BLUR_FADE_TRANSITION}>
      {children}
    </MotionConfig>
  );
}

export function RouteTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pathname}
        initial={BLUR_FADE_VARIANTS.initial}
        animate={BLUR_FADE_VARIANTS.animate}
        exit={BLUR_FADE_VARIANTS.exit}
        transition={BLUR_FADE_TRANSITION}
        className="min-h-screen w-full"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

interface BlurFadeProps extends HTMLMotionProps<"div"> {
  children: ReactNode;
  delay?: number;
  className?: string;
}

export function BlurFade({ children, delay = 0, className, ...props }: BlurFadeProps) {
  return (
    <motion.div
      initial={BLUR_FADE_VARIANTS.initial}
      animate={BLUR_FADE_VARIANTS.animate}
      exit={BLUR_FADE_VARIANTS.exit}
      transition={{ ...BLUR_FADE_TRANSITION, delay }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}
