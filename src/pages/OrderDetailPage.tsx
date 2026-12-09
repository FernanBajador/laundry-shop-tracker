import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Droplets,
  FileText,
  History,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  Printer,
  RefreshCw,
  ShoppingBag,
  Smartphone,
  Store,
  Truck,
  User as UserIcon,
  Wind,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import ClaimStubModal, {
  type ClaimStubCustomer,
  type ClaimStubLineItem,
} from '../components/orders/ClaimStubModal';
import OrderReviewCard from '../components/orders/OrderReviewCard';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type {
  Order,
  OrderReview,
  OrderStatus,
  OrderStatusLog,
  ServiceMode,
  UnitType,
} from '../types/database';
import {
  ACTIVE_ORDER_STAGES,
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
} from '../utils/orders';

type ActiveStage = Exclude<OrderStatus, 'cancelled'>;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getStageDisplay(
  stage: ActiveStage,
  serviceMode: ServiceMode,
): { label: string; icon: typeof Clock } {
  switch (stage) {
    case 'pending':
      return {
        label: serviceMode === 'walk_in' ? 'Order Placed' : 'Pending Pick-Up',
        icon: ClipboardList,
      };
    case 'picked_up':
      return {
        label: serviceMode === 'walk_in' ? 'Checked In' : 'Picked Up',
        icon: serviceMode === 'walk_in' ? PackageCheck : Truck,
      };
    case 'washing':
      return { label: 'Washing', icon: Droplets };
    case 'drying':
      return { label: 'Drying', icon: Wind };
    case 'folding':
      return { label: 'Folding', icon: Layers };
    case 'out_for_delivery':
      return {
        label: serviceMode === 'walk_in' ? 'Ready for Pickup' : 'Out for Delivery',
        icon: serviceMode === 'walk_in' ? Store : Navigation,
      };
    case 'completed':
      return { label: 'Completed', icon: CheckCircle2 };
  }
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, profile } = useAuth();

  const [order, setOrder] = useState<Order | null>(null);
  const [customer, setCustomer] = useState<ClaimStubCustomer | null>(null);
  const [items, setItems] = useState<ClaimStubLineItem[]>([]);
  const [statusLogs, setStatusLogs] = useState<OrderStatusLog[]>([]);
  const [review, setReview] = useState<OrderReview | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [claimStubOpen, setClaimStubOpen] = useState(false);

  const isAdmin = profile?.role === 'admin';
  const backRoute = isAdmin ? '/admin/orders' : '/customer';
  const backLabel = isAdmin ? 'Back to Order Queue' : 'Back to My Orders';

  const loadOrderDetails = useCallback(
    async (isBackgroundRefresh = false) => {
      if (!id || !UUID_REGEX.test(id)) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      if (isBackgroundRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      setNotFound(false);

      const [orderRes, logsRes, reviewRes] = await Promise.all([
        supabase
          .from('orders')
          .select(
            `
            id,
            tracking_code,
            customer_id,
            service_mode,
            pickup_address,
            pickup_date,
            status,
            payment_method,
            payment_status,
            total_amount,
            estimated_delivery_at,
            assigned_rider,
            special_instructions,
            created_at,
            profiles:customer_id (
              id,
              full_name,
              phone
            ),
            order_items (
              id,
              service_id,
              quantity,
              unit_price,
              subtotal,
              services (
                id,
                name,
                unit_type
              )
            )
          `,
          )
          .eq('id', id)
          .maybeSingle(),
        supabase
          .from('order_status_logs')
          .select('id, order_id, status, updated_by, location_note, notes, changed_at')
          .eq('order_id', id)
          .order('changed_at', { ascending: false }),
        supabase
          .from('order_reviews')
          .select('id, order_id, customer_id, rating, comment, created_at')
          .eq('order_id', id)
          .maybeSingle(),
      ]);

      if (orderRes.error) {
        setError(`Unable to load order details: ${orderRes.error.message}`);
        setReview(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (!orderRes.data) {
        setOrder(null);
        setReview(null);
        setNotFound(true);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (logsRes.error) {
        setError(`Loaded order, but failed to load status timeline: ${logsRes.error.message}`);
      } else if (reviewRes.error) {
        setError(`Loaded order, but failed to load order review: ${reviewRes.error.message}`);
      }

      const row = orderRes.data;

      // Extract joined customer profile safely
      const profileRel = row.profiles as unknown as
        | { id: string; full_name: string; phone: string | null }
        | Array<{ id: string; full_name: string; phone: string | null }>
        | null;
      const profileObj = Array.isArray(profileRel) ? profileRel[0] : profileRel;

      // Extract joined order items safely (handles archived/inactive services gracefully)
      const rawItems = (row.order_items ?? []) as unknown as Array<{
        id: string;
        service_id: string;
        quantity: number;
        unit_price: number;
        subtotal: number;
        services:
          | { id: string; name: string; unit_type: UnitType }
          | Array<{ id: string; name: string; unit_type: UnitType }>
          | null;
      }>;

      const mappedItems: ClaimStubLineItem[] = rawItems.map((item) => {
        const svcObj = Array.isArray(item.services)
          ? item.services[0]
          : item.services;
        return {
          id: item.id,
          serviceName: svcObj?.name ?? 'Laundry Service',
          unitType: svcObj?.unit_type ?? null,
          quantity: Number(item.quantity),
          unit_price: Number(item.unit_price),
          subtotal: Number(item.subtotal),
        };
      });

      setOrder({
        id: row.id,
        tracking_code: row.tracking_code,
        customer_id: row.customer_id,
        service_mode: row.service_mode,
        pickup_address: row.pickup_address,
        pickup_date: row.pickup_date,
        status: row.status,
        payment_method: row.payment_method,
        payment_status: row.payment_status,
        total_amount: Number(row.total_amount),
        estimated_delivery_at: row.estimated_delivery_at,
        assigned_rider: row.assigned_rider,
        special_instructions: row.special_instructions,
        created_at: row.created_at,
      });

      setCustomer(
        profileObj
          ? { full_name: profileObj.full_name, phone: profileObj.phone }
          : null,
      );
      setItems(mappedItems);
      setStatusLogs(logsRes.data ?? []);
      setReview(reviewRes.data ?? null);
      setLoading(false);
      setRefreshing(false);
    },
    [id],
  );

  useEffect(() => {
    void loadOrderDetails(false);
  }, [loadOrderDetails]);

  // Map earliest/latest logged timestamp per stage for stepper subtitles
  const stageTimestampMap = useMemo(() => {
    const map = new Map<OrderStatus, string>();
    // statusLogs is newest-first; keep the most recent timestamp for each status
    for (const log of statusLogs) {
      if (!map.has(log.status)) {
        map.set(log.status, log.changed_at);
      }
    }
    return map;
  }, [statusLogs]);

  const decodedNotes = useMemo(
    () => decodeSpecialInstructions(order?.special_instructions),
    [order?.special_instructions],
  );

  const currentStageIndex = useMemo(() => {
    if (!order || order.status === 'cancelled') return -1;
    return ACTIVE_ORDER_STAGES.indexOf(order.status);
  }, [order]);

  const cancelledLog = useMemo(
    () => statusLogs.find((log) => log.status === 'cancelled') ?? null,
    [statusLogs],
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50">
      {/* Main Interactive Order Detail View (hidden when printing the Claim Stub modal) */}
      <div className={claimStubOpen ? 'print:hidden' : ''}>
        <Navbar />

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {/* Back Navigation Link */}
          <div className="print:hidden">
            <Link
              to={backRoute}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 transition hover:text-sky-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {backLabel}
            </Link>
          </div>

          {loading ? (
            <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 shadow-xs">
              <Loader2 className="h-8 w-8 animate-spin text-sky-600" />
              <p className="mt-3 text-sm font-medium text-slate-600">
                Loading live order tracking details...
              </p>
            </div>
          ) : notFound ? (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h1 className="mt-4 text-lg font-bold text-slate-900">
                Order Not Found
              </h1>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                We couldn&apos;t find this laundry order, or you don&apos;t have
                permission to view it.
              </p>
              <Link
                to={backRoute}
                className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-sky-700"
              >
                <ArrowLeft className="h-4 w-4" />
                {backLabel}
              </Link>
            </div>
          ) : !order ? (
            <div
              role="alert"
              className="mt-6 flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-800"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error ?? 'Something went wrong loading this order.'}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadOrderDetails(false)}
                className="shrink-0 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-rose-700 shadow-2xs transition hover:bg-rose-100"
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {/* Non-fatal warning banner (e.g. logs query failed while order succeeded) */}
              {error && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{error}</span>
                </div>
              )}

              {/* Order Header Bar */}
              <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-block rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-white sm:text-sm">
                      {order.tracking_code}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${ORDER_STATUS_META[order.status].badgeClass}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${ORDER_STATUS_META[order.status].dotClass}`}
                      />
                      {ORDER_STATUS_META[order.status].label}
                    </span>
                  </div>

                  <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    Live Order Tracker
                  </h1>
                  <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                    Placed on {formatDateTime(order.created_at)}
                    {customer?.full_name ? (
                      <>
                        {' '}
                        &middot; Customer:{' '}
                        <span className="font-semibold text-slate-700">
                          {customer.full_name}
                        </span>
                      </>
                    ) : null}
                  </p>
                </div>

                {/* Refresh & Print Claim Stub Actions */}
                <div className="flex flex-wrap items-center gap-2.5 print:hidden">
                  <button
                    type="button"
                    onClick={() => void loadOrderDetails(true)}
                    disabled={refreshing}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {refreshing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    Refresh
                  </button>

                  <button
                    type="button"
                    onClick={() => setClaimStubOpen(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-sky-700"
                  >
                    <Printer className="h-4 w-4" />
                    View / Print Claim Stub
                  </button>
                </div>
              </div>

              {/* ================================================================
                  SECTION 1: Shopee-Style Visual Progress Stepper
              ================================================================ */}
              <section
                aria-label="Order Progress Tracker"
                className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
              >
                {order.status === 'cancelled' ? (
                  <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                        <XCircle className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-base font-bold text-rose-900">
                          This Laundry Order Was Cancelled
                        </h2>
                        <p className="mt-0.5 text-xs leading-relaxed text-rose-700 sm:text-sm">
                          {cancelledLog?.notes ||
                            'This laundry order has been cancelled and is no longer queued for processing.'}
                        </p>
                      </div>
                    </div>
                    {cancelledLog?.changed_at && (
                      <span className="shrink-0 self-start rounded-full bg-white px-3 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 sm:self-center">
                        {formatDateTime(cancelledLog.changed_at)}
                      </span>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">
                          Garment &amp; Delivery Progress
                        </h2>
                        <p className="text-xs text-slate-500">
                          Stage {currentStageIndex + 1} of{' '}
                          {ACTIVE_ORDER_STAGES.length} &middot;{' '}
                          <span className="font-semibold text-sky-700">
                            {
                              getStageDisplay(
                                order.status as ActiveStage,
                                order.service_mode,
                              ).label
                            }
                          </span>
                        </p>
                      </div>

                      {order.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-600/20">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Order Completed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700 ring-1 ring-sky-600/20">
                          <span className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-sky-600" />
                          </span>
                          Live Tracking Active
                        </span>
                      )}
                    </div>

                    {/* Desktop Horizontal Stepper (md+) */}
                    <div className="mt-6 hidden md:block">
                      <ol className="relative grid grid-cols-7 gap-2">
                        {ACTIVE_ORDER_STAGES.map((stage, idx) => {
                          const stageInfo = getStageDisplay(
                            stage,
                            order.service_mode,
                          );
                          const StageIcon = stageInfo.icon;
                          const isCompleted =
                            order.status === 'completed'
                              ? true
                              : idx < currentStageIndex;
                          const isCurrent =
                            order.status !== 'completed' &&
                            idx === currentStageIndex;
                          const loggedAt = stageTimestampMap.get(stage);

                          return (
                            <li
                              key={stage}
                              className="relative flex flex-col items-center text-center"
                            >
                              {/* Connector line to the right */}
                              {idx < ACTIVE_ORDER_STAGES.length - 1 && (
                                <div
                                  aria-hidden="true"
                                  className={`absolute top-5 left-1/2 h-1 w-full -translate-y-1/2 ${
                                    idx < currentStageIndex
                                      ? 'bg-emerald-500'
                                      : 'bg-slate-200'
                                  }`}
                                />
                              )}

                              {/* Stage Node */}
                              <div className="relative z-10 flex h-10 w-10 items-center justify-center">
                                {isCurrent && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute inline-flex h-10 w-10 animate-ping rounded-full bg-sky-400/35"
                                  />
                                )}
                                <div
                                  className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition ${
                                    isCompleted
                                      ? 'border-emerald-500 bg-emerald-500 text-white shadow-xs'
                                      : isCurrent
                                        ? 'border-sky-600 bg-sky-600 text-white shadow-md ring-4 ring-sky-100'
                                        : 'border-slate-200 bg-white text-slate-400'
                                  }`}
                                >
                                  {isCompleted ? (
                                    <Check className="h-5 w-5" />
                                  ) : (
                                    <StageIcon className="h-4 w-4" />
                                  )}
                                </div>
                              </div>

                              {/* Label & Status Pill */}
                              <span
                                className={`mt-2.5 text-xs font-bold leading-tight ${
                                  isCurrent
                                    ? 'text-sky-700'
                                    : isCompleted
                                      ? 'text-slate-900'
                                      : 'text-slate-400'
                                }`}
                              >
                                {stageInfo.label}
                              </span>

                              {isCurrent && (
                                <span className="mt-1 inline-flex rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-700">
                                  Current
                                </span>
                              )}

                              {loggedAt && (
                                <span className="mt-1 text-[10px] leading-tight text-slate-500">
                                  {formatDateTime(loggedAt)}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    </div>

                    {/* Mobile Vertical Stepper (< md, zero overflow on 375px) */}
                    <ol className="mt-5 space-y-0 md:hidden">
                      {ACTIVE_ORDER_STAGES.map((stage, idx) => {
                        const stageInfo = getStageDisplay(
                          stage,
                          order.service_mode,
                        );
                        const StageIcon = stageInfo.icon;
                        const isCompleted =
                          order.status === 'completed'
                            ? true
                            : idx < currentStageIndex;
                        const isCurrent =
                          order.status !== 'completed' &&
                          idx === currentStageIndex;
                        const loggedAt = stageTimestampMap.get(stage);
                        const isLast = idx === ACTIVE_ORDER_STAGES.length - 1;

                        return (
                          <li key={stage} className="relative flex gap-3 pb-4 last:pb-0">
                            {!isLast && (
                              <span
                                aria-hidden="true"
                                className={`absolute top-8 bottom-0 left-4 w-0.5 -translate-x-1/2 ${
                                  idx < currentStageIndex
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-200'
                                }`}
                              />
                            )}

                            <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center">
                              {isCurrent && (
                                <span
                                  aria-hidden="true"
                                  className="absolute inline-flex h-8 w-8 animate-ping rounded-full bg-sky-400/35"
                                />
                              )}
                              <div
                                className={`relative flex h-8 w-8 items-center justify-center rounded-full border-2 ${
                                  isCompleted
                                    ? 'border-emerald-500 bg-emerald-500 text-white'
                                    : isCurrent
                                      ? 'border-sky-600 bg-sky-600 text-white ring-4 ring-sky-100'
                                      : 'border-slate-200 bg-white text-slate-400'
                                }`}
                              >
                                {isCompleted ? (
                                  <Check className="h-4 w-4" />
                                ) : (
                                  <StageIcon className="h-3.5 w-3.5" />
                                )}
                              </div>
                            </div>

                            <div className="min-w-0 flex-1 pt-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`text-sm font-bold ${
                                    isCurrent
                                      ? 'text-sky-700'
                                      : isCompleted
                                        ? 'text-slate-900'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {stageInfo.label}
                                </span>
                                {isCurrent && (
                                  <span className="inline-flex rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sky-700">
                                    Current Stage
                                  </span>
                                )}
                              </div>
                              {loggedAt && (
                                <p className="mt-0.5 text-[11px] text-slate-500">
                                  {formatDateTime(loggedAt)}
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </>
                )}
              </section>

              {/* ================================================================
                  SECTION 1.5: Order Review Card (Completed Orders / Submitted Reviews)
              ================================================================ */}
              <OrderReviewCard
                order={order}
                review={review}
                currentUserId={user?.id ?? profile?.id ?? null}
                isAdmin={isAdmin}
                customerName={customer?.full_name ?? null}
                onReviewSubmitted={(createdReview) => setReview(createdReview)}
              />

              {/* ================================================================
                  SECTION 2: Live ETA / Fulfillment & Payment Banner
              ================================================================ */}
              <section
                aria-label="Fulfillment and Delivery Information"
                className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
              >
                {/* Fulfillment Type & Address */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {order.service_mode === 'pickup_delivery' ? (
                      <Truck className="h-4 w-4 text-sky-600" />
                    ) : (
                      <Store className="h-4 w-4 text-indigo-600" />
                    )}
                    Fulfillment
                  </div>
                  <p className="mt-2 text-sm font-bold text-slate-900">
                    {SERVICE_MODE_LABELS[order.service_mode]}
                  </p>
                  <div className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-600">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="break-words">
                      {order.service_mode === 'pickup_delivery'
                        ? order.pickup_address || 'Address not provided'
                        : 'FreshPress Laundry Shop Front Desk'}
                    </span>
                  </div>
                </div>

                {/* Preferred Schedule & Live ETA */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <Calendar className="h-4 w-4 text-sky-600" />
                    Schedule &amp; ETA
                  </div>
                  <p className="mt-2 text-sm font-bold text-slate-900">
                    {formatShortDate(order.pickup_date)}
                    {decodedNotes.preferredTime
                      ? ` · ${formatTime24To12(decodedNotes.preferredTime)}`
                      : ''}
                  </p>
                  <div className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-600">
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>
                      <strong className="font-semibold text-slate-700">
                        {order.service_mode === 'walk_in'
                          ? 'Est. Ready:'
                          : 'Est. Delivery:'}
                      </strong>{' '}
                      {order.estimated_delivery_at
                        ? formatDateTime(order.estimated_delivery_at)
                        : order.status === 'completed'
                          ? 'Completed'
                          : order.status === 'cancelled'
                            ? 'Cancelled'
                            : 'To be confirmed by shop'}
                    </span>
                  </div>
                </div>

                {/* Assigned Rider & Customer Contact */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <UserIcon className="h-4 w-4 text-sky-600" />
                    Assigned Rider
                  </div>
                  <p
                    className={`mt-2 break-words text-sm font-bold ${
                      order.assigned_rider?.trim()
                        ? 'text-slate-900'
                        : 'text-amber-700'
                    }`}
                  >
                    {order.assigned_rider?.trim()
                      ? order.assigned_rider.trim()
                      : 'Pending rider assignment'}
                  </p>
                  {customer?.phone && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">
                        Customer: {customer.phone}
                      </span>
                    </div>
                  )}
                </div>

                {/* Payment Method & Status */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {order.payment_method === 'gcash' ? (
                      <Smartphone className="h-4 w-4 text-sky-600" />
                    ) : (
                      <Banknote className="h-4 w-4 text-sky-600" />
                    )}
                    Payment
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {PAYMENT_METHOD_LABELS[order.payment_method]}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${PAYMENT_STATUS_META[order.payment_status].badgeClass}`}
                    >
                      {PAYMENT_STATUS_META[order.payment_status].label}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-sm font-extrabold text-slate-900">
                    Total: {formatPHP(order.total_amount)}
                  </p>
                </div>
              </section>

              {/* ================================================================
                  SECTION 3: Itemized Breakdown (Left) + Status Audit Timeline (Right)
              ================================================================ */}
              <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                {/* LEFT COLUMN: Itemized Order Breakdown & Special Care Notes */}
                <div className="min-w-0 space-y-6 lg:col-span-7">
                  <section
                    aria-label="Itemized Order Breakdown"
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                          <ShoppingBag className="h-4 w-4" />
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-slate-900">
                            Itemized Order Breakdown
                          </h2>
                          <p className="text-xs text-slate-500">
                            {items.length}{' '}
                            {items.length === 1 ? 'service item' : 'service items'}{' '}
                            with locked unit price snapshots
                          </p>
                        </div>
                      </div>
                    </div>

                    {items.length === 0 ? (
                      <p className="py-8 text-center text-sm text-slate-500">
                        No service line items recorded for this order.
                      </p>
                    ) : (
                      <>
                        {/* Desktop & Tablet Table (sm+) */}
                        <div className="mt-4 hidden overflow-hidden rounded-xl border border-slate-200 sm:block">
                          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                              <tr>
                                <th scope="col" className="px-4 py-3">
                                  Service
                                </th>
                                <th scope="col" className="px-4 py-3 text-right">
                                  Quantity &amp; Unit
                                </th>
                                <th scope="col" className="px-4 py-3 text-right">
                                  Unit Price
                                </th>
                                <th scope="col" className="px-4 py-3 text-right">
                                  Subtotal
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                              {items.map((item) => {
                                const unitShort = item.unitType
                                  ? UNIT_TYPE_LABELS[item.unitType].short
                                  : 'unit';
                                const perUnit = item.unitType
                                  ? UNIT_TYPE_LABELS[item.unitType].perUnit
                                  : 'per unit';
                                return (
                                  <tr key={item.id}>
                                    <td className="px-4 py-3.5 font-semibold text-slate-900">
                                      {item.serviceName}
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-mono text-slate-700">
                                      {item.quantity} {unitShort}
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-mono text-slate-600">
                                      {formatPHP(item.unit_price)}{' '}
                                      <span className="font-sans text-xs text-slate-400">
                                        {perUnit}
                                      </span>
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-slate-900">
                                      {formatPHP(item.subtotal)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                            <tfoot className="bg-slate-50/90">
                              <tr>
                                <td
                                  colSpan={3}
                                  className="px-4 py-3.5 text-right text-xs font-bold uppercase tracking-wider text-slate-600"
                                >
                                  Grand Total
                                </td>
                                <td className="px-4 py-3.5 text-right font-mono text-base font-extrabold text-slate-900">
                                  {formatPHP(order.total_amount)}
                                </td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>

                        {/* Mobile Breakdown Cards (< sm, 375px zero overflow) */}
                        <div className="mt-4 space-y-2.5 sm:hidden">
                          {items.map((item) => {
                            const unitShort = item.unitType
                              ? UNIT_TYPE_LABELS[item.unitType].short
                              : 'unit';
                            return (
                              <div
                                key={item.id}
                                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="min-w-0 break-words text-sm font-semibold text-slate-900">
                                    {item.serviceName}
                                  </span>
                                  <span className="shrink-0 font-mono text-sm font-bold text-slate-900">
                                    {formatPHP(item.subtotal)}
                                  </span>
                                </div>
                                <p className="mt-1 font-mono text-xs text-slate-500">
                                  {item.quantity} {unitShort} &times;{' '}
                                  {formatPHP(item.unit_price)}
                                </p>
                              </div>
                            );
                          })}

                          <div className="flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                              Grand Total
                            </span>
                            <span className="font-mono text-base font-extrabold">
                              {formatPHP(order.total_amount)}
                            </span>
                          </div>
                        </div>
                      </>
                    )}
                  </section>

                  {/* Special Garment Care Notes Card */}
                  <section
                    aria-label="Special Garment Care Notes"
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
                  >
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <FileText className="h-4 w-4 text-sky-600" />
                      Special Garment Care Notes
                    </div>
                    <p className="mt-2.5 break-words text-sm leading-relaxed text-slate-600">
                      {decodedNotes.careNotes ||
                        'No special garment care instructions were added for this order.'}
                    </p>
                  </section>
                </div>

                {/* RIGHT COLUMN: Timestamped Status Audit Timeline (public.order_status_logs) */}
                <section
                  aria-label="Status Audit Timeline"
                  className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-5"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                        <History className="h-4 w-4" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-slate-900">
                          Status Audit Timeline
                        </h2>
                        <p className="text-xs text-slate-500">
                          Live chronological updates from{' '}
                          <code className="font-mono">order_status_logs</code>
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {statusLogs.length}{' '}
                      {statusLogs.length === 1 ? 'log' : 'logs'}
                    </span>
                  </div>

                  {statusLogs.length === 0 ? (
                    <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
                      <p className="text-sm font-medium text-slate-700">
                        No status updates logged yet.
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Updates will appear automatically whenever this order
                        changes stage.
                      </p>
                    </div>
                  ) : (
                    <ol className="mt-5 space-y-0">
                      {statusLogs.map((log, index) => {
                        const isLatest = index === 0;
                        const isLast = index === statusLogs.length - 1;
                        const logStatusMeta = ORDER_STATUS_META[log.status];

                        return (
                          <li
                            key={log.id}
                            className="relative flex gap-3.5 pb-6 last:pb-0"
                          >
                            {/* Vertical Rail */}
                            {!isLast && (
                              <span
                                aria-hidden="true"
                                className="absolute top-6 bottom-0 left-2.5 w-0.5 -translate-x-1/2 bg-slate-200"
                              />
                            )}

                            {/* Timeline Dot */}
                            <div className="relative z-10 mt-1 flex h-5 w-5 shrink-0 items-center justify-center">
                              {isLatest && log.status !== 'cancelled' && (
                                <span
                                  aria-hidden="true"
                                  className="absolute inline-flex h-5 w-5 animate-ping rounded-full bg-sky-400/40"
                                />
                              )}
                              <span
                                className={`relative inline-flex h-3 w-3 rounded-full ring-4 ring-white ${
                                  isLatest
                                    ? log.status === 'cancelled'
                                      ? 'bg-rose-500'
                                      : log.status === 'completed'
                                        ? 'bg-emerald-500'
                                        : 'bg-sky-600'
                                    : 'bg-slate-300'
                                }`}
                              />
                            </div>

                            {/* Log Content */}
                            <div
                              className={`min-w-0 flex-1 rounded-xl border p-3.5 ${
                                isLatest
                                  ? 'border-sky-200 bg-sky-50/40'
                                  : 'border-slate-100 bg-slate-50/60'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${logStatusMeta.badgeClass}`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${logStatusMeta.dotClass}`}
                                  />
                                  {logStatusMeta.label}
                                </span>
                                <time
                                  dateTime={log.changed_at}
                                  className="text-[11px] font-medium text-slate-500"
                                >
                                  {formatDateTime(log.changed_at)}
                                </time>
                              </div>

                              <p className="mt-2 break-words text-xs font-bold text-slate-900">
                                {log.location_note}
                              </p>

                              {log.notes && (
                                <p className="mt-1 break-words text-xs leading-relaxed text-slate-600">
                                  {log.notes}
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </section>
              </div>
            </>
          )}
        </main>
      </div>

      {/* Printable Digital Claim Stub Modal */}
      {order && (
        <ClaimStubModal
          open={claimStubOpen}
          order={order}
          customer={customer}
          items={items}
          onClose={() => setClaimStubOpen(false)}
        />
      )}
    </div>
  );
}
