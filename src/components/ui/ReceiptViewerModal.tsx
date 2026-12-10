import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  ImageOff,
  Loader2,
  Receipt,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type {
  OrderPaymentStatus,
  OrderPaymentType,
  PaymentStatus,
} from '../../types/database';
import { SPRING_SNAPPY } from '../../utils/motion';
import { formatPHP, normalizePaymentStatus } from '../../utils/orders';
import { Skeleton } from './Skeleton';

export interface ReceiptViewerModalProps {
  open: boolean;
  receiptPath: string | null | undefined;
  orderCode: string;
  amount: number;
  referenceNumber?: string | null;
  paymentStatus: PaymentStatus;
  paymentType?: OrderPaymentType;
  entryStatus?: OrderPaymentStatus;
  title?: string;
  approving?: boolean;
  rejecting?: boolean;
  onApprovePayment?: () => Promise<void> | void;
  onRejectPayment?: () => Promise<void> | void;
  onClose: () => void;
}

export default function ReceiptViewerModal({
  open,
  receiptPath,
  orderCode,
  amount,
  referenceNumber,
  paymentStatus,
  paymentType,
  entryStatus,
  title,
  approving = false,
  rejecting = false,
  onApprovePayment,
  onRejectPayment,
  onClose,
}: ReceiptViewerModalProps) {
  const prefersReducedMotion = useReducedMotion();

  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchSignedUrl = useCallback(async () => {
    if (!receiptPath?.trim()) {
      setSignedUrl(null);
      setErrorMessage('No payment receipt file is attached to this order.');
      setLoadingUrl(false);
      return;
    }

    setLoadingUrl(true);
    setImageLoaded(false);
    setErrorMessage(null);
    setSignedUrl(null);

    const { data, error } = await supabase.storage
      .from('payment-receipts')
      .createSignedUrl(receiptPath.trim(), 3600);

    if (error || !data?.signedUrl) {
      setErrorMessage(
        error?.message ||
          'Unable to generate a temporary preview link for this receipt.',
      );
      setLoadingUrl(false);
      return;
    }

    setSignedUrl(data.signedUrl);
    setLoadingUrl(false);
  }, [receiptPath]);

  useEffect(() => {
    if (!open) {
      setSignedUrl(null);
      setImageLoaded(false);
      setErrorMessage(null);
      return;
    }
    void fetchSignedUrl();
  }, [open, fetchSignedUrl]);

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !approving && !rejecting) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, approving, rejecting, onClose]);

  const busy = approving || rejecting;
  const normalizedOrderStatus = normalizePaymentStatus(paymentStatus);
  const isApproved = entryStatus
    ? entryStatus === 'Approved'
    : normalizedOrderStatus === 'Paid';
  const isRejected = entryStatus === 'Rejected';
  const showApproveButton = Boolean(onApprovePayment) && !isApproved;
  const showRejectButton =
    Boolean(onRejectPayment) && !isApproved && !isRejected;
  const modalHeading =
    title ||
    (paymentType === 'Balance Adjustment'
      ? 'Balance Adjustment Receipt'
      : 'GCash Payment Receipt');

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-viewer-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 print:hidden"
        >
          {/* Frosted Backdrop */}
          <motion.div
            key="receipt-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            onClick={() => {
              if (!busy) onClose();
            }}
            aria-hidden="true"
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm dark:bg-black/65"
          />

          {/* Modal Surface (Theme-Adaptive 3-Mode Surface, rounded-3xl) */}
          <motion.div
            key="receipt-modal-card"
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
            className="glass-panel glass-panel-dense relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl shadow-[0_24px_64px_rgba(15,23,42,0.22)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.65)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF]">
                  <Receipt className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="receipt-viewer-modal-title"
                    className="font-display truncate text-base font-bold tracking-tight text-[#1D1D1F]"
                  >
                    {modalHeading}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6E6E73]">
                    Private signed preview &middot; expires in 1 hour
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                aria-label="Close receipt viewer"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-[#3A3A3C] transition-all hover:bg-white hover:text-[#1D1D1F] active:scale-[0.97] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
              {/* Order & Payment Metadata (Nested rounded-2xl block) */}
              <div className="rounded-2xl border border-white/70 bg-white/75 p-4 shadow-[0_4px_14px_rgba(15,23,42,0.04)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-xl border border-slate-200/85 bg-white px-2.5 py-1 font-mono text-xs font-bold tracking-tight text-[#1D1D1F] shadow-2xs">
                    {orderCode}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      isApproved
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
                        : isRejected
                          ? 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20'
                          : 'bg-[#007AFF]/10 text-[#007AFF] ring-1 ring-inset ring-[#007AFF]/25'
                    }`}
                  >
                    {isApproved && <CheckCircle2 className="h-3 w-3" />}
                    {isRejected && <XCircle className="h-3 w-3" />}
                    {isApproved
                      ? 'Approved'
                      : isRejected
                        ? 'Rejected'
                        : 'Pending Verification'}
                  </span>
                </div>

                <div className="mt-3.5 grid grid-cols-1 gap-3 border-t border-slate-200/65 pt-3 sm:grid-cols-2">
                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                      {paymentType === 'Balance Adjustment'
                        ? 'Balance Payment Amount'
                        : 'Receipt Amount'}
                    </span>
                    <span className="mt-0.5 block font-sans text-lg font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
                      {formatPHP(amount)}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                      GCash Reference No.
                    </span>
                    <span className="mt-0.5 block break-all font-sans text-sm font-semibold text-[#1D1D1F] tabular-nums">
                      {referenceNumber?.trim() || 'Not provided'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Signed Receipt Preview Container (Nested rounded-2xl block) */}
              <div className="overflow-hidden rounded-2xl border border-slate-200/75 bg-slate-100/70 dark:bg-[#0B0F17]/80">
                {loadingUrl ? (
                  <div className="space-y-3 p-4">
                    <Skeleton className="h-72 w-full rounded-xl" />
                    <div className="flex items-center justify-between gap-2">
                      <Skeleton className="h-3.5 w-40 rounded-md" />
                      <Skeleton className="h-3.5 w-24 rounded-md" />
                    </div>
                  </div>
                ) : errorMessage ? (
                  <div className="px-5 py-10 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600">
                      <ImageOff className="h-6 w-6" />
                    </div>
                    <p className="font-display mt-3 text-sm font-bold text-[#1D1D1F]">
                      Receipt Preview Unavailable
                    </p>
                    <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-[#6E6E73]">
                      {errorMessage}
                    </p>
                    {receiptPath && (
                      <button
                        type="button"
                        onClick={() => void fetchSignedUrl()}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] shadow-2xs transition-all hover:bg-slate-50 active:scale-[0.97]"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-[#007AFF]" />
                        Retry Preview
                      </button>
                    )}
                  </div>
                ) : signedUrl ? (
                  <div className="relative flex flex-col">
                    {!imageLoaded && (
                      <div className="p-4">
                        <Skeleton className="h-72 w-full rounded-xl" />
                      </div>
                    )}
                    <img
                      src={signedUrl}
                      alt={`GCash payment receipt for order ${orderCode}`}
                      onLoad={() => setImageLoaded(true)}
                      onError={() => {
                        setImageLoaded(false);
                        setErrorMessage(
                          'The receipt image could not be loaded. It may have been removed or is in an unsupported format.',
                        );
                      }}
                      className={`max-h-[420px] w-full bg-white/90 object-contain transition-opacity duration-200 ${
                        imageLoaded ? 'opacity-100' : 'h-0 opacity-0'
                      }`}
                    />
                    {imageLoaded && (
                      <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 bg-white/80 px-4 py-2.5 text-xs">
                        <span className="text-[#6E6E73]">
                          Verified private storage preview
                        </span>
                        <a
                          href={signedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#007AFF] transition hover:text-[#0066D6] active:scale-[0.97]"
                        >
                          <span>Open full size</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {showApproveButton && (
                <div className="flex items-start gap-2 rounded-2xl border border-[#007AFF]/15 bg-[#007AFF]/[0.06] px-3.5 py-2.5 text-xs leading-relaxed text-[#3A3A3C]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#007AFF]" />
                  <span>
                    Confirm that the GCash transfer matches{' '}
                    <strong className="font-semibold text-[#1D1D1F] tabular-nums">
                      {formatPHP(amount)}
                    </strong>{' '}
                    before approving.
                  </span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200/70 bg-white/55 px-5 py-3.5 sm:px-6">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 px-4 py-2.5 text-xs font-semibold text-[#1D1D1F] shadow-2xs transition-all hover:bg-white active:scale-[0.97] disabled:opacity-50"
              >
                Close
              </button>

              {showRejectButton && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onRejectPayment?.()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200/90 bg-white px-4 py-2.5 text-xs font-semibold text-rose-600 shadow-2xs transition-all hover:bg-rose-50 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {rejecting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Rejecting...</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Reject Receipt</span>
                    </>
                  )}
                </button>
              )}

              {showApproveButton && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onApprovePayment?.()}
                  className="btn-apple-blue inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {approving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Approving...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {entryStatus
                          ? 'Approve Payment'
                          : 'Approve & Mark as Paid'}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
