import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Scale,
  X,
} from 'lucide-react';
import type { Order, UnitType } from '../../types/database';
import { SPRING_SNAPPY } from '../../utils/motion';
import {
  formatKg,
  formatPHP,
  getOrderBalanceSummary,
  roundCurrency,
} from '../../utils/orders';

export interface WeighVerifyLineItem {
  id: string;
  serviceName: string;
  unitType: UnitType | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface WeighVerifySubmitPayload {
  orderId: string;
  originalTotal: number;
  newTotal: number;
  amountPaid: number;
  remainingBalance: number;
  refundDue: number;
  note: string;
  updatedItems: Array<{
    id: string;
    serviceName: string;
    unitType: UnitType | null;
    originalQuantity: number;
    quantity: number;
    unit_price: number;
    changed: boolean;
  }>;
}

interface WeighVerifyModalProps {
  open: boolean;
  order: Order | null;
  customerName?: string | null;
  items: WeighVerifyLineItem[];
  saving: boolean;
  serverError: string | null;
  onSubmit: (payload: WeighVerifySubmitPayload) => Promise<void>;
  onClose: () => void;
}

interface EditableWeighItem {
  id: string;
  serviceName: string;
  unitType: UnitType | null;
  originalQuantity: number;
  quantity: number;
  rawInput: string;
  unit_price: number;
}

function validateWeighQuantity(
  raw: string,
): { valid: boolean; value: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, value: 0, error: 'Required (> 0 kg)' };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { valid: false, value: 0, error: 'Must be greater than 0 kg' };
  }
  if (parsed > 9999) {
    return { valid: false, value: 0, error: 'Exceeds max limit' };
  }
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { valid: false, value: 0, error: 'Up to 2 decimals (e.g., 20.5)' };
  }
  return { valid: true, value: roundCurrency(parsed) };
}

export default function WeighVerifyModal({
  open,
  order,
  customerName,
  items,
  saving,
  serverError,
  onSubmit,
  onClose,
}: WeighVerifyModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [editableItems, setEditableItems] = useState<EditableWeighItem[]>([]);
  const [adjustmentNote, setAdjustmentNote] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !order) return;
    setEditableItems(
      items.map((item) => ({
        id: item.id,
        serviceName: item.serviceName,
        unitType: item.unitType,
        originalQuantity: item.quantity,
        quantity: item.quantity,
        rawInput: String(item.quantity),
        unit_price: item.unit_price,
      })),
    );
    setAdjustmentNote(order.weight_adjustment_note ?? '');
    setValidationError(null);
  }, [open, order, items]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, saving, onClose]);

  const newTotal = useMemo(() => {
    if (!order) return 0;
    if (editableItems.length === 0) return roundCurrency(order.total_amount);
    const sum = editableItems.reduce(
      (acc, item) => acc + roundCurrency(item.quantity * item.unit_price),
      0,
    );
    return roundCurrency(sum);
  }, [editableItems, order]);

  const originalTotal = order ? roundCurrency(order.total_amount) : 0;
  const amountPaid = order
    ? getOrderBalanceSummary(order).amountPaid
    : 0;
  const totalDelta = roundCurrency(newTotal - originalTotal);
  const remainingBalance = roundCurrency(Math.max(0, newTotal - amountPaid));
  const refundDue = roundCurrency(Math.max(0, amountPaid - newTotal));

  const outcomeType: 'exact' | 'balance_due' | 'refund_due' | 'unpaid' =
    amountPaid <= 0
      ? 'unpaid'
      : remainingBalance > 0
        ? 'balance_due'
        : refundDue > 0
          ? 'refund_due'
          : 'exact';

  const displayError = validationError ?? serverError;
  const isVisible = open && Boolean(order);

  const handleQtyChange = (itemId: string, rawValue: string) => {
    setValidationError(null);
    setEditableItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const check = validateWeighQuantity(rawValue);
        return {
          ...item,
          rawInput: rawValue,
          quantity: check.valid ? check.value : item.quantity,
        };
      }),
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order) return;
    setValidationError(null);

    const validatedItems: WeighVerifySubmitPayload['updatedItems'] = [];
    for (const item of editableItems) {
      const check = validateWeighQuantity(item.rawInput);
      if (!check.valid) {
        setValidationError(
          `Invalid weighed weight (kg) for "${item.serviceName}": ${check.error}`,
        );
        return;
      }
      validatedItems.push({
        id: item.id,
        serviceName: item.serviceName,
        unitType: 'kg',
        originalQuantity: item.originalQuantity,
        quantity: check.value,
        unit_price: item.unit_price,
        changed: check.value !== item.originalQuantity,
      });
    }

    await onSubmit({
      orderId: order.id,
      originalTotal,
      newTotal,
      amountPaid,
      remainingBalance,
      refundDue,
      note: adjustmentNote.trim(),
      updatedItems: validatedItems,
    });
  };

  return (
    <AnimatePresence>
      {isVisible && order && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="weigh-verify-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 print:hidden"
        >
          {/* Backdrop */}
          <motion.div
            key="weigh-verify-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            onClick={() => {
              if (!saving) onClose();
            }}
            aria-hidden="true"
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm dark:bg-black/65"
          />

          {/* Modal Surface (rounded-3xl outer, theme-adaptive) */}
          <motion.div
            key="weigh-verify-panel"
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
            className="glass-panel glass-panel-dense relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl shadow-[0_24px_64px_rgba(15,23,42,0.22)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.65)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF]">
                  <Scale className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="weigh-verify-modal-title"
                      className="font-display text-base font-bold tracking-tight text-[#1D1D1F]"
                    >
                      Weigh &amp; Verify Load
                    </h2>
                    <span className="rounded-xl border border-slate-200/85 bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-[#1D1D1F] shadow-2xs">
                      {order.tracking_code}
                    </span>
                    {order.weight_verified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                        <CheckCircle2 className="h-3 w-3" />
                        Previously Verified
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#6E6E73]">
                    {customerName || 'Customer'} &middot; Enter actual shop scale
                    readings to auto-reconcile payment balance
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                aria-label="Close weigh and verify modal"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-[#3A3A3C] transition-all hover:bg-white hover:text-[#1D1D1F] active:scale-[0.97] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <form
              id="weigh-verify-form"
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
              className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6"
            >
              {displayError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl border border-rose-200/90 bg-rose-50/90 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{displayError}</span>
                </div>
              )}

              {/* Line Items Weigh-In Inputs (rounded-2xl inner well) */}
              <div className="rounded-2xl border border-slate-200/80 bg-white/75 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#6E6E73]">
                    Shop Scale Readings ({editableItems.length})
                  </span>
                  <span className="text-[11px] text-[#6E6E73]">
                    Unit price snapshots remain locked
                  </span>
                </div>

                {editableItems.length === 0 ? (
                  <p className="mt-3 text-xs text-[#6E6E73]">
                    No line items found on this order.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {editableItems.map((item) => {
                      const check = validateWeighQuantity(item.rawInput);
                      const lineSubtotal = roundCurrency(
                        item.quantity * item.unit_price,
                      );
                      const qtyDiff = roundCurrency(
                        item.quantity - item.originalQuantity,
                      );

                      return (
                        <div
                          key={item.id}
                          className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="break-words text-sm font-bold text-[#1D1D1F]">
                              {item.serviceName}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6E6E73] tabular-nums">
                              <span>{formatPHP(item.unit_price)} / kg</span>
                              <span>&middot;</span>
                              <span>
                                Booked:{' '}
                                <strong className="font-semibold text-[#1D1D1F]">
                                  {formatKg(item.originalQuantity)}
                                </strong>
                              </span>
                              {qtyDiff !== 0 && (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                                    qtyDiff > 0
                                      ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20'
                                      : 'bg-sky-50 text-sky-700 ring-1 ring-sky-600/20'
                                  }`}
                                >
                                  {qtyDiff > 0 ? '+' : ''}
                                  {formatKg(qtyDiff)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-3 sm:justify-end">
                            <div>
                              <label
                                htmlFor={`weigh-qty-${item.id}`}
                                className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                              >
                                Actual Scale (kg)
                              </label>
                              <div className="relative">
                                <input
                                  id={`weigh-qty-${item.id}`}
                                  type="number"
                                  inputMode="decimal"
                                  step="0.1"
                                  min="0.1"
                                  disabled={saving}
                                  value={item.rawInput}
                                  onChange={(e) =>
                                    handleQtyChange(item.id, e.target.value)
                                  }
                                  className={`w-28 rounded-xl border bg-white py-1.5 pr-9 pl-3 font-sans text-sm font-bold text-[#1D1D1F] tabular-nums transition focus:ring-2 focus:outline-none ${
                                    check.valid
                                      ? 'border-slate-200/90 focus:border-[#007AFF] focus:ring-[#007AFF]/25'
                                      : 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                                  }`}
                                />
                                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] font-semibold text-[#6E6E73]">
                                  kg
                                </span>
                              </div>
                              {!check.valid && check.error && (
                                <p className="mt-0.5 text-[10px] font-medium text-rose-600">
                                  {check.error}
                                </p>
                              )}
                            </div>

                            <div className="min-w-[5.75rem] text-right">
                              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                                New Subtotal
                              </span>
                              <span className="font-sans text-sm font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
                                {formatPHP(lineSubtotal)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Real-Time Financial Reconciliation Preview */}
              <div className="rounded-2xl border border-slate-200/80 bg-white/75 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#6E6E73]">
                  Live Reconciliation Preview
                </p>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200/75 bg-white/85 px-3.5 py-2.5">
                    <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Original Total
                    </span>
                    <span className="mt-0.5 block font-sans text-base font-bold text-[#3A3A3C] tabular-nums">
                      {formatPHP(originalTotal)}
                    </span>
                  </div>

                  <div className="rounded-xl border border-[#007AFF]/25 bg-[#007AFF]/[0.06] px-3.5 py-2.5">
                    <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#007AFF]">
                      New Actual Total
                    </span>
                    <span className="mt-0.5 block font-sans text-base font-extrabold text-[#1D1D1F] tabular-nums">
                      {formatPHP(newTotal)}
                    </span>
                    {totalDelta !== 0 && (
                      <span className="block font-sans text-[11px] font-semibold text-[#007AFF] tabular-nums">
                        {totalDelta > 0 ? '+' : ''}
                        {formatPHP(totalDelta)}
                      </span>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200/75 bg-white/85 px-3.5 py-2.5">
                    <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Already Paid
                    </span>
                    <span className="mt-0.5 block font-sans text-base font-bold text-emerald-700 tabular-nums">
                      {formatPHP(amountPaid)}
                    </span>
                  </div>
                </div>

                {/* Resulting Outcome Highlight */}
                {outcomeType === 'balance_due' && (
                  <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-rose-200/90 bg-rose-50/85 px-4 py-3 text-xs text-rose-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          Remaining Balance Due &rarr; Status will become Partial
                        </span>
                        <span className="font-sans text-sm font-extrabold tabular-nums">
                          {formatPHP(remainingBalance)}
                        </span>
                      </div>
                      <p className="mt-1 leading-relaxed opacity-90">
                        Customer will be prompted on their Live Order Tracker to
                        pay the difference via GCash or schedule COD collection
                        before delivery release.
                      </p>
                    </div>
                  </div>
                )}

                {outcomeType === 'refund_due' && (
                  <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-sky-200/90 bg-sky-50/85 px-4 py-3 text-xs text-sky-800">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          Overpaid &rarr; Status will become Refund Due
                        </span>
                        <span className="font-sans text-sm font-extrabold tabular-nums">
                          {formatPHP(refundDue)}
                        </span>
                      </div>
                      <p className="mt-1 leading-relaxed opacity-90">
                        Actual load is lighter than booked. Customer will see the
                        exact refund credit due on their tracker.
                      </p>
                    </div>
                  </div>
                )}

                {outcomeType === 'exact' && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-emerald-200/90 bg-emerald-50/85 px-4 py-3 text-xs font-semibold text-emerald-800">
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      Exact Match — Order remains fully Paid
                    </span>
                    <span className="font-sans font-extrabold tabular-nums">
                      {formatPHP(0)} due
                    </span>
                  </div>
                )}

                {outcomeType === 'unpaid' && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-amber-200/90 bg-amber-50/85 px-4 py-3 text-xs font-semibold text-amber-800">
                    <span className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                      No approved payment yet — Order stays Unpaid
                    </span>
                    <span className="font-sans font-extrabold tabular-nums">
                      {formatPHP(newTotal)} due
                    </span>
                  </div>
                )}
              </div>

              {/* Optional Weigh-In Note */}
              <div className="rounded-2xl border border-slate-200/80 bg-white/75 p-4">
                <label
                  htmlFor="weigh-adjustment-note"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73]"
                >
                  <FileText className="h-3.5 w-3.5 text-[#007AFF]" />
                  Weigh-In Note{' '}
                  <span className="font-normal normal-case text-[#6E6E73]">
                    (optional, visible to customer)
                  </span>
                </label>
                <textarea
                  id="weigh-adjustment-note"
                  rows={2}
                  maxLength={350}
                  disabled={saving}
                  value={adjustmentNote}
                  onChange={(e) => setAdjustmentNote(e.target.value)}
                  placeholder='e.g., Actual shop scale reading: 20 kg (or "Customer declined extra 5 kg; 15 kg washed, 5 kg returned unwashed")'
                  className="mt-2 block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                />
              </div>
            </form>

            {/* Footer */}
            <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200/70 bg-white/55 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="weigh-verify-form"
                disabled={saving}
                className="btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving Weigh-In...</span>
                  </>
                ) : (
                  <>
                    <Scale className="h-4 w-4" />
                    <span>Save Weigh-In Verification</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
