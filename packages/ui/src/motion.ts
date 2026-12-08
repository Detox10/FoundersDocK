import type { Transition, Variants } from 'framer-motion';

export const MOTION_CURVE = [0.16, 1, 0.3, 1] as const;

export const MOTION_SPRING: Transition = {
  type: 'spring',
  stiffness: 260,
  damping: 28,
};

export const MOTION_STAGGER = 0.06;
export const MOTION_PRESS_SCALE = 0.98;

export const MOTION_DURATIONS = {
  fast: 0.15,
  base: 0.25,
  slow: 0.45,
  hero: 0.9,
} as const;

export const motionTransitions = {
  fast: { duration: MOTION_DURATIONS.fast, ease: MOTION_CURVE } satisfies Transition,
  base: { duration: MOTION_DURATIONS.base, ease: MOTION_CURVE } satisfies Transition,
  slow: { duration: MOTION_DURATIONS.slow, ease: MOTION_CURVE } satisfies Transition,
  hero: { duration: MOTION_DURATIONS.hero, ease: MOTION_CURVE } satisfies Transition,
  spring: MOTION_SPRING,
} as const;

export const modalBackdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: motionTransitions.fast },
  exit: { opacity: 0, transition: motionTransitions.fast },
};

export const modalPanelVariants: Variants = {
  hidden: { opacity: 0, y: 8, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: motionTransitions.base,
  },
  exit: {
    opacity: 0,
    y: 8,
    scale: 0.98,
    transition: motionTransitions.fast,
  },
};

export const toastSlideVariants: Variants = {
  hidden: { opacity: 0, y: -12, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: MOTION_SPRING,
  },
  exit: {
    opacity: 0,
    y: -10,
    scale: 0.98,
    transition: motionTransitions.fast,
  },
};

export const staggerContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: MOTION_STAGGER,
    },
  },
};

export const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: MOTION_SPRING,
  },
};
