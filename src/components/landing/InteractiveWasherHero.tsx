import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type AnimationPlaybackControls,
} from 'framer-motion';
import { Layers, RotateCcw } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { APPLE_EASE, SPRING_SCROLL_WASHER } from '../../utils/motion';

type CalloutId = 'control' | 'door' | 'motor' | 'suspension';

interface CalloutSpec {
  id: CalloutId;
  label: string;
  tag: string;
  detail: string;
  /** Pill positioning inside the aspect-[16/10] stage */
  pillPosClass: string;
  /** Popover anchor relative to the pill */
  popoverPosClass: string;
  /** Hairline origin near the pill edge in 1000x625 viewBox */
  fromX: number;
  fromY: number;
  /** Exact target part coordinate on washer-exploded.png in 1000x625 viewBox */
  targetX: number;
  targetY: number;
}

const CALLOUT_SPECS: readonly CalloutSpec[] = [
  {
    id: 'control',
    label: 'Smart Control Module',
    tag: 'PCB & OLED',
    detail:
      'Conformal-coated inverter logic board with optical load sensing and live cycle telemetry.',
    pillPosClass: 'top-[7%] left-[8%]',
    popoverPosClass: 'top-full left-0 mt-2',
    fromX: 240,
    fromY: 74,
    targetX: 348,
    targetY: 180,
  },
  {
    id: 'door',
    label: 'Tempered Glass Door',
    tag: 'Borosilicate + EPDM',
    detail:
      'Dual-curved thermal glass dome framed in anodized alloy with a watertight antimicrobial seal.',
    pillPosClass: 'top-[34%] left-[1%]',
    popoverPosClass: 'top-full left-0 mt-2',
    fromX: 165,
    fromY: 238,
    targetX: 220,
    targetY: 305,
  },
  {
    id: 'motor',
    label: 'Direct Motion Motor',
    tag: '36-Pole Inverter DD',
    detail:
      'Beltless direct-drive stator coupled straight to the stainless shaft for 46 dB whisper cycles.',
    pillPosClass: 'top-[10%] right-[3%]',
    popoverPosClass: 'top-full right-0 mt-2',
    fromX: 810,
    fromY: 96,
    targetX: 692,
    targetY: 240,
  },
  {
    id: 'suspension',
    label: 'Shock Absorption Suspension',
    tag: 'Dual Piston Dampers',
    detail:
      'Tuned helical steel springs and hydraulic dampers isolate 1,200 RPM high-spin vibration.',
    pillPosClass: 'bottom-[13%] right-[2%]',
    popoverPosClass: 'bottom-full right-0 mb-2',
    fromX: 770,
    fromY: 518,
    targetX: 616,
    targetY: 425,
  },
] as const;

const WASHER_ASSEMBLED_SRC = `${import.meta.env.BASE_URL}images/washer-assembled.png`;
const WASHER_EXPLODED_SRC = `${import.meta.env.BASE_URL}images/washer-exploded.png`;

interface InteractiveWasherHeroProps {
  heroRef?: RefObject<HTMLElement | null>;
}

export default function InteractiveWasherHero({
  heroRef,
}: InteractiveWasherHeroProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const prefersReducedMotion = useReducedMotion();
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  // Scroll-linked parallax & gentle disassembly response (hybrid non-fighting)
  const { scrollYProgress } = useScroll({
    target: heroRef ?? stageContainerRef,
    offset: ['start start', 'end start'],
  });
  const smoothScroll = useSpring(scrollYProgress, SPRING_SCROLL_WASHER);

  const stageY = useTransform(
    smoothScroll,
    [0, 1],
    [0, prefersReducedMotion ? 0 : -42],
  );
  const stageScale = useTransform(
    smoothScroll,
    [0, 0.55, 1],
    [1, prefersReducedMotion ? 1 : 1.03, prefersReducedMotion ? 1 : 0.985],
  );
  const shadowOpacity = useTransform(
    smoothScroll,
    [0, 0.55, 1],
    [0.16, 0.24, 0.08],
  );
  const shadowScale = useTransform(
    smoothScroll,
    [0, 0.55, 1],
    [1, 1.08, 0.92],
  );

  // Exploded progress 0..100 (animates smoothly 0 -> 100 over 1.2s on mount)
  const [explodeProgress, setExplodeProgress] = useState<number>(
    prefersReducedMotion ? 100 : 0,
  );
  const progressRef = useRef<number>(prefersReducedMotion ? 100 : 0);
  const progressAnimRef = useRef<AnimationPlaybackControls | null>(null);
  const manualLockRef = useRef<boolean>(false);
  const hasScrolledRef = useRef<boolean>(false);

  const [activeCallout, setActiveCallout] = useState<CalloutId | null>(null);

  const animateProgressTo = useCallback(
    (target: number, durationSec = 0.85) => {
      const clamped = Math.max(0, Math.min(100, target));
      progressAnimRef.current?.stop();

      if (prefersReducedMotion) {
        progressRef.current = clamped;
        setExplodeProgress(clamped);
        return;
      }

      const from = progressRef.current;
      if (Math.abs(from - clamped) < 0.4) {
        progressRef.current = clamped;
        setExplodeProgress(clamped);
        return;
      }

      progressAnimRef.current = animate(from, clamped, {
        duration: durationSec,
        ease: APPLE_EASE,
        onUpdate: (latest) => {
          progressRef.current = latest;
          setExplodeProgress(latest);
        },
        onComplete: () => {
          progressRef.current = clamped;
          setExplodeProgress(clamped);
        },
      });
    },
    [prefersReducedMotion],
  );

  // Smooth initial mount reveal 0% -> 100% over 1.2s with APPLE_EASE
  useEffect(() => {
    if (prefersReducedMotion) {
      progressRef.current = 100;
      setExplodeProgress(100);
      return;
    }

    const timer = window.setTimeout(() => {
      if (!manualLockRef.current && !hasScrolledRef.current) {
        animateProgressTo(100, 1.2);
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      progressAnimRef.current?.stop();
    };
  }, [animateProgressTo, prefersReducedMotion]);

  // Gently link scroll progress to exploded disassembly while user has not manually locked slider
  useEffect(() => {
    if (prefersReducedMotion) return;

    const unsubscribe = smoothScroll.on('change', (latest) => {
      if (manualLockRef.current) return;

      if (latest > 0.015) {
        hasScrolledRef.current = true;
        progressAnimRef.current?.stop();
        const t = Math.max(0, Math.min(1, (latest - 0.015) / 0.65));
        const nextProgress = 100 - t * 88; // smoothly morphs 100% -> 12% as hero scrolls up
        progressRef.current = nextProgress;
        setExplodeProgress(nextProgress);
      } else if (hasScrolledRef.current) {
        progressAnimRef.current?.stop();
        progressRef.current = 100;
        setExplodeProgress(100);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [prefersReducedMotion, smoothScroll]);

  const handleSliderChange = (value: number) => {
    manualLockRef.current = true;
    progressAnimRef.current?.stop();
    progressRef.current = value;
    setExplodeProgress(value);
  };

  const handleToggleReassemble = () => {
    manualLockRef.current = true;
    if (explodeProgress > 0) {
      setActiveCallout(null);
      animateProgressTo(0, 0.95);
    } else {
      animateProgressTo(100, 1.05);
    }
  };

  // Exact PNG morph interpolations
  const clampedProgress = Math.max(0, Math.min(100, explodeProgress));
  const roundedProgress = Math.round(clampedProgress);

  // washer-assembled.png: opacity 1 (at 0%) -> 0 (at 65%), scale 0.98 -> 1.03
  const assembledOpacity = Math.max(0, Math.min(1, 1 - clampedProgress / 65));
  const assembledScale = 0.98 + (clampedProgress / 100) * 0.05;

  // washer-exploded.png: opacity 0 (at 20%) -> 1 (at 100%), scale 0.94 -> 1.00
  const explodedOpacity = Math.max(
    0,
    Math.min(1, (clampedProgress - 20) / 80),
  );
  const explodedScale = 0.94 + (clampedProgress / 100) * 0.06;

  // Desktop callouts & leader lines fade in smoothly at >= 50%
  const showCallouts = clampedProgress >= 50;

  const activeMobileSpec =
    CALLOUT_SPECS.find((spot) => spot.id === activeCallout) ?? null;

  return (
    <div
      ref={stageContainerRef}
      className="relative flex w-full min-w-0 flex-col items-center justify-center"
    >
      {/* ====================================================================
          LARGE TRANSPARENT WASHER STAGE (max-w-[860px] xl:max-w-[960px] aspect-[16/10])
      ==================================================================== */}
      <motion.div
        style={{ y: stageY, scale: stageScale }}
        className="relative flex aspect-[16/10] w-full max-w-[860px] select-none items-center justify-center xl:max-w-[960px]"
      >
        {/* Dark Mode Studio Backlight Spotlight (ensures dark graphite washer silhouette pops against #0B0F17) */}
        {isDark && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[-6%] z-0 rounded-full blur-2xl"
            style={{
              background:
                'radial-gradient(circle at 50% 52%, rgba(148, 163, 184, 0.24) 0%, rgba(10, 132, 255, 0.14) 38%, transparent 72%)',
            }}
          />
        )}

        {/* Scroll-Responsive Ambient Studio Floor Shadow */}
        <motion.div
          aria-hidden="true"
          style={{ opacity: shadowOpacity, scale: shadowScale }}
          className="pointer-events-none absolute bottom-[6%] z-0 h-[14%] w-[64%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(15,23,42,0.38)_0%,rgba(0,122,255,0.14)_45%,transparent_75%)] blur-2xl dark:bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.65)_0%,rgba(10,132,255,0.22)_45%,transparent_75%)]"
        />

        {/* Transparent PNG 1: Assembled Washer (floats directly on #F5F5F7) */}
        <motion.img
          src={WASHER_ASSEMBLED_SRC}
          alt="FreshPress flagship front-load washing machine assembled"
          loading="eager"
          decoding="async"
          draggable={false}
          initial={false}
          animate={{
            opacity: assembledOpacity,
            scale: assembledScale,
          }}
          transition={{ duration: 0.08, ease: 'linear' }}
          className="pointer-events-none absolute z-10 h-[96%] w-[96%] object-contain"
        />

        {/* Transparent PNG 2: Exploded Anatomy Washer */}
        <motion.img
          src={WASHER_EXPLODED_SRC}
          alt="FreshPress flagship front-load washing machine exploded 3D anatomy"
          loading="eager"
          decoding="async"
          draggable={false}
          initial={false}
          animate={{
            opacity: explodedOpacity,
            scale: explodedScale,
          }}
          transition={{ duration: 0.08, ease: 'linear' }}
          className="pointer-events-none absolute z-10 h-[96%] w-[96%] object-contain"
        />

        {/* ==================================================================
            DESKTOP HAIRLINE LEADER LINES + CLEAN FROSTED PILLS (hidden lg:block)
        ================================================================== */}
        <motion.div
          aria-hidden={!showCallouts}
          animate={{ opacity: showCallouts ? 1 : 0 }}
          transition={{ duration: 0.32, ease: APPLE_EASE }}
          className={`hidden lg:block absolute inset-0 z-20 ${showCallouts ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
        >
          {/* Crisp SVG Hairline Leader Overlay (16:10 -> 1000x625) */}
          <svg
            viewBox="0 0 1000 625"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            {CALLOUT_SPECS.map((spot) => {
              const isSelected = activeCallout === spot.id;
              const accentStroke = isDark ? '#0A84FF' : '#007AFF';
              const idleStroke = isDark ? '#64748B' : '#94A3B8';
              return (
                <g key={spot.id}>
                  <line
                    x1={spot.fromX}
                    y1={spot.fromY}
                    x2={spot.targetX}
                    y2={spot.targetY}
                    stroke={isSelected ? accentStroke : idleStroke}
                    strokeWidth={isSelected ? 1.6 : 1.25}
                    strokeOpacity={isSelected ? 0.98 : isDark ? 0.85 : 0.8}
                  />
                  <circle
                    cx={spot.targetX}
                    cy={spot.targetY}
                    r={isSelected ? 8 : 5.5}
                    fill={accentStroke}
                    fillOpacity={isSelected ? 0.28 : 0.18}
                  />
                  <circle
                    cx={spot.targetX}
                    cy={spot.targetY}
                    r={3.5}
                    fill={accentStroke}
                    stroke={isDark ? '#161B26' : '#FFFFFF'}
                    strokeWidth={1.3}
                  />
                </g>
              );
            })}
          </svg>

          {/* 4 Clean Frosted Callout Pills + Floating Popover Tooltips */}
          {CALLOUT_SPECS.map((spot) => {
            const isSelected = activeCallout === spot.id;

            return (
              <div
                key={spot.id}
                onMouseEnter={() => setActiveCallout(spot.id)}
                onMouseLeave={() =>
                  setActiveCallout((prev) => (prev === spot.id ? null : prev))
                }
                className={`absolute flex flex-col ${spot.pillPosClass}`}
              >
                <button
                  type="button"
                  tabIndex={showCallouts ? 0 : -1}
                  onClick={() =>
                    setActiveCallout((prev) =>
                      prev === spot.id ? null : spot.id,
                    )
                  }
                  aria-expanded={isSelected}
                  className={`inline-flex items-center rounded-xl border px-4 py-2 text-[13.5px] font-medium whitespace-nowrap transition-all active:scale-[0.97] ${
                    isSelected
                      ? 'border-[#007AFF]/45 bg-white/95 text-[#007AFF] shadow-[0_10px_24px_rgba(0,122,255,0.18)] ring-2 ring-[#007AFF]/15 dark:border-[#0A84FF]/55 dark:bg-[#1E2534] dark:text-[#0A84FF] dark:shadow-[0_10px_28px_rgba(10,132,255,0.28)] dark:ring-[#0A84FF]/25'
                      : 'glass-pill text-[#1D1D1F] dark:text-[#F5F5F7]'
                  }`}
                >
                  <span>{spot.label}</span>
                </button>

                {/* Absolutely Positioned Floating Glass Spec Popover (Zero Height Shift) */}
                <AnimatePresence>
                  {isSelected && (
                    <motion.div
                      initial={{ opacity: 0, y: 4, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 3, scale: 0.97 }}
                      transition={{ duration: 0.16, ease: APPLE_EASE }}
                      className={`glass-panel pointer-events-none absolute z-30 w-64 rounded-2xl p-3 text-left ${spot.popoverPosClass}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-bold text-[#1D1D1F]">
                          {spot.label}
                        </span>
                        <span className="rounded-full bg-[#007AFF]/12 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#007AFF]">
                          {spot.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-[12px] leading-snug text-[#3A3A3C]">
                        {spot.detail}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </motion.div>
      </motion.div>

      {/* ====================================================================
          MOBILE / TABLET TAP PILLS (< lg, clean flex-wrap row below stage)
      ==================================================================== */}
      <div className="mt-2 flex w-full flex-col items-center lg:hidden">
        <div
          role="group"
          aria-label="Inspect washer components"
          className="flex flex-wrap items-center justify-center gap-1.5"
        >
          {CALLOUT_SPECS.map((spot) => {
            const isSelected = activeCallout === spot.id;
            return (
              <button
                key={spot.id}
                type="button"
                onClick={() =>
                  setActiveCallout((prev) =>
                    prev === spot.id ? null : spot.id,
                  )
                }
                aria-pressed={isSelected}
                className={`inline-flex items-center rounded-xl border px-3 py-1.5 text-[12px] font-medium transition-all active:scale-[0.97] ${
                  isSelected
                    ? 'border-[#007AFF]/45 bg-white/95 text-[#007AFF] shadow-xs ring-2 ring-[#007AFF]/15 dark:border-[#0A84FF]/55 dark:bg-[#1E2534] dark:text-[#0A84FF]'
                    : 'glass-pill text-[#1D1D1F] dark:text-[#F5F5F7]'
                }`}
              >
                <span>{spot.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence>
          {activeMobileSpec && (
            <motion.div
              key={activeMobileSpec.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -3 }}
              transition={{ duration: 0.16, ease: APPLE_EASE }}
              className="glass-panel mt-2 w-full max-w-[460px] rounded-2xl px-3.5 py-2.5 text-left"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1D1D1F]">
                  {activeMobileSpec.label}
                </span>
                <span className="rounded-full bg-[#007AFF]/12 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#007AFF]">
                  {activeMobileSpec.tag}
                </span>
              </div>
              <p className="mt-1 text-xs leading-snug text-[#3A3A3C]">
                {activeMobileSpec.detail}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ====================================================================
          CLEAN SINGLE-ROW CONTROL DOCK (Exploded View Slider + Reassemble/Explode)
      ==================================================================== */}
      <div className="nav-glass z-20 mt-3 mb-4 inline-flex max-w-full flex-wrap items-center justify-center gap-4 rounded-3xl px-6 py-3 sm:flex-nowrap sm:gap-6 lg:-mt-4">
        {/* 1) Icon + "Exploded View" + smooth Apple Blue range slider */}
        <div className="flex items-center gap-2.5">
          <Layers className="h-4 w-4 shrink-0 text-[#007AFF]" />
          <label
            htmlFor="washer-explode-slider"
            className="text-[13.5px] font-semibold whitespace-nowrap text-[#1D1D1F]"
          >
            Exploded View
          </label>
          <input
            id="washer-explode-slider"
            type="range"
            min={0}
            max={100}
            step={1}
            value={roundedProgress}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            aria-label="Exploded view percentage"
            className="apple-range w-36 cursor-pointer sm:w-48"
          />
        </div>

        {/* 2) Vertical Hairline Divider */}
        <span
          aria-hidden="true"
          className="hidden h-5 w-px bg-slate-200/80 dark:bg-white/12 sm:block"
        />

        {/* 3) "Reassemble" / "Explode" Toggle Button */}
        <button
          type="button"
          onClick={handleToggleReassemble}
          className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-[13.5px] font-semibold whitespace-nowrap text-[#1D1D1F] transition-all hover:text-[#007AFF] active:scale-[0.97]"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[#6E6E73]" />
          <span>{roundedProgress === 0 ? 'Explode' : 'Reassemble'}</span>
        </button>
      </div>
    </div>
  );
}
