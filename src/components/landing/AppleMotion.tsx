import { type MouseEvent, type ReactNode } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  type Variants,
} from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';

export const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

export const APPLE_SPRING_LIFT = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 24,
};

/**
 * Razor-thin 2px Apple-blue scroll progress hairline pinned cleanly to the top edge.
 */
export function ScrollProgressBar() {
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{
        scaleX: prefersReducedMotion ? scrollYProgress : smoothProgress,
      }}
      className="pointer-events-none fixed top-0 right-0 left-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-[#007AFF] via-[#38BDF8] to-[#0A84FF] print:hidden"
    />
  );
}

interface AppleRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  scale?: number;
  blur?: number;
  amount?: number;
}

/**
 * Apple.com-style scroll reveal that glides headings and sections into crisp focus.
 */
export function AppleReveal({
  children,
  className = '',
  delay = 0,
  y = 28,
  scale = 1,
  blur = 6,
  amount = 0.18,
}: AppleRevealProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={
        prefersReducedMotion
          ? { opacity: 0 }
          : {
              opacity: 0,
              y,
              scale,
              filter: blur > 0 ? `blur(${blur}px)` : 'blur(0px)',
            }
      }
      whileInView={
        prefersReducedMotion
          ? { opacity: 1 }
          : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }
      }
      viewport={{ once: true, amount }}
      transition={
        prefersReducedMotion
          ? { duration: 0.25, delay: Math.min(delay, 0.15) }
          : { duration: 0.72, delay, ease: APPLE_EASE }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface AppleStaggerGridProps {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'ol';
  staggerDelay?: number;
  delayChildren?: number;
  amount?: number;
}

/**
 * Scroll-triggered stagger container for ribbons, grids, steps, and FAQ lists.
 */
export function AppleStaggerGrid({
  children,
  className = '',
  as = 'div',
  staggerDelay = 0.09,
  delayChildren = 0.04,
  amount = 0.14,
}: AppleStaggerGridProps) {
  const prefersReducedMotion = useReducedMotion();

  const variants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: prefersReducedMotion
        ? { duration: 0.2 }
        : {
            staggerChildren: staggerDelay,
            delayChildren,
          },
    },
  };

  const Component = as === 'ol' ? motion.ol : motion.div;

  return (
    <Component
      variants={variants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount }}
      className={className}
    >
      {children}
    </Component>
  );
}

interface AppleStaggerItemProps {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'li' | 'article';
}

/**
 * Child item paired with AppleStaggerGrid for crisp staggered entrances.
 */
export function AppleStaggerItem({
  children,
  className = '',
  as = 'div',
}: AppleStaggerItemProps) {
  const prefersReducedMotion = useReducedMotion();

  const variants: Variants = prefersReducedMotion
    ? {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { duration: 0.22 } },
      }
    : {
        hidden: { opacity: 0, y: 24, filter: 'blur(4px)' },
        visible: {
          opacity: 1,
          y: 0,
          filter: 'blur(0px)',
          transition: { duration: 0.64, ease: APPLE_EASE },
        },
      };

  const Component =
    as === 'li' ? motion.li : as === 'article' ? motion.article : motion.div;

  return (
    <Component variants={variants} className={className}>
      {children}
    </Component>
  );
}

interface AppleGlassCardProps {
  children: ReactNode;
  className?: string;
  as?: 'article' | 'div' | 'li';
  highlightSweep?: boolean;
  liftOnHover?: boolean;
}

/**
 * Interactive frosted glass card with GPU-accelerated elevation lift,
 * Apple-blue hover border/glow, and cursor-tracking radial light sheen
 * via CSS custom properties (--mouse-x / --mouse-y) guarded for fine-pointer devices.
 */
export function AppleGlassCard({
  children,
  className = '',
  as = 'article',
  highlightSweep = false,
  liftOnHover = true,
}: AppleGlassCardProps) {
  const { theme } = useTheme();
  const prefersReducedMotion = useReducedMotion();

  const handleMouseMove = (event: MouseEvent<HTMLElement>) => {
    if (prefersReducedMotion) return;
    if (
      typeof window !== 'undefined' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty(
      '--mouse-x',
      `${event.clientX - rect.left}px`,
    );
    event.currentTarget.style.setProperty(
      '--mouse-y',
      `${event.clientY - rect.top}px`,
    );
  };

  const Component =
    as === 'li' ? 'li' : as === 'div' ? 'div' : 'article';

  const hoverClasses = liftOnHover
    ? 'hover:-translate-y-1.5 hover:border-[#007AFF]/45 hover:shadow-[0_20px_44px_-12px_rgba(0,122,255,0.18)] dark:hover:border-[#0A84FF]/55 dark:hover:shadow-[0_20px_44px_-12px_rgba(10,132,255,0.28)] motion-reduce:hover:translate-y-0'
    : 'hover:border-[#007AFF]/40 dark:hover:border-[#0A84FF]/50';

  return (
    <Component
      onMouseMove={handleMouseMove}
      className={`glass-panel group relative overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${hoverClasses} ${className}`}
    >
      {/* Desktop-only cursor-tracking radial light sheen (--mouse-x / --mouse-y, 0 React re-renders) */}
      {!prefersReducedMotion && (
        <div
          aria-hidden="true"
          style={{
            background:
              'radial-gradient(320px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), var(--spotlight-primary), var(--spotlight-secondary) 45%, transparent 72%)',
          }}
          className="pointer-events-none absolute inset-0 z-0 hidden opacity-0 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)_and_(pointer:fine)]:block group-hover:opacity-100"
        />
      )}

      {/* Subtle periodic Apple-blue sheen sweep on featured cards */}
      {highlightSweep && !prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ x: '-140%' }}
          animate={{ x: '240%' }}
          transition={{
            duration: 2.2,
            ease: APPLE_EASE,
            repeat: Infinity,
            repeatDelay: 4.8,
          }}
          className={`pointer-events-none absolute inset-y-0 left-0 z-0 w-1/2 -skew-x-12 ${
            theme === 'dark'
              ? 'bg-gradient-to-r from-transparent via-sky-400/[0.08] to-transparent'
              : 'bg-gradient-to-r from-transparent via-[#007AFF]/[0.09] to-transparent'
          }`}
        />
      )}

      <div className="relative z-10 flex h-full w-full flex-col justify-between">
        {children}
      </div>
    </Component>
  );
}
