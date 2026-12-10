import { motion } from 'framer-motion';
import {
  Activity,
  Check,
  CheckCircle2,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { FADE_UP_ITEM, STAGGER_CONTAINER } from '../../utils/motion';

const TRACKING_STAGES = [
  { label: 'Pending', state: 'done' },
  { label: 'Picked Up', state: 'done' },
  { label: 'Washing', state: 'active' },
  { label: 'Drying', state: 'upcoming' },
  { label: 'Folding', state: 'upcoming' },
  { label: 'Out for Delivery', state: 'upcoming' },
] as const;

export default function WhyFreshPressSection() {
  return (
    <section
      id="why-freshpress"
      aria-labelledby="why-freshpress-heading"
      className="mx-auto w-[calc(100%-32px)] max-w-[1600px] scroll-mt-24 py-14 lg:w-[92%] lg:py-20"
    >
      <motion.div
        variants={STAGGER_CONTAINER}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.15 }}
      >
        {/* Header */}
        <motion.div
          variants={FADE_UP_ITEM}
          className="mx-auto max-w-2xl text-center"
        >
          <span className="glass-pill inline-flex items-center rounded-full px-3.5 py-1 text-xs font-semibold text-[#007AFF]">
            Why FreshPress
          </span>
          <h2
            id="why-freshpress-heading"
            className="font-display mt-3.5 text-3xl font-extrabold tracking-[-0.025em] text-[#1D1D1F] sm:text-4xl"
          >
            Why FreshPress
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#3A3A3C]">
            Built for real-world laundry tracking and customer peace of mind.
          </p>
        </motion.div>

        {/* 3 Equal-Height Frosted Bento Cards */}
        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {/* Card 1: Transparent Shop Weigh-In */}
          <motion.article
            variants={FADE_UP_ITEM}
            className="glass-panel flex min-w-0 flex-col justify-between rounded-3xl p-6 transition duration-300 hover:-translate-y-0.5 sm:p-7"
          >
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF]">
                <Scale className="h-5 w-5" />
              </div>

              <h3 className="font-display mt-5 text-lg font-bold tracking-tight text-[#1D1D1F]">
                Transparent Shop Weigh-In
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#3A3A3C]">
                Book with an estimated weight in kilograms, then get verified
                shop-scale billing upon arrival. Balances, partial top-ups, or
                refunds due update automatically with a full receipt history.
              </p>
            </div>

            {/* Concentric Inner Preview Well */}
            <div className="mt-6 rounded-2xl border border-slate-200/75 bg-slate-50/80 p-4">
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
          </motion.article>

          {/* Card 2: Real-Time 6-Stage Progress */}
          <motion.article
            variants={FADE_UP_ITEM}
            className="glass-panel flex min-w-0 flex-col justify-between rounded-3xl p-6 transition duration-300 hover:-translate-y-0.5 sm:p-7"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF]">
                  <Activity className="h-5 w-5" />
                </div>
                <span className="glass-pill rounded-xl px-2.5 py-1 font-mono text-[11px] font-semibold tracking-tight text-[#3A3A3C]">
                  LND-84A9F2C1
                </span>
              </div>

              <h3 className="font-display mt-5 text-lg font-bold tracking-tight text-[#1D1D1F]">
                Real-Time 6-Stage Progress
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#3A3A3C]">
                Follow every load from pick-up to doorstep drop-off on any
                device with timestamped wash bay updates, rider details, and
                printable digital claim stubs.
              </p>
            </div>

            {/* Compact Visual Horizontal 6-Dot Progress Stepper */}
            <div className="mt-6 rounded-2xl border border-slate-200/75 bg-slate-50/80 px-3 py-3.5 sm:p-4">
              <div className="relative flex items-start justify-between gap-1">
                {/* Connecting Track aligned to exact center of 1st and 6th dot */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[9px] right-[8.33%] left-[8.33%] h-0.5 overflow-hidden rounded-full bg-slate-200/90 dark:bg-white/10"
                >
                  <div className="h-full w-[40%] rounded-full bg-[#007AFF]" />
                </div>

                {TRACKING_STAGES.map((stage) => (
                  <div
                    key={stage.label}
                    className="relative z-10 flex min-w-0 flex-1 flex-col items-center text-center"
                  >
                    <span
                      className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 transition ${
                        stage.state === 'done'
                          ? 'border-[#007AFF] bg-[#007AFF] text-white'
                          : stage.state === 'active'
                            ? 'border-[#007AFF] bg-white ring-4 ring-[#007AFF]/20'
                            : 'border-slate-300 bg-white dark:border-slate-600'
                      }`}
                    >
                      {stage.state === 'done' && (
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      )}
                      {stage.state === 'active' && (
                        <span className="h-2 w-2 rounded-full bg-[#007AFF]" />
                      )}
                    </span>
                    <span
                      className={`mt-2 block w-full break-words text-[9px] leading-[1.2] font-semibold sm:text-[9.5px] ${
                        stage.state === 'active'
                          ? 'text-[#007AFF]'
                          : stage.state === 'done'
                            ? 'text-[#1D1D1F]'
                            : 'text-[#6E6E73]'
                      }`}
                    >
                      {stage.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </motion.article>

          {/* Card 3: Two-Way Delivery Confirmation */}
          <motion.article
            variants={FADE_UP_ITEM}
            className="glass-panel flex min-w-0 flex-col justify-between rounded-3xl p-6 transition duration-300 hover:-translate-y-0.5 sm:p-7"
          >
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-5 w-5" />
              </div>

              <h3 className="font-display mt-5 text-lg font-bold tracking-tight text-[#1D1D1F]">
                Two-Way Delivery Confirmation
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#3A3A3C]">
                Verify receipt of your freshly folded clothes directly inside
                the live order tracker&mdash;or flag a non-receipt dispute in
                one tap so our shop team can investigate immediately.
              </p>
            </div>

            {/* Concentric Inner Verification Preview */}
            <div className="mt-6 rounded-2xl border border-slate-200/75 bg-slate-50/80 p-4">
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
          </motion.article>
        </div>
      </motion.div>
    </section>
  );
}
