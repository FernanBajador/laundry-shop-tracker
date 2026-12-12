import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Lock, LogIn, Sparkles, X } from 'lucide-react';
import { SPRING_SNAPPY } from '../utils/motion';

interface GuestPromptModalProps {
  open: boolean;
  actionLabel?: string;
  onClose: () => void;
}

export default function GuestPromptModal({
  open,
  actionLabel,
  onClose,
}: GuestPromptModalProps) {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  const handleGoToRegister = () => {
    onClose();
    navigate('/register', { state: { exitGuest: true } });
  };

  const handleGoToLogin = () => {
    onClose();
    navigate('/login', { state: { exitGuest: true } });
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="guest-prompt-modal-title"
          aria-describedby="guest-prompt-modal-description"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden"
        >
          {/* Frosted Backdrop */}
          <motion.div
            key="guest-prompt-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm dark:bg-black/65"
          />

          {/* Frosted Glass Dialog Card */}
          <motion.div
            key="guest-prompt-card"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={SPRING_SNAPPY}
            className="glass-panel glass-panel-dense relative z-10 w-full max-w-md overflow-hidden rounded-3xl p-6 shadow-[0_24px_64px_rgba(15,23,42,0.22)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.65)] sm:p-7"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-[#3A3A3C] transition hover:bg-white hover:text-[#1D1D1F] active:scale-[0.97]"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Icon Badge */}
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF] ring-1 ring-[#007AFF]/20">
              <Lock className="h-5 w-5" />
            </div>

            {actionLabel && (
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-2.5 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-500/25 dark:text-amber-300">
                <Sparkles className="h-3 w-3 shrink-0" />
                <span>Action requires an account: {actionLabel}</span>
              </span>
            )}

            <h2
              id="guest-prompt-modal-title"
              className="font-display mt-3.5 text-xl font-extrabold tracking-tight text-[#1D1D1F]"
            >
              Create an Account to Continue
            </h2>

            <p
              id="guest-prompt-modal-description"
              className="mt-2 text-sm leading-relaxed text-[#3A3A3C]"
            >
              You&apos;re currently browsing in Guest Mode. Sign up for a free
              FreshPress account to place laundry orders, upload GCash receipts,
              and track your real deliveries.
            </p>

            {/* Actions */}
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleGoToRegister}
                className="group btn-apple-blue inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold active:scale-[0.97]"
              >
                <span>Create Free Account</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={handleGoToLogin}
                className="glass-pill inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-semibold text-[#1D1D1F] transition hover:border-[#007AFF]/40 hover:bg-white active:scale-[0.97]"
              >
                <LogIn className="h-4 w-4 text-[#007AFF]" />
                <span>Sign In</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="mt-0.5 inline-flex w-full items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold text-[#6E6E73] transition hover:bg-slate-900/[0.04] hover:text-[#1D1D1F] dark:hover:bg-white/[0.06] active:scale-[0.97]"
              >
                Continue Browsing as Guest
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
