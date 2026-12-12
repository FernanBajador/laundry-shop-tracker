import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
  type Variants,
} from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';

export const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

export const APPLE_VIEWPORT = {
  once: false,
  amount: 'some' as const,
  margin: '-8% 0px -8% 0px',
};

export const APPLE_SPRING_LIFT = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 24,
};

const SCROLL_SPRING_CONFIG = {
  stiffness: 110,
  damping: 22,
  mass: 0.4,
};

type ScrollOffset = NonNullable<Parameters<typeof useScroll>[0]>['offset'];

const DEFAULT_DESKTOP_OFFSET: ScrollOffset = ['start 95%', 'start 45%'];
const DEFAULT_MOBILE_OFFSET: ScrollOffset = ['start 98%', 'start 70%'];

function useIsStackedMobile(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const handleChange = () => setIsMobile(mq.matches);
    handleChange();
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  return isMobile;
}

/**
 * Razor-thin 2px Apple-blue scroll progress hairline pinned cleanly to the top edge.
 */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX: smoothProgress }}
      className="pointer-events-none fixed top-0 right-0 left-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-[#007AFF] via-[#38BDF8] to-[#0A84FF] print:hidden"
    />
  );
}

export interface AppleScrollRevealRowProps {
  children: ReactNode | ((progress: MotionValue<number>) => ReactNode);
  className?: string;
  as?: 'div' | 'ol';
  desktopOffset?: ScrollOffset;
  mobileOffset?: ScrollOffset;
}

/**
 * True Apple scroll-scrubbed Reveal-Up & Reverse row container.
 * - Always mounts a `position: relative` ref wrapper so `useScroll({ target })`
 *   computes exact scroll progress with zero jitter.
 * - Keeps scroll animations visibly active even under Windows Battery Saver /
 *   system reduced-motion (using a gentler travel distance instead of disabling).
 * - Separates the outer scroll-linked `motion.div` (zero CSS transition classes)
 *   from inner frosted cards so hover lift & spotlight never conflict.
 */
export function AppleScrollRevealRow({
  children,
  className = '',
  as = 'div',
  desktopOffset = DEFAULT_DESKTOP_OFFSET,
  mobileOffset = DEFAULT_MOBILE_OFFSET,
}: AppleScrollRevealRowProps) {
  const prefersReducedMotion = useReducedMotion();
  const isMobile = useIsStackedMobile();
  const rowRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: rowRef,
    offset: isMobile ? mobileOffset : desktopOffset,
  });

  const smoothProgress = useSpring(scrollYProgress, SCROLL_SPRING_CONFIG);

  const startY = prefersReducedMotion ? 44 : 76;
  const startScale = prefersReducedMotion ? 0.96 : 0.93;

  const opacity = useTransform(smoothProgress, [0, 0.82, 1], [0, 1, 1]);
  const y = useTransform(smoothProgress, [0, 1], [startY, 0]);
  const scale = useTransform(smoothProgress, [0, 1], [startScale, 1]);

  // Render-prop mode: stationary `relative` scroll target driving cascading child AppleScrollCards
  if (typeof children === 'function') {
    if (as === 'ol') {
      return (
        <div ref={rowRef} className="relative">
          <ol className={className}>{children(smoothProgress)}</ol>
        </div>
      );
    }

    return (
      <div ref={rowRef} className={`relative ${className}`}>
        {children(smoothProgress)}
      </div>
    );
  }

  // Direct block mode (section headers, CTA banner, extra services strip)
  return (
    <div ref={rowRef} className="relative">
      <motion.div
        style={{ opacity, y, scale }}
        className={`will-change-transform ${className}`}
      >
        {children}
      </motion.div>
    </div>
  );
}

export interface AppleScrollCardProps {
  children: ReactNode;
  index?: number;
  progress?: MotionValue<number>;
  className?: string;
  as?: 'div' | 'li' | 'article';
  ownOffset?: ScrollOffset;
}

/**
 * Scroll-scrubbed card wrapper paired with `AppleScrollRevealRow`.
 * - On desktop (`>= 768px`) with parent `progress`: cascades left-to-right by
 *   `index * 0.08` (`y: 90 -> 0`, `opacity: 0 -> 1`, `scale: 0.92 -> 1`) and
 *   plays the exact reverse smoothly when scrolling back up.
 * - On mobile (`< 768px`) or standalone vertical items (like FAQ rows):
 *   scrubs from its own stationary `relative` `cardRef` so every stacked card
 *   reaches `opacity: 1` cleanly.
 * - Applies ZERO CSS `transition-*` or hover translate classes on the outer
 *   `motion.div` so inner `AppleGlassCard` hover lift & spotlight stay silk-smooth.
 */
export function AppleScrollCard({
  children,
  index = 0,
  progress,
  className = '',
  as = 'div',
  ownOffset = DEFAULT_MOBILE_OFFSET,
}: AppleScrollCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const isMobile = useIsStackedMobile();
  const cardRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress: ownRawProgress } = useScroll({
    target: cardRef,
    offset: ownOffset,
  });
  const ownSmoothProgress = useSpring(ownRawProgress, SCROLL_SPRING_CONFIG);

  const fallbackProgress = useMotionValue(1);
  const parentProgress = progress ?? fallbackProgress;

  const start = Math.min(index * 0.08, 0.24);
  const end = Math.min(start + 0.68, 1);

  const desktopStartY = prefersReducedMotion ? 44 : 90;
  const desktopStartScale = prefersReducedMotion ? 0.96 : 0.92;
  const mobileStartY = prefersReducedMotion ? 36 : 72;
  const mobileStartScale = prefersReducedMotion ? 0.96 : 0.93;

  const parentOpacity = useTransform(parentProgress, [start, end], [0, 1]);
  const parentY = useTransform(parentProgress, [start, end], [desktopStartY, 0]);
  const parentScale = useTransform(
    parentProgress,
    [start, end],
    [desktopStartScale, 1],
  );

  const ownOpacity = useTransform(ownSmoothProgress, [0, 0.82, 1], [0, 1, 1]);
  const ownY = useTransform(ownSmoothProgress, [0, 1], [mobileStartY, 0]);
  const ownScale = useTransform(
    ownSmoothProgress,
    [0, 1],
    [mobileStartScale, 1],
  );

  const useOwnScroll = isMobile || !progress;
  const opacity = useOwnScroll ? ownOpacity : parentOpacity;
  const y = useOwnScroll ? ownY : parentY;
  const scale = useOwnScroll ? ownScale : parentScale;

  const innerMotion = (
    <motion.div
      style={{ opacity, y, scale }}
      className="flex h-full w-full will-change-transform"
    >
      {children}
    </motion.div>
  );

  if (as === 'li') {
    return (
      <li className={`relative ${className}`}>
        <div ref={cardRef} className="relative flex h-full w-full">
          {innerMotion}
        </div>
      </li>
    );
  }

  if (as === 'article') {
    return (
      <article className={`relative ${className}`}>
        <div ref={cardRef} className="relative flex h-full w-full">
          {innerMotion}
        </div>
      </article>
    );
  }

  return (
    <div ref={cardRef} className={`relative ${className}`}>
      {innerMotion}
    </div>
  );
}

interface AppleRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  scale?: number;
  blur?: number;
  amount?: 'some' | 'all' | number;
}

/**
 * Scroll-scrubbed single-block reveal wrapper (convenience alias backed by AppleScrollRevealRow).
 */
export function AppleReveal({ children, className = '' }: AppleRevealProps) {
  return (
    <AppleScrollRevealRow className={className}>
      {children}
    </AppleScrollRevealRow>
  );
}

interface AppleStaggerGridProps {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'ol';
  staggerDelay?: number;
  delayChildren?: number;
  amount?: 'some' | 'all' | number;
}

/**
 * Bi-directional scroll-triggered stagger container (preserved for backwards compatibility).
 */
export function AppleStaggerGrid({
  children,
  className = '',
  as = 'div',
  staggerDelay = 0.08,
  delayChildren = 0.04,
  amount = 'some',
}: AppleStaggerGridProps) {
  const variants: Variants = {
    hidden: {
      opacity: 0,
      transition: { duration: 0.35, ease: APPLE_EASE },
    },
    visible: {
      opacity: 1,
      transition: {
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
      viewport={{ once: false, amount, margin: '-8% 0px -8% 0px' }}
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
 * Child item paired with AppleStaggerGrid (preserved for backwards compatibility).
 */
export function AppleStaggerItem({
  children,
  className = '',
  as = 'div',
}: AppleStaggerItemProps) {
  const variants: Variants = {
    hidden: {
      opacity: 0,
      y: 28,
      scale: 0.985,
      filter: 'blur(4px)',
      transition: { duration: 0.45, ease: APPLE_EASE },
    },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      filter: 'blur(0px)',
      transition: { duration: 0.65, ease: APPLE_EASE },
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
 * Always sits INSIDE `AppleScrollCard` so CSS hover lift never conflicts with Framer scroll motion.
 */
export function AppleGlassCard({
  children,
  className = '',
  as = 'article',
  highlightSweep = false,
  liftOnHover = true,
}: AppleGlassCardProps) {
  const { theme } = useTheme();

  const handleMouseMove = (event: MouseEvent<HTMLElement>) => {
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
    ? 'hover:-translate-y-1.5 hover:border-[#007AFF]/45 hover:shadow-[0_20px_44px_-12px_rgba(0,122,255,0.18)] dark:hover:border-[#0A84FF]/55 dark:hover:shadow-[0_20px_44px_-12px_rgba(10,132,255,0.28)]'
    : 'hover:border-[#007AFF]/40 dark:hover:border-[#0A84FF]/50';

  return (
    <Component
      onMouseMove={handleMouseMove}
      className={`glass-panel group relative overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${hoverClasses} ${className}`}
    >
      {/* Desktop-only cursor-tracking radial light sheen (--mouse-x / --mouse-y, 0 React re-renders) */}
      <div
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(320px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), var(--spotlight-primary), var(--spotlight-secondary) 45%, transparent 72%)',
        }}
        className="pointer-events-none absolute inset-0 z-0 hidden opacity-0 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)_and_(pointer:fine)]:block group-hover:opacity-100"
      />

      {/* Subtle periodic Apple-blue sheen sweep on featured cards */}
      {highlightSweep && (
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
