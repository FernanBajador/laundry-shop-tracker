import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useTheme } from '../../context/ThemeContext';
import { APPLE_EASE } from '../../utils/motion';

const PRIMARY_HERO_SRC = `${import.meta.env.BASE_URL}images/hero-laundry.png.webp`;
const FALLBACK_HERO_SRC = `${import.meta.env.BASE_URL}images/hero-laundry.png`;

export default function InteractiveWasherHero() {
  const { theme } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const [imgSrc, setImgSrc] = useState(PRIMARY_HERO_SRC);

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
        {/* Subtle Theme-Adaptive Soft Radial Ambient Glow (Zero hard borders) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[-6%] z-0 rounded-full blur-3xl"
          style={ambientGlowStyle}
        />

        {/* Soft Ground Contact Shadow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[3%] z-0 h-10 w-[72%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(15,23,42,0.18)_0%,transparent_72%)] blur-xl dark:bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.55)_0%,transparent_72%)]"
        />

        {/* Clean Transparent 3D FreshPress Laundry Basket Artwork with Gentle Idle Float */}
        <motion.div
          initial={
            prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }
          }
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.6, ease: APPLE_EASE }}
          className="relative z-10 flex w-full items-center justify-center overflow-visible lg:justify-start"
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
                    duration: 5.5,
                    ease: 'easeInOut',
                    repeat: Infinity,
                  }
            }
            className="h-auto w-full max-w-[680px] origin-center object-contain drop-shadow-[0_24px_40px_rgba(15,23,42,0.14)] lg:scale-[1.12] dark:drop-shadow-[0_28px_48px_rgba(0,0,0,0.55)]"
          />
        </motion.div>
      </div>
    </div>
  );
}
