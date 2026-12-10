import type { Transition, Variants } from 'framer-motion';

export const APPLE_EASE: readonly [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const SPRING_SOFT: Transition = {
  type: 'spring',
  stiffness: 180,
  damping: 26,
  mass: 1,
};

export const SPRING_SCROLL_WASHER = {
  stiffness: 180,
  damping: 28,
  mass: 0.9,
} as const;

export const STAGGER_CONTAINER: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.04,
    },
  },
};

export const FADE_UP_ITEM: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.48,
      ease: APPLE_EASE,
    },
  },
};
