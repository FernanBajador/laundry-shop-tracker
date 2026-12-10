import { type PointerEvent, useState } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { APPLE_EASE } from './AppleMotion';

const PRIMARY_HERO_SRC = `${import.meta.env.BASE_URL}images/hero-laundry.png.webp`;
const FALLBACK_HERO_SRC = `${import.meta.env.BASE_URL}images/hero-laundry.png`;

interface InteractiveWasherHeroProps {
  scrollYProgress?: MotionValue<number>;
}

export default function InteractiveWasherHero({
  scrollYProgress,
}: InteractiveWasherHeroProps) {
  const { theme } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const [imgSrc, setImgSrc] = useState(PRIMARY_HERO_SRC);

  const fallbackProgress = useMotionValue(0);
  const progress = scrollYProgress ?? fallbackProgress;

  // Scroll-linked Apple parallax depth (GPU transform only)
  const parallaxY = useTransform(progress, [0, 1], [0, -36]);
  const parallaxScale = useTransform(progress, [0, 1], [1, 1.04]);

  // Smooth, subtle 3D mouse-tracking tilt capped gently at ±5deg (fine-pointer desktop only)
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, {
    stiffness: 220,
    damping: 22,
    mass: 0.6,
  });
  const rotateY = useSpring(rawRotateY, {
    stiffness: 220,
    damping: 22,
    mass: 0.6,
  });

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const normalizedX = (event.clientX - rect.left) / rect.width - 0.5;
    const normalizedY = (event.clientY - rect.top) / rect.height - 0.5;
    rawRotateY.set(Math.max(-5, Math.min(5, normalizedX * 10)));
    rawRotateX.set(Math.max(-5, Math.min(5, -normalizedY * 10)));
  };

  const handlePointerLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
  };

  const ambientGlowStyle =
    theme === 'dark'
      ? {
          background:
            'radial-gradient(circle at 50% 52%, rgba(148, 163, 184, 0.22) 0%, rgba(10, 132, 255, 0.16) 40%, transparent 72%)',
        }
      : theme === 'glass'
        ? {
            background:
              'radial-gradient(circle at 50% 52%, rgba(56, 189, 248, 0.18) 0%, rgba(0, 122, 255, 0.10) 42%, transparent 72%)',
          }
        : {
            background:
              'radial-gradient(circle at 50% 52%, rgba(0, 122, 255, 0.08) 0%, rgba(148, 163, 184, 0.06) 44%, transparent 72%)',
          };

  return (
    <div className="relative flex w-full min-w-0 items-center justify-center overflow-visible lg:justify-start">
      <div className="relative flex w-full max-w-[680px] select-none items-center justify-center overflow-visible">
        {/* Subtle Theme-Adaptive Soft Radial Ambient Glow with Gentle Pulse */}
        <motion.div
          aria-hidden="true"
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  scale: [1, 1.06, 1],
                  opacity: [0.82, 1, 0.82],
                }
          }
          transition={
            prefersReducedMotion
              ? undefined
              : {
                  duration: 6,
                  ease: 'easeInOut',
                  repeat: Infinity,
                }
          }
          className="pointer-events-none absolute inset-[-6%] z-0 rounded-full blur-3xl"
          style={ambientGlowStyle}
        />

        {/* Soft Ground Contact Shadow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[3%] z-0 h-10 w-[72%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(15,23,42,0.18)_0%,transparent_72%)] blur-xl dark:bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.55)_0%,transparent_72%)]"
        />

        {/* Clean Transparent 3D FreshPress Laundry Basket Artwork (Zero overlays) */}
        <motion.div
          style={
            prefersReducedMotion
              ? undefined
              : {
                  y: parallaxY,
                  scale: parallaxScale,
                }
          }
          className="relative z-10 flex w-full items-center justify-center overflow-visible lg:justify-start"
        >
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0.25 }
                : { duration: 0.78, delay: 0.18, ease: APPLE_EASE }
            }
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            className="group flex w-full items-center justify-center overflow-visible transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-[1.03] motion-reduce:hover:scale-100 lg:justify-start"
          >
            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : {
                      rotateX,
                      rotateY,
                      transformPerspective: 1100,
                    }
              }
              className="flex w-full items-center justify-center overflow-visible will-change-transform lg:justify-start"
            >
              <motion.img
                src={imgSrc}
                alt="FreshPress freshly folded laundry basket ready for doorstep delivery"
                loading="eager"
                decoding="async"
                draggable={false}
                onError={() => {
                  if (imgSrc !== FALLBACK_HERO_SRC) {
                    setImgSrc(FALLBACK_HERO_SRC);
                  }
                }}
                animate={
                  prefersReducedMotion
                    ? undefined
                    : {
                        y: [0, -8, 0],
                      }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : {
                        duration: 5,
                        ease: 'easeInOut',
                        repeat: Infinity,
                      }
                }
                className="h-auto w-full max-w-[680px] origin-center object-contain transition-[filter] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] drop-shadow-[0_24px_40px_rgba(15,23,42,0.14)] group-hover:drop-shadow-[0_34px_56px_rgba(0,122,255,0.22)] lg:scale-[1.12] dark:drop-shadow-[0_28px_48px_rgba(0,0,0,0.55)] dark:group-hover:drop-shadow-[0_36px_62px_rgba(10,132,255,0.28)]"
              />
            </motion.div>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}
