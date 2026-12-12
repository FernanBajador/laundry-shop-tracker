import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  Check,
  CheckCircle2,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  APPLE_EASE,
  AppleGlassCard,
  AppleScrollCard,
  AppleScrollRevealRow,
} from './AppleMotion';

const TRACKING_STAGES = [
  'Pending',
  'Picked Up',
  'Washing',
  'Drying',
  'Folding',
  'Out for Delivery',
] as const;

export default function WhyFreshPressSection() {
  const prefersReducedMotion = useReducedMotion();
  const [activeStageIdx, setActiveStageIdx] = useState(2);

  // Calm auto-cycling 6-stage live pipeline demonstration (paused when reduced motion is enabled)
  useEffect(() => {
    if (prefersReducedMotion) {
      setActiveStageIdx(2);
      return;
    }

    const timer = window.setInterval(() => {
      setActiveStageIdx((prev) => (prev + 1) % TRACKING_STAGES.length);
    }, 1800);

    return () => window.clearInterval(timer);
  }, [prefersReducedMotion]);

  const progressFraction = activeStageIdx / (TRACKING_STAGES.length - 1);
  const currentStageLabel = TRACKING_STAGES[activeStageIdx];

  return (
    <section
      id="why-freshpress"
      aria-labelledby="why-freshpress-heading"
      className="relative z-10 isolate mx-auto w-[calc(100%-32px)] max-w-[1600px] scroll-mt-24 overflow-x-clip py-12 sm:py-16 lg:w-[92%] lg:py-24"
    >
      {/* Header */}
      <AppleScrollRevealRow className="mx-auto max-w-2xl text-center">
        <h2
          id="why-freshpress-heading"
          className="font-display text-3xl font-extrabold tracking-[-0.025em] text-[#1D1D1F] sm:text-4xl"
        >
          Why FreshPress
        </h2>
        <p className="mt-3 text-base leading-relaxed text-[#3A3A3C]">
          Built for real-world laundry tracking and customer peace of mind.
        </p>
      </AppleScrollRevealRow>

      {/* 3 Equal-Height Frosted Bento Cards */}
      <AppleScrollRevealRow className="mt-8 grid grid-cols-1 gap-5 sm:mt-12 sm:gap-6 md:grid-cols-3">
        {(progress) => (
          <>
            {/* Card 1: Transparent Shop Weigh-In */}
            <AppleScrollCard index={0} progress={progress} className="flex min-w-0">
              <AppleGlassCard
            as="article"
            className="flex h-full w-full min-w-0 flex-col justify-between rounded-3xl p-5 sm:p-7"
          >
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:-rotate-3 group-hover:bg-[#007AFF]/16 dark:group-hover:bg-[#0A84FF]/20">
                <Scale className="h-5 w-5" />
              </div>

              <h3 className="font-display mt-5 text-lg font-bold tracking-tight text-[#1D1D1F] transition-colors duration-300 group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]">
                Transparent Shop Weigh-In
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#3A3A3C]">
                Book with an estimated weight in kilograms, then get verified
                shop-scale billing upon arrival. Balances, partial top-ups, or
                refunds due update automatically with a full receipt history.
              </p>
            </div>

            {/* Concentric Inner Preview Well */}
            <div className="mt-6 rounded-2xl border border-slate-200/75 bg-slate-50/80 p-4 transition-colors duration-300 group-hover:border-[#007AFF]/25 dark:group-hover:border-[#0A84FF]/30">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#6E6E73]">
                  Booking Estimate
                </span>
                <span className="font-semibold text-[#2C2C2E] tabular-nums">
                  4.0 kg &bull; ₱180.00
                </span>
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>Shop Scale Verified</span>
                </span>
                <span className="font-bold text-[#007AFF] tabular-nums">
                  4.5 kg &bull; ₱202.50
                </span>
              </div>
            </div>
              </AppleGlassCard>
            </AppleScrollCard>

            {/* Card 2: Living 6-Stage Progress Card */}
            <AppleScrollCard index={1} progress={progress} className="flex min-w-0">
              <AppleGlassCard
            as="article"
            className="flex h-full w-full min-w-0 flex-col justify-between rounded-3xl p-5 sm:p-7"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:-rotate-3 group-hover:bg-[#007AFF]/16 dark:group-hover:bg-[#0A84FF]/20">
                  <Activity className="h-5 w-5" />
                </div>
                <span className="glass-pill rounded-xl px-2.5 py-1 font-mono text-[11px] font-semibold tracking-tight text-[#3A3A3C] transition-colors duration-300 group-hover:border-[#007AFF]/35 group-hover:text-[#007AFF] dark:group-hover:border-[#0A84FF]/45 dark:group-hover:text-[#0A84FF]">
                  LND-84A9F2C1
                </span>
              </div>

              <h3 className="font-display mt-5 text-lg font-bold tracking-tight text-[#1D1D1F] transition-colors duration-300 group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]">
                Real-Time 6-Stage Progress
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#3A3A3C]">
                Follow every load from pick-up to doorstep drop-off on any
                device with timestamped wash bay updates, rider details, and
                printable digital claim stubs.
              </p>
            </div>

            {/* Living Horizontal 6-Dot Progress Stepper */}
            <div
              aria-live="off"
              className="mt-6 rounded-2xl border border-slate-200/75 bg-slate-50/80 px-3 py-3.5 transition-colors duration-300 group-hover:border-[#007AFF]/25 dark:group-hover:border-[#0A84FF]/30 sm:p-4"
            >
              {/* Animated Active Stage Readout */}
              <div className="mb-3 flex items-center justify-between gap-2 text-[11px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="relative flex h-2 w-2 shrink-0">
                    {!prefersReducedMotion && (
                      <motion.span
                        animate={{ scale: [1, 2.1, 1], opacity: [0.7, 0, 0.7] }}
                        transition={{
                          duration: 1.8,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className="absolute inset-0 rounded-full bg-[#007AFF]"
                      />
                    )}
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#007AFF]" />
                  </span>
                  <span className="font-medium text-[#6E6E73]">Now:</span>
                  <div className="relative h-4 min-w-0 flex-1 overflow-hidden">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={currentStageLabel}
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 8 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: -8 }
                        }
                        transition={{ duration: 0.28, ease: APPLE_EASE }}
                        className="block truncate font-bold text-[#007AFF]"
                      >
                        {currentStageLabel}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                </div>
                <span className="shrink-0 font-semibold text-[#6E6E73] tabular-nums">
                  {activeStageIdx + 1} / {TRACKING_STAGES.length}
                </span>
              </div>

              <div className="relative flex items-start justify-between gap-1">
                {/* Connecting Track aligned to exact center of 1st and 6th dot */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[9px] right-[8.33%] left-[8.33%] h-0.5 overflow-hidden rounded-full bg-slate-200/90 dark:bg-white/10"
                >
                  <motion.div
                    initial={false}
                    animate={{ scaleX: progressFraction }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 160, damping: 24 }
                    }
                    className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#007AFF] to-[#38BDF8]"
                  />
                </div>

                {TRACKING_STAGES.map((label, idx) => {
                  const isDone = idx < activeStageIdx;
                  const isActive = idx === activeStageIdx;

                  return (
                    <div
                      key={label}
                      className="relative z-10 flex min-w-0 flex-1 flex-col items-center text-center"
                    >
                      <span className="relative flex h-[18px] w-[18px] items-center justify-center">
                        {/* Soft Pulsing Halo Ring on Active Stage */}
                        {isActive && !prefersReducedMotion && (
                          <motion.span
                            aria-hidden="true"
                            animate={{
                              scale: [1, 1.9, 1],
                              opacity: [0.5, 0, 0.5],
                            }}
                            transition={{
                              duration: 1.8,
                              repeat: Infinity,
                              ease: 'easeInOut',
                            }}
                            className="pointer-events-none absolute inset-0 rounded-full bg-[#007AFF]/35"
                          />
                        )}

                        <motion.span
                          animate={{ scale: isActive ? 1.08 : 1 }}
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 360, damping: 24 }
                          }
                          className={`relative z-10 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 transition-colors duration-300 ${
                            isDone
                              ? 'border-[#007AFF] bg-[#007AFF] text-white'
                              : isActive
                                ? 'border-[#007AFF] bg-white'
                                : 'border-slate-300 bg-white dark:border-slate-600'
                          }`}
                        >
                          {isDone && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                          {isActive && (
                            <span className="h-2 w-2 rounded-full bg-[#007AFF]" />
                          )}
                        </motion.span>
                      </span>

                      <span
                        className={`mt-2 block w-full break-words text-[9px] leading-[1.2] font-semibold transition-colors duration-300 sm:text-[9.5px] ${
                          isActive
                            ? 'text-[#007AFF]'
                            : isDone
                              ? 'text-[#1D1D1F]'
                              : 'text-[#6E6E73]'
                        }`}
                      >
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
              </AppleGlassCard>
            </AppleScrollCard>

            {/* Card 3: Two-Way Delivery Confirmation */}
            <AppleScrollCard index={2} progress={progress} className="flex min-w-0">
              <AppleGlassCard
            as="article"
            className="flex h-full w-full min-w-0 flex-col justify-between rounded-3xl p-5 sm:p-7"
          >
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:-rotate-3 group-hover:bg-emerald-500/20 dark:text-emerald-400">
                <ShieldCheck className="h-5 w-5" />
              </div>

              <h3 className="font-display mt-5 text-lg font-bold tracking-tight text-[#1D1D1F] transition-colors duration-300 group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]">
                Two-Way Delivery Confirmation
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#3A3A3C]">
                Verify receipt of your freshly folded clothes directly inside
                the live order tracker&mdash;or flag a non-receipt dispute in
                one tap so our shop team can investigate immediately.
              </p>
            </div>

            {/* Concentric Inner Verification Preview */}
            <div className="mt-6 rounded-2xl border border-slate-200/75 bg-slate-50/80 p-4 transition-colors duration-300 group-hover:border-[#007AFF]/25 dark:group-hover:border-[#0A84FF]/30">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Confirm Received</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>Dispute Protection</span>
                </span>
              </div>
              <p className="mt-2.5 text-[11.5px] text-[#6E6E73]">
                Logged with customer timestamp on every completed delivery.
              </p>
            </div>
              </AppleGlassCard>
            </AppleScrollCard>
          </>
        )}
      </AppleScrollRevealRow>
    </section>
  );
}
