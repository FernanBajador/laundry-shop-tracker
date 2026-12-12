import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Loader2,
  MapPin,
  Phone,
  Scale,
  Settings2,
  Smartphone,
  Store,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import OrderLocationMap from '../maps/OrderLocationMap';
import { isValidCoordinatePair } from '../maps/leafletConfig';
import {
  ORDER_STATUSES,
  type Order,
  type OrderPayment,
  type OrderStatus,
  type PaymentStatus,
  type UnitType,
} from '../../types/database';
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  SERVICE_MODE_LABELS,
  decodeAssignedRider,
  encodeAssignedRider,
  formatKg,
  formatPHP,
  fromDateTimeLocalInputValue,
  getNextOrderStage,
  getOrderBalanceSummary,
  hasPendingCodBalanceSettlement,
  isOrderReleaseBlocked,
  normalizePaymentStatus,
  roundCurrency,
  toDateTimeLocalInputValue,
} from '../../utils/orders';
import { SPRING_SNAPPY } from '../../utils/motion';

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
  payments: OrderPayment[];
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
): { valid: boolean; value: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, value: 0, error: 'Required (> 0 kg)' };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { valid: false, value: 0, error: 'Must be > 0 kg' };
  }
  if (parsed > 9999) {
    return { valid: false, value: 0, error: 'Exceeds max limit' };
  }
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { valid: false, value: 0, error: 'Max 2 decimals (e.g., 3.25)' };
  }
  return { valid: true, value: roundCurrency(parsed) };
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
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('Unpaid');
  const [editableItems, setEditableItems] = useState<EditableItemState[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open || !order) return;
    const decodedRider = decodeAssignedRider(order.assigned_rider);
    setStatus(order.status);
    setStatusNote('');
    setRiderName(decodedRider.riderName);
    setRiderContact(decodedRider.riderContact);
    setEtaLocal(toDateTimeLocalInputValue(order.estimated_delivery_at));
    setPaymentStatus(normalizePaymentStatus(order.payment_status));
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

  const isVisible = open && Boolean(order);
  const nextStage = order ? getNextOrderStage(status) : null;
  const releaseBlocked = order
    ? isOrderReleaseBlocked({ payment_status: paymentStatus }, order.payments)
    : false;
  const pendingCodBalance = order
    ? hasPendingCodBalanceSettlement(order.payments)
    : null;
  const balanceSummary = order
    ? getOrderBalanceSummary({
        total_amount: recalculatedTotal,
        amount_paid: order.amount_paid,
        payment_status: paymentStatus,
      })
    : null;
  const nextStageBlocked =
    releaseBlocked &&
    (nextStage === 'out_for_delivery' || nextStage === 'completed');
  const displayError = validationError ?? serverError;
  const totalDelta = order
    ? roundCurrency(recalculatedTotal - order.total_amount)
    : 0;

  const handleItemRawChange = (itemId: string, rawValue: string) => {
    setValidationError(null);
    setEditableItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const check = validateItemQuantity(rawValue);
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
    if (
      releaseBlocked &&
      (nextStage === 'out_for_delivery' || nextStage === 'completed')
    ) {
      setValidationError(
        'Settle Partial Balance or log COD collection before releasing this order for delivery or completion.',
      );
      return;
    }
    setStatus(nextStage);
    setValidationError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!order) return;
    setValidationError(null);

    const validatedItems: Array<{
      id: string;
      quantity: number;
      changed: boolean;
    }> = [];

    for (const item of editableItems) {
      const check = validateItemQuantity(item.rawInput);
      if (!check.valid) {
        setValidationError(
          `Invalid weight (kg) for "${item.serviceName}": ${check.error}`,
        );
        return;
      }
      validatedItems.push({
        id: item.id,
        quantity: check.value,
        changed: check.value !== item.originalQuantity,
      });
    }

    if (
      releaseBlocked &&
      (status === 'out_for_delivery' || status === 'completed')
    ) {
      setValidationError(
        'Settle Partial Balance or log COD collection before advancing to Out for Delivery or Completed.',
      );
      return;
    }

    const etaIso = etaLocal.trim()
      ? fromDateTimeLocalInputValue(etaLocal)
      : null;
    if (etaLocal.trim() && !etaIso) {
      setValidationError(
        'Please enter a valid Estimated Delivery / Ready Time.',
      );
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
    <AnimatePresence>
      {isVisible && order && (
        <motion.div
          key="manage-order-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/25 p-3 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manage-order-modal-title"
          onClick={() => {
            if (!saving) onClose();
          }}
        >
          <motion.div
            key="manage-order-panel"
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
            className="glass-panel my-auto flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0071E3]/12 text-[#0071E3]">
                  <Settings2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="manage-order-modal-title"
                      className="font-display text-base font-bold tracking-tight text-[#1D1D1F]"
                    >
                      Manage Order
                    </h2>
                    <span className="rounded-xl border border-slate-200/85 bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-[#1D1D1F] shadow-2xs">
                      {order.tracking_code}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#6E6E73]">
                    {order.customerName}
                    {order.customerPhone ? ` · ${order.customerPhone}` : ''}{' '}
                    &middot; {SERVICE_MODE_LABELS[order.service_mode]}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                aria-label="Close manage order modal"
                className="rounded-xl p-1.5 text-[#6E6E73] transition hover:bg-slate-200/60 hover:text-[#1D1D1F] disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <form
              id="manage-order-form"
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
              className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6"
            >
              {displayError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200/90 bg-rose-50/90 px-3.5 py-2.5 text-sm text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{displayError}</span>
                </div>
              )}

              {/* 1. Order Status & Quick Advance */}
              <div className="rounded-2xl border border-slate-200/80 bg-white/75 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="admin-order-status"
                    className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73]"
                  >
                    <ClipboardList className="h-4 w-4 text-[#0071E3]" />
                    Order Lifecycle Status
                  </label>

                  {nextStage && (
                    <button
                      type="button"
                      disabled={saving || nextStageBlocked}
                      title={
                        nextStageBlocked
                          ? 'Settle Partial Balance or log COD collection before release'
                          : undefined
                      }
                      onClick={handleAdvanceNextStage}
                      className="btn-apple-blue inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Advance to {ORDER_STATUS_META[nextStage].label}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {releaseBlocked && balanceSummary && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200/85 bg-rose-50/85 px-3 py-2 text-xs text-rose-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>
                      <strong>Delivery Hold Active:</strong> Settle Partial
                      Balance ({formatPHP(balanceSummary.remainingBalance)}) or
                      log COD collection before releasing to Out for Delivery or
                      Completed.
                    </span>
                  </div>
                )}

                {!releaseBlocked && pendingCodBalance && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/85 bg-amber-50/85 px-3 py-2 text-xs text-amber-800">
                    <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      <strong>Rider COD Instruction:</strong> Collect{' '}
                      <span className="font-bold tabular-nums">
                        {formatPHP(pendingCodBalance.amount)}
                      </span>{' '}
                      COD Balance on Delivery.
                    </span>
                  </div>
                )}

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <select
                      id="admin-order-status"
                      disabled={saving}
                      value={status}
                      onChange={(e) => setStatus(e.target.value as OrderStatus)}
                      className="block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-sm font-semibold text-[#1D1D1F] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none"
                    >
                      {ORDER_STATUSES.map((st) => {
                        const optDisabled =
                          releaseBlocked &&
                          (st === 'out_for_delivery' || st === 'completed');
                        return (
                          <option key={st} value={st} disabled={optDisabled}>
                            {ORDER_STATUS_META[st].label}
                            {optDisabled ? ' (Held — Partial Balance)' : ''}
                          </option>
                        );
                      })}
                    </select>
                    {status !== order.status && (
                      <p className="mt-1.5 text-[11px] font-medium text-[#0071E3]">
                        Changing from {ORDER_STATUS_META[order.status].label}{' '}
                        &rarr; {ORDER_STATUS_META[status].label} (auto-logged)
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
                      className="block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                    />
                    <p className="mt-1.5 text-[11px] text-[#6E6E73]">
                      Optional staff note saved to{' '}
                      <code className="font-mono">order_status_logs</code>.
                    </p>
                  </div>
                </div>
              </div>

              {/* 2. Rider Assignment & ETA */}
              <div className="rounded-2xl border border-slate-200/80 bg-white/75 p-4">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73]">
                  {order.service_mode === 'pickup_delivery' ? (
                    <Truck className="h-4 w-4 text-[#0071E3]" />
                  ) : (
                    <Store className="h-4 w-4 text-indigo-600" />
                  )}
                  Rider Assignment &amp; Estimated Delivery / Ready Time
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="admin-rider-name"
                      className="flex items-center gap-1 text-xs font-semibold text-[#3A3A3C]"
                    >
                      <UserIcon className="h-3.5 w-3.5 text-[#6E6E73]" />
                      Rider Name
                    </label>
                    <input
                      id="admin-rider-name"
                      type="text"
                      disabled={saving}
                      value={riderName}
                      onChange={(e) => setRiderName(e.target.value)}
                      placeholder="e.g., Marco Santos"
                      className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-rider-contact"
                      className="flex items-center gap-1 text-xs font-semibold text-[#3A3A3C]"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#6E6E73]" />
                      Rider Contact
                    </label>
                    <input
                      id="admin-rider-contact"
                      type="text"
                      disabled={saving}
                      value={riderContact}
                      onChange={(e) => setRiderContact(e.target.value)}
                      placeholder="e.g., 0917-555-0148"
                      className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="admin-order-eta"
                      className="flex items-center gap-1 text-xs font-semibold text-[#3A3A3C]"
                    >
                      <CalendarClock className="h-3.5 w-3.5 text-[#6E6E73]" />
                      {order.service_mode === 'walk_in'
                        ? 'Estimated Ready for Pick-Up (ETA)'
                        : 'Estimated Delivery Time (ETA)'}
                    </label>
                    {etaLocal && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setEtaLocal('')}
                        className="text-[11px] font-semibold text-[#6E6E73] transition hover:text-rose-600"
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
                    className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2 font-mono text-sm text-[#1D1D1F] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                  />
                </div>

                {order.service_mode === 'pickup_delivery' &&
                  (order.pickup_address?.trim() ||
                    isValidCoordinatePair(order.pickup_lat, order.pickup_lng)) && (
                    <div className="mt-3.5 space-y-2.5 border-t border-slate-200/70 pt-3.5">
                      {order.pickup_address?.trim() && (
                        <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-white/85 px-3 py-2 text-xs text-[#3A3A3C]">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                          <div className="min-w-0">
                            <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                              Pick-Up &amp; Delivery Address
                            </span>
                            <span className="mt-0.5 block break-words font-medium text-[#1D1D1F]">
                              {order.pickup_address.trim()}
                            </span>
                          </div>
                        </div>
                      )}

                      {isValidCoordinatePair(order.pickup_lat, order.pickup_lng) && (
                        <OrderLocationMap
                          lat={order.pickup_lat}
                          lng={order.pickup_lng}
                          address={order.pickup_address}
                          title="Pinned Customer House Location"
                        />
                      )}
                    </div>
                  )}
              </div>

              {/* 3. Payment Status Toggle */}
              <div className="rounded-2xl border border-slate-200/80 bg-white/75 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73]">
                    {order.payment_method === 'gcash' ? (
                      <Smartphone className="h-4 w-4 text-[#0071E3]" />
                    ) : (
                      <Banknote className="h-4 w-4 text-emerald-600" />
                    )}
                    Payment Status ({PAYMENT_METHOD_LABELS[order.payment_method]}
                    )
                  </div>

                  <div className="inline-flex flex-wrap rounded-xl border border-slate-200/85 bg-slate-100/80 p-1">
                    {(['Unpaid', 'Partial', 'Paid', 'Refund Due'] as PaymentStatus[]).map(
                      (ps) => {
                        const active = paymentStatus === ps;
                        const activeClass =
                          ps === 'Paid'
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : ps === 'Partial'
                              ? 'bg-rose-600 text-white shadow-2xs'
                              : ps === 'Refund Due'
                                ? 'bg-sky-600 text-white shadow-2xs'
                                : 'bg-amber-500 text-white shadow-2xs';
                        return (
                          <button
                            key={ps}
                            type="button"
                            disabled={saving}
                            onClick={() => setPaymentStatus(ps)}
                            aria-pressed={active}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                              active
                                ? activeClass
                                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                            }`}
                          >
                            {ps === 'Paid' && (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            {ps}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>
              </div>

              {/* 4. Adjust Actual Item Quantities */}
              <div className="rounded-2xl border border-slate-200/80 bg-white/75 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73]">
                    <Scale className="h-4 w-4 text-[#007AFF]" />
                    Actual Load Weights (kg) &amp; Recalculated Total
                  </div>
                  <span className="text-[11px] text-[#6E6E73]">
                    Adjust shop scale weights in kg
                  </span>
                </div>

                {editableItems.length === 0 ? (
                  <p className="mt-3 text-xs text-[#6E6E73]">
                    No line items attached to this order.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {editableItems.map((item) => {
                      const validation = validateItemQuantity(item.rawInput);
                      const lineSubtotal = roundCurrency(
                        item.quantity * item.unit_price,
                      );

                      return (
                        <div
                          key={item.id}
                          className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-white/90 p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold text-[#1D1D1F]">
                              {item.serviceName}
                            </p>
                            <p className="font-sans text-xs text-[#6E6E73] tabular-nums">
                              {formatPHP(item.unit_price)} / kg
                              {item.quantity !== item.originalQuantity && (
                                <span className="ml-2 font-sans font-semibold text-[#007AFF]">
                                  (was {formatKg(item.originalQuantity)})
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-3 sm:justify-end">
                            <div>
                              <div className="relative">
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  step="0.1"
                                  min="0.1"
                                  disabled={saving}
                                  value={item.rawInput}
                                  onChange={(e) =>
                                    handleItemRawChange(item.id, e.target.value)
                                  }
                                  aria-label={`${item.serviceName} actual weight in kg`}
                                  className={`w-28 rounded-xl border bg-white py-1.5 pr-9 pl-2.5 font-sans text-xs font-bold text-[#1D1D1F] tabular-nums transition focus:ring-2 focus:outline-none ${
                                    validation.valid
                                      ? 'border-slate-200/90 focus:border-[#007AFF] focus:ring-[#007AFF]/30'
                                      : 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                                  }`}
                                />
                                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] font-medium text-[#6E6E73]">
                                  kg
                                </span>
                              </div>
                              {!validation.valid && validation.error && (
                                <p className="mt-0.5 text-[10px] font-medium text-rose-600">
                                  {validation.error}
                                </p>
                              )}
                            </div>

                            <span className="min-w-[5.5rem] text-right font-sans text-sm font-bold text-[#1D1D1F] tabular-nums">
                              {formatPHP(lineSubtotal)}
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#1D1D1F] px-4 py-3.5 text-white">
                      <div>
                        <span className="block text-xs font-semibold text-slate-300">
                          Updated Grand Total
                        </span>
                        {totalDelta !== 0 && (
                          <span className="font-mono text-[11px] text-sky-300">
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
            <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200/70 bg-white/55 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="manage-order-form"
                disabled={saving}
                className="btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Order Updates
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
