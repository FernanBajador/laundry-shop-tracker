import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Phone,
  Scale,
  Settings2,
  Smartphone,
  Store,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  ORDER_STATUSES,
  type Order,
  type OrderStatus,
  type PaymentStatus,
  type UnitType,
} from '../../types/database';
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  SERVICE_MODE_LABELS,
  UNIT_TYPE_LABELS,
  decodeAssignedRider,
  encodeAssignedRider,
  formatPHP,
  fromDateTimeLocalInputValue,
  getNextOrderStage,
  roundCurrency,
  toDateTimeLocalInputValue,
} from '../../utils/orders';

export interface AdminOrderLineItem {
  id: string;
  service_id: string;
  serviceName: string;
  unitType: UnitType | null;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface AdminOrderRecord extends Order {
  customerName: string;
  customerPhone: string | null;
  items: AdminOrderLineItem[];
}

export interface ManageOrderSubmitPayload {
  orderId: string;
  previousStatus: OrderStatus;
  status: OrderStatus;
  statusNote: string;
  assigned_rider: string | null;
  estimated_delivery_at: string | null;
  payment_status: PaymentStatus;
  total_amount: number;
  updatedItems: Array<{
    id: string;
    quantity: number;
    changed: boolean;
  }>;
}

interface ManageOrderModalProps {
  open: boolean;
  order: AdminOrderRecord | null;
  saving: boolean;
  serverError: string | null;
  onSubmit: (payload: ManageOrderSubmitPayload) => Promise<void>;
  onClose: () => void;
}

interface EditableItemState {
  id: string;
  serviceName: string;
  unitType: UnitType | null;
  originalQuantity: number;
  quantity: number;
  rawInput: string;
  unit_price: number;
}

function validateItemQuantity(
  raw: string,
  unitType: UnitType | null,
): { valid: boolean; value: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, value: 0, error: 'Required (> 0)' };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { valid: false, value: 0, error: 'Must be > 0' };
  }
  if (parsed > 9999) {
    return { valid: false, value: 0, error: 'Exceeds max limit' };
  }
  if (unitType === 'kg' || unitType === null) {
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      return { valid: false, value: 0, error: 'Max 2 decimals (e.g., 3.25)' };
    }
    return { valid: true, value: roundCurrency(parsed) };
  }
  if (!Number.isInteger(parsed) || !/^\d+$/.test(trimmed)) {
    return { valid: false, value: 0, error: `Whole ${unitType}s only` };
  }
  return { valid: true, value: parsed };
}

export default function ManageOrderModal({
  open,
  order,
  saving,
  serverError,
  onSubmit,
  onClose,
}: ManageOrderModalProps) {
  const [status, setStatus] = useState<OrderStatus>('pending');
  const [statusNote, setStatusNote] = useState('');
  const [riderName, setRiderName] = useState('');
  const [riderContact, setRiderContact] = useState('');
  const [etaLocal, setEtaLocal] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('unpaid');
  const [editableItems, setEditableItems] = useState<EditableItemState[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !order) return;
    const decodedRider = decodeAssignedRider(order.assigned_rider);
    setStatus(order.status);
    setStatusNote('');
    setRiderName(decodedRider.riderName);
    setRiderContact(decodedRider.riderContact);
    setEtaLocal(toDateTimeLocalInputValue(order.estimated_delivery_at));
    setPaymentStatus(order.payment_status);
    setEditableItems(
      order.items.map((item) => ({
        id: item.id,
        serviceName: item.serviceName,
        unitType: item.unitType,
        originalQuantity: item.quantity,
        quantity: item.quantity,
        rawInput: String(item.quantity),
        unit_price: item.unit_price,
      })),
    );
    setValidationError(null);
  }, [open, order]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  const recalculatedTotal = useMemo(() => {
    if (!order) return 0;
    if (editableItems.length === 0) return roundCurrency(order.total_amount);
    const sum = editableItems.reduce(
      (acc, item) => acc + roundCurrency(item.quantity * item.unit_price),
      0,
    );
    return roundCurrency(sum);
  }, [editableItems, order]);

  if (!open || !order) return null;

  const nextStage = getNextOrderStage(status);
  const displayError = validationError ?? serverError;
  const totalDelta = roundCurrency(recalculatedTotal - order.total_amount);

  const handleItemRawChange = (itemId: string, rawValue: string) => {
    setValidationError(null);
    setEditableItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const check = validateItemQuantity(rawValue, item.unitType);
        return {
          ...item,
          rawInput: rawValue,
          quantity: check.valid ? check.value : item.quantity,
        };
      }),
    );
  };

  const handleAdvanceNextStage = () => {
    if (!nextStage) return;
    setStatus(nextStage);
    setValidationError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    const validatedItems: Array<{
      id: string;
      quantity: number;
      changed: boolean;
    }> = [];

    for (const item of editableItems) {
      const check = validateItemQuantity(item.rawInput, item.unitType);
      if (!check.valid) {
        setValidationError(`Invalid quantity for "${item.serviceName}": ${check.error}`);
        return;
      }
      validatedItems.push({
        id: item.id,
        quantity: check.value,
        changed: check.value !== item.originalQuantity,
      });
    }

    const etaIso = etaLocal.trim() ? fromDateTimeLocalInputValue(etaLocal) : null;
    if (etaLocal.trim() && !etaIso) {
      setValidationError('Please enter a valid Estimated Delivery / Ready Time.');
      return;
    }

    await onSubmit({
      orderId: order.id,
      previousStatus: order.status,
      status,
      statusNote: statusNote.trim(),
      assigned_rider: encodeAssignedRider(riderName, riderContact),
      estimated_delivery_at: etaIso,
      payment_status: paymentStatus,
      total_amount: recalculatedTotal,
      updatedItems: validatedItems,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-order-modal-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="my-auto flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Settings2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="manage-order-modal-title"
                  className="text-base font-bold text-slate-900"
                >
                  Manage Order
                </h2>
                <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                  {order.tracking_code}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {order.customerName}
                {order.customerPhone ? ` · ${order.customerPhone}` : ''} &middot;{' '}
                {SERVICE_MODE_LABELS[order.service_mode]}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close manage order modal"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <form
          id="manage-order-form"
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6"
        >
          {displayError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{displayError}</span>
            </div>
          )}

          {/* 1. Order Status & Quick Advance */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="admin-order-status"
                className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700"
              >
                <ClipboardList className="h-4 w-4 text-indigo-600" />
                Order Lifecycle Status
              </label>

              {nextStage && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleAdvanceNextStage}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-sky-700 disabled:opacity-50"
                >
                  Advance to {ORDER_STATUS_META[nextStage].label}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <select
                  id="admin-order-status"
                  disabled={saving}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as OrderStatus)}
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                >
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {ORDER_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
                {status !== order.status && (
                  <p className="mt-1 text-[11px] font-medium text-indigo-700">
                    Changing from {ORDER_STATUS_META[order.status].label} &rarr;{' '}
                    {ORDER_STATUS_META[status].label} (auto-logged by DB trigger)
                  </p>
                )}
              </div>

              <div>
                <input
                  type="text"
                  maxLength={280}
                  disabled={saving}
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Optional remark for timeline log..."
                  aria-label="Optional status remark"
                  className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Optional staff note saved to <code className="font-mono">order_status_logs</code>.
                </p>
              </div>
            </div>
          </div>

          {/* 2. Rider Assignment & ETA */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
              {order.service_mode === 'pickup_delivery' ? (
                <Truck className="h-4 w-4 text-sky-600" />
              ) : (
                <Store className="h-4 w-4 text-indigo-600" />
              )}
              Rider Assignment &amp; Estimated Delivery / Ready Time
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="admin-rider-name"
                  className="flex items-center gap-1 text-xs font-medium text-slate-600"
                >
                  <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                  Rider Name
                </label>
                <input
                  id="admin-rider-name"
                  type="text"
                  disabled={saving}
                  value={riderName}
                  onChange={(e) => setRiderName(e.target.value)}
                  placeholder="e.g., Marco Santos"
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-rider-contact"
                  className="flex items-center gap-1 text-xs font-medium text-slate-600"
                >
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  Rider Contact
                </label>
                <input
                  id="admin-rider-contact"
                  type="text"
                  disabled={saving}
                  value={riderContact}
                  onChange={(e) => setRiderContact(e.target.value)}
                  placeholder="e.g., 0917-555-0148"
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="admin-order-eta"
                  className="flex items-center gap-1 text-xs font-medium text-slate-600"
                >
                  <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
                  {order.service_mode === 'walk_in'
                    ? 'Estimated Ready for Pick-Up (ETA)'
                    : 'Estimated Delivery Time (ETA)'}
                </label>
                {etaLocal && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setEtaLocal('')}
                    className="text-[11px] font-semibold text-slate-500 transition hover:text-rose-600"
                  >
                    Clear ETA
                  </button>
                )}
              </div>
              <input
                id="admin-order-eta"
                type="datetime-local"
                disabled={saving}
                value={etaLocal}
                onChange={(e) => setEtaLocal(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
          </div>

          {/* 3. Payment Status Toggle */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                {order.payment_method === 'gcash' ? (
                  <Smartphone className="h-4 w-4 text-sky-600" />
                ) : (
                  <Banknote className="h-4 w-4 text-emerald-600" />
                )}
                Payment Status ({PAYMENT_METHOD_LABELS[order.payment_method]})
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setPaymentStatus('unpaid')}
                  aria-pressed={paymentStatus === 'unpaid'}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    paymentStatus === 'unpaid'
                      ? 'bg-amber-500 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Unpaid
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setPaymentStatus('paid')}
                  aria-pressed={paymentStatus === 'paid'}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    paymentStatus === 'paid'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Paid
                </button>
              </div>
            </div>
          </div>

          {/* 4. Adjust Actual Item Quantities (e.g., Shop Scale Weighing) */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
                <Scale className="h-4 w-4 text-indigo-600" />
                Actual Item Quantities &amp; Recalculated Total
              </div>
              <span className="text-[11px] text-slate-500">
                Adjust weighed kg / piece counts at the shop
              </span>
            </div>

            {editableItems.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No line items attached to this order.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {editableItems.map((item) => {
                  const isKg = item.unitType === 'kg' || item.unitType === null;
                  const unitShort = item.unitType
                    ? UNIT_TYPE_LABELS[item.unitType].short
                    : 'unit';
                  const validation = validateItemQuantity(
                    item.rawInput,
                    item.unitType,
                  );
                  const lineSubtotal = roundCurrency(
                    item.quantity * item.unit_price,
                  );

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-slate-900">
                          {item.serviceName}
                        </p>
                        <p className="font-mono text-xs text-slate-500">
                          {formatPHP(item.unit_price)} / {unitShort}
                          {item.quantity !== item.originalQuantity && (
                            <span className="ml-2 font-sans font-semibold text-indigo-600">
                              (was {item.originalQuantity} {unitShort})
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:justify-end">
                        <div>
                          <div className="relative">
                            <input
                              type="number"
                              inputMode={isKg ? 'decimal' : 'numeric'}
                              step={isKg ? '0.1' : '1'}
                              min={isKg ? '0.1' : '1'}
                              disabled={saving}
                              value={item.rawInput}
                              onChange={(e) =>
                                handleItemRawChange(item.id, e.target.value)
                              }
                              aria-label={`${item.serviceName} actual quantity`}
                              className={`w-28 rounded-lg border bg-white py-1.5 pr-9 pl-2.5 font-mono text-xs font-bold text-slate-900 focus:ring-2 focus:outline-none ${
                                validation.valid
                                  ? 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20'
                                  : 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                              }`}
                            />
                            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] font-medium text-slate-500">
                              {unitShort}
                            </span>
                          </div>
                          {!validation.valid && validation.error && (
                            <p className="mt-0.5 text-[10px] font-medium text-rose-600">
                              {validation.error}
                            </p>
                          )}
                        </div>

                        <span className="min-w-[5.5rem] text-right font-mono text-sm font-bold text-slate-900">
                          {formatPHP(lineSubtotal)}
                        </span>
                      </div>
                    </div>
                  );
                })}

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900 px-4 py-3 text-white">
                  <div>
                    <span className="block text-xs font-semibold text-slate-300">
                      Updated Grand Total
                    </span>
                    {totalDelta !== 0 && (
                      <span className="text-[11px] text-sky-300">
                        {totalDelta > 0 ? '+' : ''}
                        {formatPHP(totalDelta)} from original{' '}
                        {formatPHP(order.total_amount)}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-lg font-extrabold">
                    {formatPHP(recalculatedTotal)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </form>

        {/* Modal Footer */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="manage-order-form"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Order Updates
          </button>
        </div>
      </div>
    </div>
  );
}
