import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { APPLE_EASE, FADE_UP_ITEM, STAGGER_CONTAINER } from '../../utils/motion';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'weigh-in-billing',
    question: 'How does the shop weigh-in and per-kilogram billing work?',
    answer:
      'Every FreshPress service is billed transparently per kilogram (kg). When booking online, enter your estimated weight to preview your subtotal in PHP (₱). Once your laundry reaches our shop, staff weigh it on our calibrated scale and record the verified weight on your order so you always pay strictly for the actual load.',
  },
  {
    id: 'weight-difference',
    question:
      'What happens if my actual weight is different from my booking estimate?',
    answer:
      'If your verified shop-scale weight is heavier than your initial estimate, our system automatically calculates the exact balance due as a Partial payment—you can settle the difference via GCash or Cash on Delivery (COD), or instruct us to wash only the weight you already paid for. If your bag turns out lighter than estimated, the tracker automatically flags a Refund Due for the overpaid amount with full receipt history.',
  },
  {
    id: 'gcash-or-cod',
    question:
      'Can I settle remaining balances via GCash or COD upon delivery?',
    answer:
      'Yes! Both initial payments and post-weigh-in remaining balances can be settled through GCash—by uploading your screenshot receipt and reference number right on your order page—or via Cash on Delivery (COD) directly to your rider when your clean, folded clothes arrive at your doorstep.',
  },
  {
    id: 'confirm-or-dispute',
    question:
      "How do I confirm delivery or report an issue if my laundry hasn't arrived?",
    answer:
      'As soon as your order reaches Out for Delivery or Completed, a Two-Way Delivery Confirmation panel appears in your live order tracker. Tap "Confirm Received" to verify delivery and unlock your 5-star review, or tap "Report Non-Receipt" with a quick note to raise an immediate alert in our shop admin queue.',
  },
];

export default function LandingFaqSection() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);
  const prefersReducedMotion = useReducedMotion();

  const toggleItem = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="mx-auto w-[calc(100%-32px)] max-w-[1600px] scroll-mt-24 py-16 lg:w-[92%] lg:py-22"
    >
      <motion.div
        variants={STAGGER_CONTAINER}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.15 }}
        className="mx-auto max-w-3xl"
      >
        {/* Header */}
        <motion.div variants={FADE_UP_ITEM} className="text-center">
          <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold text-[#007AFF]">
            <HelpCircle className="h-3.5 w-3.5" />
            <span>FAQ</span>
          </span>
          <h2
            id="faq-heading"
            className="font-display mt-3.5 text-3xl font-extrabold tracking-[-0.025em] text-[#1D1D1F] sm:text-4xl"
          >
            Frequently Asked Questions
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#3A3A3C]">
            Everything you need to know about our per-kilo service.
          </p>
        </motion.div>

        {/* Accordion List */}
        <div className="mt-10 space-y-3.5">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `faq-panel-${item.id}`;
            const buttonId = `faq-button-${item.id}`;

            return (
              <motion.div
                key={item.id}
                variants={FADE_UP_ITEM}
                className={`glass-panel overflow-hidden rounded-2xl transition-colors ${
                  isOpen ? 'ring-1 ring-[#007AFF]/25' : ''
                }`}
              >
                <button
                  id={buttonId}
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/40 sm:px-6 sm:py-5"
                >
                  <span className="font-display text-[15px] font-bold tracking-tight text-[#1D1D1F] sm:text-base">
                    {item.question}
                  </span>
                  <motion.span
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{
                      duration: prefersReducedMotion ? 0 : 0.24,
                      ease: APPLE_EASE,
                    }}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      isOpen
                        ? 'bg-[#007AFF]/12 text-[#007AFF]'
                        : 'bg-slate-900/[0.05] text-[#6E6E73]'
                    }`}
                    aria-hidden="true"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </motion.span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 1 }
                          : { height: 0, opacity: 0 }
                      }
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { height: 0, opacity: 0 }
                      }
                      transition={{
                        duration: prefersReducedMotion ? 0 : 0.28,
                        ease: APPLE_EASE,
                      }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-slate-200/70 px-5 pt-3.5 pb-5 text-sm leading-relaxed text-[#3A3A3C] sm:px-6 sm:text-[15px]">
                        {item.answer}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </motion.div>
    </section>
  );
}
