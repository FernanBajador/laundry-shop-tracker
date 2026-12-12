import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PackageCheck,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useToast } from '../ui/ToastProvider';
import { supabase } from '../../lib/supabase';
import type { Order } from '../../types/database';
import { SPRING_SNAPPY } from '../../utils/motion';
import { formatDateTime } from '../../utils/orders';

const DISPUTE_PRESET_CHIPS = [
  "Rider hasn't arrived yet",
  'Marked completed by mistake',
  'Missing item / wrong bag',
] as const;

interface DeliveryConfirmationCardProps {
  order: Order;
  currentUserId: string | null;
  isAdmin: boolean;
  isGuest?: boolean;
  onGuestAction?: (actionLabel: string) => void;
  onOrderUpdated: () => Promise<void>;
}

export default function DeliveryConfirmationCard({
  order,
  currentUserId,
  isAdmin,
  isGuest = false,
  onGuestAction,
  onOrderUpdated,
}: DeliveryConfirmationCardProps) {
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  const [confirming, setConfirming] = useState(false);
  const [disputeModalOpen, setDisputeModalOpen] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<string>('');
  const [disputeNote, setDisputeNote] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);
  const [resolvingDispute, setResolvingDispute] = useState(false);

  const isEligibleStage =
    order.status === 'out_for_delivery' || order.status === 'completed';
  const isOwner = Boolean(
    isGuest || (currentUserId && currentUserId === order.customer_id),
  );
  const isConfirmed = Boolean(order.delivery_confirmed_by_customer);
  const isDisputed = Boolean(order.delivery_disputed);

  useEffect(() => {
    if (!disputeModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submittingDispute) {
        setDisputeModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [disputeModalOpen, submittingDispute]);

  const handleConfirmReceived = async () => {
    if (isGuest) {
      onGuestAction?.('Confirm Order Received');
      return;
    }

    setConfirming(true);
    const { error } = await supabase.rpc(
      'customer_confirm_or_dispute_delivery',
      {
        p_order_id: order.id,
        p_received: true,
        p_note: null,
      },
    );
    setConfirming(false);

    if (error) {
      toast.error('Confirmation Failed', error.message);
      return;
    }

    toast.success(
      'Delivery Confirmed!',
      `Thank you! Order ${order.tracking_code} has been confirmed as received.`,
    );
    await onOrderUpdated();
  };

  const handlePresetClick = (preset: string) => {
    setSelectedPreset((prev) => (prev === preset ? '' : preset));
  };

  const handleSubmitDispute = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isGuest) {
      setDisputeModalOpen(false);
      onGuestAction?.('Report Delivery Issue');
      return;
    }
    const parts = [selectedPreset.trim(), disputeNote.trim()].filter(Boolean);
    const combinedNote = parts.join(' — ') || null;

    setSubmittingDispute(true);
    const { error } = await supabase.rpc(
      'customer_confirm_or_dispute_delivery',
      {
        p_order_id: order.id,
        p_received: false,
        p_note: combinedNote,
      },
    );
    setSubmittingDispute(false);

    if (error) {
      toast.error('Could Not Submit Report', error.message);
      return;
    }

    setDisputeModalOpen(false);
    setSelectedPreset('');
    setDisputeNote('');
    toast.info(
      'Delivery Issue Reported',
      `Shop admins have been alerted regarding order ${order.tracking_code}.`,
    );
    await onOrderUpdated();
  };

  const handleResolveDispute = async () => {
    if (!isAdmin || !currentUserId) return;
    setResolvingDispute(true);

    const { error: updateErr } = await supabase
      .from('orders')
      .update({ delivery_disputed: false })
      .eq('id', order.id);

    if (updateErr) {
      setResolvingDispute(false);
      toast.error('Could Not Clear Dispute', updateErr.message);
      return;
    }

    await supabase.from('order_status_logs').insert({
      order_id: order.id,
      status: order.status,
      updated_by: currentUserId,
      location_note: 'Admin Dispute Resolution',
      notes: `Admin resolved and cleared non-receipt dispute${
        order.delivery_dispute_note?.trim()
          ? ` (Original report: ${order.delivery_dispute_note.trim()})`
          : '.'
      }`,
    });

    setResolvingDispute(false);
    toast.success(
      'Dispute Resolved',
      `Cleared delivery dispute flag on order ${order.tracking_code}.`,
    );
    await onOrderUpdated();
  };

  // Render nothing if neither eligible stage nor active dispute
  if (!isEligibleStage && !isDisputed) {
    return null;
  }

  return (
    <>
      {/* ====================================================================
          ADMIN VIEW: High-Visibility Dispute Resolution OR Confirmed Badge
      ==================================================================== */}
      {isAdmin && isDisputed && (
        <section
          role="alert"
          aria-label="Delivery Dispute Alert"
          className="glass-panel mt-6 rounded-3xl border-rose-300/85 bg-rose-50/80 p-5 sm:p-6 print:hidden"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                    Disputed: Customer Reported Order Not Received
                  </h2>
                  <span className="inline-flex items-center rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-inset ring-rose-600/25">
                    Action Required
                  </span>
                </div>
                <p className="mt-1 break-words text-xs leading-relaxed text-[#3A3A3C] sm:text-sm">
                  <strong className="font-semibold text-[#1D1D1F]">
                    Customer Report:{' '}
                  </strong>
                  {order.delivery_dispute_note?.trim() ||
                    'Customer reported order not received.'}
                </p>
                {order.delivery_disputed_at && (
                  <p className="mt-1 font-sans text-[11px] text-[#6E6E73] tabular-nums">
                    Reported {formatDateTime(order.delivery_disputed_at)}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={resolvingDispute}
              onClick={() => void handleResolveDispute()}
              className="btn-apple-blue inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {resolvingDispute ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Resolving...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>Resolve &amp; Clear Dispute</span>
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {isAdmin && !isDisputed && isEligibleStage && isConfirmed && (
        <section
          aria-label="Customer Delivery Confirmed"
          className="glass-panel mt-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border-emerald-200/85 bg-emerald-50/75 px-5 py-4 print:hidden"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-[#1D1D1F]">
                Customer Confirmed Delivery Receipt
              </p>
              {order.delivery_confirmed_at && (
                <p className="font-sans text-xs text-[#6E6E73] tabular-nums">
                  Confirmed {formatDateTime(order.delivery_confirmed_at)}
                </p>
              )}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Customer Confirmed
          </span>
        </section>
      )}

      {/* ====================================================================
          CUSTOMER VIEW: Confirm Receipt / Active Dispute / Confirmed Pill
      ==================================================================== */}
      {!isAdmin && isOwner && isEligibleStage && !isConfirmed && (
        <section
          aria-label="Delivery Confirmation"
          className={`glass-panel glass-panel-dense mt-6 rounded-3xl p-5 sm:p-6 print:hidden ${
            isDisputed
              ? 'border-rose-300/80 bg-rose-50/70'
              : 'border-[#007AFF]/25'
          }`}
        >
          {isDisputed ? (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                      Delivery Issue Reported
                    </h2>
                    <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/25">
                      Shop Admin Alerted
                    </span>
                  </div>
                  <p className="mt-1 break-words text-xs leading-relaxed text-[#3A3A3C] sm:text-sm">
                    <strong className="font-semibold text-[#1D1D1F]">
                      Your Report:{' '}
                    </strong>
                    {order.delivery_dispute_note?.trim() ||
                      'Customer reported order not received.'}
                  </p>
                  <p className="mt-1 text-xs text-[#6E6E73]">
                    Our shop team has been alerted and is investigating with
                    your rider. If your laundry arrives in the meantime, you can
                    confirm receipt below.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={confirming}
                onClick={() => void handleConfirmReceived()}
                className="btn-apple-blue inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {confirming ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Confirming...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                    <span>Confirm Order Received Now</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF]">
                  <PackageCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                    Have you received your laundry?
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#3A3A3C] sm:text-sm">
                    {order.status === 'out_for_delivery'
                      ? 'Confirm once your rider hands over your freshly pressed laundry, or report an issue if it has not arrived.'
                      : 'This order is marked Completed. Please confirm you physically received your items, or let us know right away if there is an issue.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center lg:shrink-0">
                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => void handleConfirmReceived()}
                  className="btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {confirming ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Confirming...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                      <span>Confirm Order Received</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={confirming}
                  onClick={() => {
                    if (isGuest) {
                      onGuestAction?.('Report Delivery Issue');
                      return;
                    }
                    setDisputeModalOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200/90 bg-rose-50/85 px-4 py-2.5 text-sm font-semibold text-rose-700 shadow-2xs transition-all hover:bg-rose-100 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <AlertTriangle className="h-4 w-4" />
                  <span>Not Received / Report Issue</span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {!isAdmin && isOwner && isConfirmed && (
        <section
          aria-label="Delivery Confirmed"
          className="glass-panel mt-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl border-emerald-200/85 bg-emerald-50/75 px-5 py-4 print:hidden"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-[#1D1D1F]">
                Delivery Confirmed by You
              </p>
              {order.delivery_confirmed_at && (
                <p className="font-sans text-xs text-[#6E6E73] tabular-nums">
                  Confirmed on {formatDateTime(order.delivery_confirmed_at)}
                </p>
              )}
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Delivery Confirmed by You
          </span>
        </section>
      )}

      {/* ====================================================================
          CUSTOMER NON-RECEIPT DISPUTE MODAL (Frosted Glass rounded-3xl)
      ==================================================================== */}
      <AnimatePresence>
        {disputeModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delivery-dispute-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden"
          >
            <motion.div
              key="dispute-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
              onClick={() => {
                if (!submittingDispute) setDisputeModalOpen(false);
              }}
              aria-hidden="true"
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm dark:bg-black/65"
            />

            <motion.div
              key="dispute-card"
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
              className="glass-panel glass-panel-dense relative z-10 w-full max-w-lg overflow-hidden rounded-3xl shadow-[0_24px_64px_rgba(15,23,42,0.22)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.65)]"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 px-5 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="delivery-dispute-modal-title"
                      className="font-display text-base font-bold tracking-tight text-[#1D1D1F]"
                    >
                      Report Delivery Issue
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6E6E73]">
                      Order{' '}
                      <span className="font-mono font-bold text-[#1D1D1F]">
                        {order.tracking_code}
                      </span>{' '}
                      &middot; Alerts shop admin immediately
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submittingDispute}
                  onClick={() => setDisputeModalOpen(false)}
                  aria-label="Close delivery issue modal"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-[#3A3A3C] transition hover:bg-white hover:text-[#1D1D1F] active:scale-[0.97] disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleSubmitDispute(e)}
                className="space-y-4 px-5 py-5 sm:px-6"
              >
                {/* Quick Preset Chips */}
                <div>
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Quick Reason (optional)
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {DISPUTE_PRESET_CHIPS.map((chip) => {
                      const active = selectedPreset === chip;
                      return (
                        <button
                          key={chip}
                          type="button"
                          disabled={submittingDispute}
                          onClick={() => handlePresetClick(chip)}
                          aria-pressed={active}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all active:scale-[0.97] ${
                            active
                              ? 'bg-rose-600 text-white shadow-[0_4px_12px_rgba(225,29,72,0.28)]'
                              : 'border border-slate-200/85 bg-white/85 text-[#3A3A3C] hover:bg-white hover:text-[#1D1D1F]'
                          }`}
                        >
                          {chip}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Details Textarea */}
                <div>
                  <label
                    htmlFor="delivery-dispute-details"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                  >
                    Additional Details{' '}
                    <span className="font-normal normal-case">(optional)</span>
                  </label>
                  <textarea
                    id="delivery-dispute-details"
                    rows={3}
                    maxLength={400}
                    disabled={submittingDispute}
                    value={disputeNote}
                    onChange={(e) => setDisputeNote(e.target.value)}
                    placeholder="Share any details (e.g., no call from rider, missing blanket, wrong bag delivered)..."
                    className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200/70 pt-4 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    disabled={submittingDispute}
                    onClick={() => setDisputeModalOpen(false)}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition hover:bg-white active:scale-[0.97] disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingDispute}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(225,29,72,0.28)] transition-all hover:bg-rose-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submittingDispute ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Submitting Report...</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4" />
                        <span>Submit Non-Receipt Report</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
