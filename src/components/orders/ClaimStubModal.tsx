import { useEffect } from 'react';
import { Printer, Scissors, Shirt, X } from 'lucide-react';
import type { Order, UnitType } from '../../types/database';
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  SERVICE_MODE_LABELS,
  UNIT_TYPE_LABELS,
  decodeSpecialInstructions,
  formatDateTime,
  formatPHP,
  formatShortDate,
  formatTime24To12,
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

  if (!open) return null;

  const decodedNotes = decodeSpecialInstructions(order.special_instructions);
  const paymentMeta = PAYMENT_STATUS_META[order.payment_status];
  const statusMeta = ORDER_STATUS_META[order.status];

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-xs print:static print:inset-auto print:block print:overflow-visible print:bg-white print:p-0 print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="claim-stub-title"
      onClick={onClose}
    >
      <div
        className="my-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl print:mx-auto print:my-0 print:max-w-md print:rounded-none print:border-2 print:border-slate-900 print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Action Bar (hidden when printing) */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 print:hidden">
          <div className="flex items-center gap-2">
            <Scissors className="h-4 w-4 text-sky-600" />
            <h2
              id="claim-stub-title"
              className="text-sm font-bold text-slate-900"
            >
              Digital Claim Stub
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close claim stub"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="px-5 py-6 text-slate-900 sm:px-6 print:px-6 print:py-6">
          {/* Shop Header */}
          <div className="text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-sky-600 text-white print:border print:border-slate-900 print:bg-slate-900">
              <Shirt className="h-6 w-6" />
            </div>
            <h3 className="mt-2.5 text-lg font-extrabold tracking-tight text-slate-900">
              FreshPress Laundry Shop
            </h3>
            <p className="text-xs font-medium uppercase tracking-widest text-slate-500">
              Official Digital Claim Stub
            </p>
          </div>

          {/* Bold Monospace Order Code Box */}
          <div className="mt-4 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-center print:border-slate-800 print:bg-white">
            <span className="block text-[10px] font-semibold uppercase tracking-widest text-slate-500">
              Order Code
            </span>
            <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-wider text-slate-900">
              {order.tracking_code}
            </p>
            <div className="mt-1.5 flex items-center justify-center gap-2 text-xs">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${paymentMeta.badgeClass}`}
              >
                {paymentMeta.label}
              </span>
            </div>
          </div>

          {/* Metadata Details */}
          <dl className="mt-4 space-y-2 border-b border-dashed border-slate-300 pb-4 text-xs">
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-slate-500">Date Placed</dt>
              <dd className="text-right font-medium text-slate-900">
                {formatDateTime(order.created_at)}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-slate-500">Customer</dt>
              <dd className="text-right font-semibold text-slate-900">
                {customer?.full_name || 'FreshPress Customer'}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-slate-500">Phone</dt>
              <dd className="text-right font-mono text-slate-800">
                {customer?.phone || 'Not provided'}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-slate-500">Fulfillment</dt>
              <dd className="text-right font-semibold text-slate-900">
                {SERVICE_MODE_LABELS[order.service_mode]}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-slate-500">Schedule</dt>
              <dd className="text-right font-medium text-slate-900">
                {formatShortDate(order.pickup_date)}
                {decodedNotes.preferredTime
                  ? ` (${formatTime24To12(decodedNotes.preferredTime)})`
                  : ''}
              </dd>
            </div>
            {order.service_mode === 'pickup_delivery' && order.pickup_address && (
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-slate-500">Address</dt>
                <dd className="max-w-[240px] break-words text-right text-slate-800">
                  {order.pickup_address}
                </dd>
              </div>
            )}
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-slate-500">Payment</dt>
              <dd className="text-right font-medium text-slate-900">
                {PAYMENT_METHOD_LABELS[order.payment_method]} &middot;{' '}
                <span className="font-bold uppercase">{paymentMeta.label}</span>
              </dd>
            </div>
          </dl>

          {/* Itemized Services */}
          <div className="mt-4 border-b border-dashed border-slate-300 pb-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Itemized Services ({items.length})
            </p>
            <div className="mt-2.5 space-y-2">
              {items.map((item) => {
                const unitShort = item.unitType
                  ? UNIT_TYPE_LABELS[item.unitType].short
                  : 'unit';
                return (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">
                        {item.serviceName}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {item.quantity} {unitShort} &times;{' '}
                        {formatPHP(item.unit_price)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-semibold text-slate-900">
                      {formatPHP(item.subtotal)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Grand Total */}
          <div className="mt-4 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Total Amount
            </span>
            <span className="font-mono text-xl font-extrabold text-slate-900">
              {formatPHP(order.total_amount)}
            </span>
          </div>

          {/* Garment Care Notes (if any) */}
          {decodedNotes.careNotes && (
            <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 print:border print:border-slate-300 print:bg-white">
              <span className="font-semibold text-slate-800">Care Notes: </span>
              <span className="break-words">{decodedNotes.careNotes}</span>
            </div>
          )}

          {/* Receipt Footer */}
          <div className="mt-5 border-t border-dashed border-slate-300 pt-3.5 text-center text-[11px] leading-relaxed text-slate-500">
            <p className="font-medium text-slate-700">
              Please present this digital or printed stub when claiming or
              receiving your laundry.
            </p>
            <p className="mt-0.5">
              Thank you for choosing FreshPress Laundry Shop!
            </p>
          </div>
        </div>

        {/* Bottom Print & Close Buttons (hidden when printing) */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:justify-end print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-sky-700"
          >
            <Printer className="h-4 w-4" />
            Print / Save as PDF
          </button>
        </div>
      </div>
    </div>
  );
}
