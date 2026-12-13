import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Download, Maximize2, QrCode, X } from 'lucide-react';
import { SPRING_SNAPPY } from '../../utils/motion';
import { GCASH_QR_SRC } from '../../utils/orders';

export interface GcashQrCardProps {
  /** Path to the GCash QR image (defaults to /images/gcash-qr.png via GCASH_QR_SRC) */
  src?: string;
  /** Accessible alt text for the QR code image */
  alt?: string;
  /** Optional formatted amount (e.g. "₱450.00") displayed in the expanded lightbox */
  amountText?: string;
  /** Optional label paired with amountText (defaults to "Amount to pay") */
  amountLabel?: string;
  /** Optional Tailwind max-width class for the thumbnail trigger */
  maxWidthClassName?: string;
  /** Optional extra classes for the outer wrapper */
  className?: string;
}

export default function GcashQrCard({
  src = GCASH_QR_SRC,
  alt = 'FreshPress GCash QR Code',
  amountText,
  amountLabel = 'Amount to pay',
  maxWidthClassName = 'max-w-[200px]',
  className = '',
}: GcashQrCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const titleId = useId();

  const [open, setOpen] = useState(false);
  const [imageError, setImageError] = useState(false);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  // Escape key handling and background scroll lock while lightbox is open
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  // Move focus into the dialog on open and restore to trigger on close
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      closeButtonRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  const handleOpen = () => {
    if (imageError) return;
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
  };

  const lightboxModal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                key="gcash-qr-lightbox-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                onClick={(event) => {
                  if (event.target === event.currentTarget) {
                    handleClose();
                  }
                }}
                className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md print:hidden"
              >
                <motion.div
                  key="gcash-qr-lightbox-card"
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.94, y: 12 }
                  }
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.96, y: 8 }
                  }
                  transition={SPRING_SNAPPY}
                  onClick={(event) => event.stopPropagation()}
                  className="glass-panel relative z-10 max-h-[92vh] w-full max-w-sm overflow-y-auto rounded-3xl bg-white/[0.88] p-5 shadow-[0_24px_64px_rgba(15,23,42,0.34)] sm:max-w-md sm:p-6 dark:bg-slate-900/95 dark:shadow-[0_28px_72px_rgba(0,0,0,0.72)]"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF]">
                        <QrCode className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h2
                          id={titleId}
                          className="font-display truncate text-base font-bold tracking-tight text-[#1D1D1F]"
                        >
                          Scan to Pay via GCash
                        </h2>
                        {amountText ? (
                          <p className="mt-0.5 text-xs text-[#6E6E73]">
                            {amountLabel}:{' '}
                            <span className="font-sans font-extrabold text-[#007AFF] tabular-nums">
                              {amountText}
                            </span>
                          </p>
                        ) : (
                          <p className="mt-0.5 text-xs text-[#6E6E73]">
                            FreshPress official GCash QR
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      ref={closeButtonRef}
                      type="button"
                      onClick={handleClose}
                      aria-label="Close GCash QR lightbox"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-[#3A3A3C] transition-all hover:bg-white hover:text-[#1D1D1F] active:scale-[0.97]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* High-contrast solid pure-white quiet-zone container (always #FFFFFF in Glass & Dark modes) */}
                  <div className="qr-safe-white mx-auto mt-5 flex w-full max-w-[380px] items-center justify-center rounded-2xl bg-white p-5 shadow-inner ring-1 ring-slate-200/80">
                    <img
                      src={src}
                      alt={alt}
                      className="qr-safe-white aspect-square w-full max-w-[300px] rounded-xl bg-white object-contain sm:max-w-[340px]"
                    />
                  </div>

                  {/* Dual-device caption */}
                  <p className="mt-4 text-center text-xs leading-relaxed text-[#6E6E73]">
                    Scan with your phone camera, or save the QR to upload inside
                    the GCash app.
                  </p>

                  {/* Action row */}
                  <div className="mt-5 flex items-center gap-2.5">
                    <a
                      href={src}
                      download="FreshPress-GCash-QR.png"
                      className="btn-apple-blue inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      <span>Download QR</span>
                    </a>

                    <button
                      type="button"
                      onClick={handleClose}
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 px-5 py-2.5 text-xs font-semibold text-[#1D1D1F] shadow-2xs transition-all hover:bg-white active:scale-[0.97]"
                    >
                      Close
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )
      : null;

  return (
    <div className={`flex w-full flex-col items-center ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleOpen}
        disabled={imageError}
        aria-label="Expand GCash QR code to scan or download"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`group flex w-full ${maxWidthClassName} flex-col items-center rounded-2xl focus-visible:ring-2 focus-visible:ring-[#007AFF]/60 focus-visible:ring-offset-2 focus-visible:outline-none ${
          imageError ? 'cursor-default' : 'cursor-zoom-in'
        }`}
      >
        {/* Solid pure-white quiet-zone thumbnail frame (never darkened in Dark Mode) */}
        <div
          className={`qr-safe-white w-full rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200/80 transition-all duration-200 ${
            imageError
              ? ''
              : 'group-hover:shadow-md group-hover:ring-[#007AFF]/45 group-active:scale-[0.98]'
          }`}
        >
          {imageError ? (
            <div className="qr-safe-white flex aspect-square w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white p-3 text-center">
              <QrCode className="h-10 w-10 text-[#007AFF]" />
              <p className="mt-2 text-[11px] font-semibold text-[#1D1D1F]">
                GCash QR Code
              </p>
              <p className="mt-0.5 text-[10px] leading-snug text-[#6E6E73]">
                /images/gcash-qr.png
              </p>
            </div>
          ) : (
            <img
              src={src}
              alt={alt}
              onError={() => setImageError(true)}
              className="qr-safe-white aspect-square w-full rounded-xl bg-white object-contain"
            />
          )}
        </div>

        {/* Subtle hover / tap hint badge */}
        {!imageError && (
          <span className="mt-2.5 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#007AFF]/20 bg-[#007AFF]/[0.08] px-3 py-1 text-[11px] font-semibold text-[#007AFF] transition-all duration-200 group-hover:border-[#007AFF]/35 group-hover:bg-[#007AFF]/14">
            <Maximize2 className="h-3 w-3 shrink-0 transition-transform duration-200 group-hover:scale-110" />
            <span>Tap to expand &amp; scan</span>
          </span>
        )}
      </button>

      {lightboxModal}
    </div>
  );
}
