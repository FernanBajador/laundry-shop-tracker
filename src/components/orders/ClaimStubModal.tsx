import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Printer, Scissors, Shirt, X } from 'lucide-react';
import type { Order, UnitType } from '../../types/database';
import { SPRING_SNAPPY } from '../../utils/motion';
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  SERVICE_MODE_LABELS,
  decodeSpecialInstructions,
  formatDateTime,
  formatKg,
  formatPHP,
  formatShortDate,
  formatTime24To12,
  getOrderBalanceSummary,
  normalizePaymentStatus,
} from '../../utils/orders';

export interface ClaimStubCustomer {
  full_name: string;
  phone: string | null;
}

export interface ClaimStubLineItem {
  id: string;
  serviceName: string;
  unitType: UnitType | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

interface ClaimStubModalProps {
  open: boolean;
  order: Order;
  customer: ClaimStubCustomer | null;
  items: ClaimStubLineItem[];
  onClose: () => void;
}

export default function ClaimStubModal({
  open,
  order,
  customer,
  items,
  onClose,
}: ClaimStubModalProps) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const decodedNotes = decodeSpecialInstructions(order.special_instructions);
  const normalizedPayStatus = normalizePaymentStatus(order.payment_status);
  const paymentMeta = PAYMENT_STATUS_META[normalizedPayStatus];
  const balanceSummary = getOrderBalanceSummary(order);
  const statusMeta = ORDER_STATUS_META[order.status];

  const handlePrint = () => {
    window.print();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="claim-stub-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4 backdrop-blur-sm print:static print:inset-auto print:block print:overflow-visible print:bg-white print:p-0 print:backdrop-blur-none"
          role="dialog"
          aria-modal="true"
          aria-labelledby="claim-stub-title"
          onClick={onClose}
        >
          <motion.div
            key="claim-stub-sheet"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 10 }
            }
            transition={SPRING_SNAPPY}
            className="glass-panel glass-panel-dense my-auto w-full max-w-md overflow-hidden rounded-3xl shadow-[0_24px_64px_rgba(15,23,42,0.22)] print:mx-auto print:my-0 print:max-w-md print:rounded-none print:border-2 print:border-black print:bg-white print:shadow-none"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Action Bar (hidden when printing) */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/75 px-5 py-3.5 print:hidden">
              <div className="flex items-center gap-2">
                <Scissors className="h-4 w-4 text-[#007AFF]" />
                <h2
                  id="claim-stub-title"
                  className="font-display text-sm font-bold text-[#1D1D1F]"
                >
                  Digital Claim Stub
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close claim stub"
                className="rounded-xl p-1.5 text-[#6E6E73] transition hover:bg-slate-200/60 hover:text-[#1D1D1F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Printable Receipt Body */}
            <div className="px-5 py-6 text-[#1D1D1F] sm:px-6 print:px-6 print:py-6 print:text-black">
              {/* Shop Header */}
              <div className="text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-b from-[#1A8BFF] to-[#007AFF] text-white shadow-[0_6px_16px_rgba(0,122,255,0.28)] print:border print:border-black print:bg-black print:bg-none print:shadow-none">
                  <Shirt className="h-6 w-6" />
                </div>
                <h3 className="font-display mt-2.5 text-lg font-extrabold tracking-tight text-[#1D1D1F] print:text-black">
                  FreshPress Laundry Shop
                </h3>
                <p className="text-xs font-medium uppercase tracking-widest text-[#6E6E73] print:text-black">
                  Official Digital Claim Stub
                </p>
              </div>

              {/* Bold Monospace Order Code Box */}
              <div className="mt-4 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/90 px-4 py-3 text-center print:rounded-none print:border-black print:bg-white">
                <span className="block text-[10px] font-semibold uppercase tracking-widest text-[#6E6E73] print:text-black">
                  Order Code
                </span>
                <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-wider text-[#1D1D1F] print:text-black">
                  {order.tracking_code}
                </p>
                <div className="mt-1.5 flex items-center justify-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold print:border print:border-black print:bg-white print:text-black print:ring-0 ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold print:border print:border-black print:bg-white print:text-black print:ring-0 ${paymentMeta.badgeClass}`}
                  >
                    {paymentMeta.label}
                  </span>
                </div>
              </div>

              {/* Metadata Details */}
              <dl className="mt-4 space-y-2 border-b border-dashed border-slate-300 pb-4 text-xs print:border-black">
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-[#6E6E73] print:text-black">
                    Date Placed
                  </dt>
                  <dd className="text-right font-mono font-medium text-[#1D1D1F] print:text-black">
                    {formatDateTime(order.created_at)}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-[#6E6E73] print:text-black">
                    Customer
                  </dt>
                  <dd className="text-right font-semibold text-[#1D1D1F] print:text-black">
                    {customer?.full_name || 'FreshPress Customer'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-[#6E6E73] print:text-black">
                    Phone
                  </dt>
                  <dd className="text-right font-mono text-[#3A3A3C] print:text-black">
                    {customer?.phone || 'Not provided'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-[#6E6E73] print:text-black">
                    Fulfillment
                  </dt>
                  <dd className="text-right font-semibold text-[#1D1D1F] print:text-black">
                    {SERVICE_MODE_LABELS[order.service_mode]}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-[#6E6E73] print:text-black">
                    Schedule
                  </dt>
                  <dd className="text-right font-mono font-medium text-[#1D1D1F] print:text-black">
                    {formatShortDate(order.pickup_date)}
                    {decodedNotes.preferredTime
                      ? ` (${formatTime24To12(decodedNotes.preferredTime)})`
                      : ''}
                  </dd>
                </div>
                {order.service_mode === 'pickup_delivery' &&
                  order.pickup_address && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="shrink-0 text-[#6E6E73] print:text-black">
                        Address
                      </dt>
                      <dd className="max-w-[240px] break-words text-right text-[#3A3A3C] print:text-black">
                        {order.pickup_address}
                      </dd>
                    </div>
                  )}
                <div className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-[#6E6E73] print:text-black">
                    Payment
                  </dt>
                  <dd className="text-right font-medium text-[#1D1D1F] print:text-black">
                    {PAYMENT_METHOD_LABELS[order.payment_method]} &middot;{' '}
                    <span className="font-bold uppercase">
                      {paymentMeta.label}
                    </span>
                  </dd>
                </div>
              </dl>

              {/* Itemized Services */}
              <div className="mt-4 border-b border-dashed border-slate-300 pb-4 print:border-black">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] print:text-black">
                  Itemized Services ({items.length})
                </p>
                <div className="mt-2.5 space-y-2">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1D1D1F] print:text-black">
                          {item.serviceName}
                        </p>
                        <p className="font-sans text-[11px] text-[#6E6E73] tabular-nums print:text-black">
                          {formatKg(item.quantity)} &times;{' '}
                          {formatPHP(item.unit_price)} / kg
                        </p>
                      </div>
                      <span className="shrink-0 font-sans font-semibold text-[#1D1D1F] tabular-nums print:text-black">
                        {formatPHP(item.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Grand Total & Balance Summary */}
              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#3A3A3C] print:text-black">
                    Total Amount
                  </span>
                  <span className="font-sans text-xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums print:text-black">
                    {formatPHP(order.total_amount)}
                  </span>
                </div>
                {balanceSummary.amountPaid > 0 && (
                  <div className="flex items-center justify-between text-xs text-[#6E6E73] print:text-black">
                    <span>Amount Paid</span>
                    <span className="font-sans font-semibold tabular-nums">
                      {formatPHP(balanceSummary.amountPaid)}
                    </span>
                  </div>
                )}
                {normalizedPayStatus === 'Partial' &&
                  balanceSummary.remainingBalance > 0 && (
                    <div className="flex items-center justify-between text-xs font-bold text-rose-700 print:text-black">
                      <span>Remaining Balance Due</span>
                      <span className="font-sans tabular-nums">
                        {formatPHP(balanceSummary.remainingBalance)}
                      </span>
                    </div>
                  )}
                {normalizedPayStatus === 'Refund Due' &&
                  balanceSummary.refundDue > 0 && (
                    <div className="flex items-center justify-between text-xs font-bold text-sky-700 print:text-black">
                      <span>Refund / Credit Due</span>
                      <span className="font-sans tabular-nums">
                        {formatPHP(balanceSummary.refundDue)}
                      </span>
                    </div>
                  )}
              </div>

              {/* Garment Care Notes (if any) */}
              {decodedNotes.careNotes && (
                <div className="mt-3 rounded-xl bg-slate-100/80 px-3 py-2 text-[11px] text-[#3A3A3C] print:rounded-none print:border print:border-black print:bg-white print:text-black">
                  <span className="font-semibold text-[#1D1D1F] print:text-black">
                    Care Notes:{' '}
                  </span>
                  <span className="break-words">{decodedNotes.careNotes}</span>
                </div>
              )}

              {/* Receipt Footer */}
              <div className="mt-5 border-t border-dashed border-slate-300 pt-3.5 text-center text-[11px] leading-relaxed text-[#6E6E73] print:border-black print:text-black">
                <p className="font-medium text-[#1D1D1F] print:text-black">
                  Please present this digital or printed stub when claiming or
                  receiving your laundry.
                </p>
                <p className="mt-0.5">
                  Thank you for choosing FreshPress Laundry Shop!
                </p>
              </div>
            </div>

            {/* Bottom Print & Close Buttons (hidden when printing) */}
            <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200/75 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:justify-end print:hidden">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200/90 bg-white px-4 py-2 text-sm font-semibold text-[#1D1D1F] transition hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold"
              >
                <Printer className="h-4 w-4" />
                Print / Save as PDF
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
