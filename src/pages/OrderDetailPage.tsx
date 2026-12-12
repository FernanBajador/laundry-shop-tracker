import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Droplets,
  Eye,
  FileText,
  History,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  Printer,
  Receipt,
  RefreshCw,
  Scale,
  ShoppingBag,
  Smartphone,
  Store,
  Truck,
  UploadCloud,
  User as UserIcon,
  Wind,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import GuestBanner from '../components/GuestBanner';
import GuestPromptModal from '../components/GuestPromptModal';
import WeighVerifyModal, {
  type WeighVerifySubmitPayload,
} from '../components/admin/WeighVerifyModal';
import ClaimStubModal, {
  type ClaimStubCustomer,
  type ClaimStubLineItem,
} from '../components/orders/ClaimStubModal';
import DeliveryConfirmationCard from '../components/orders/DeliveryConfirmationCard';
import OrderLocationMap from '../components/maps/OrderLocationMap';
import { isValidCoordinatePair } from '../components/maps/leafletConfig';
import OrderPaymentsSection from '../components/orders/OrderPaymentsSection';
import OrderReviewCard from '../components/orders/OrderReviewCard';
import PageTransition from '../components/ui/PageTransition';
import ReceiptViewerModal from '../components/ui/ReceiptViewerModal';
import { Skeleton, TableRowSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/ToastProvider';
import { useAuth } from '../context/AuthContext';
import { getGuestDemoOrderDetail } from '../data/guestDemoData';
import { supabase } from '../lib/supabase';
import type {
  Order,
  OrderPayment,
  OrderReview,
  OrderStatus,
  OrderStatusLog,
  ServiceMode,
  UnitType,
} from '../types/database';
import {
  APPLE_EASE,
  FADE_UP_ITEM,
  STAGGER_CONTAINER,
} from '../utils/motion';
import {
  ACTIVE_ORDER_STAGES,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  SERVICE_MODE_LABELS,
  decodeSpecialInstructions,
  formatDateTime,
  formatKg,
  formatPHP,
  formatShortDate,
  formatTime24To12,
  getOrderBalanceSummary,
  getPaymentDisplayMeta,
  normalizePaymentStatus,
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
        label:
          serviceMode === 'walk_in' ? 'Ready for Pickup' : 'Out for Delivery',
        icon: serviceMode === 'walk_in' ? Store : Navigation,
      };
    case 'completed':
      return { label: 'Completed', icon: CheckCircle2 };
  }
}

function OrderDetailSkeleton() {
  return (
    <div aria-label="Loading order details" className="space-y-6">
      {/* Header Card Skeleton */}
      <div className="glass-panel rounded-3xl p-6 lg:p-8">
        <Skeleton className="h-4 w-32 rounded-md" />
        <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Skeleton className="h-8 w-40 rounded-xl" />
              <Skeleton className="h-7 w-28 rounded-full" />
            </div>
            <Skeleton className="h-8 w-56 rounded-lg" />
            <Skeleton className="h-4 w-72 max-w-full rounded-md" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Skeleton className="h-14 w-36 rounded-2xl" />
            <Skeleton className="h-11 w-28 rounded-xl" />
            <Skeleton className="h-11 w-44 rounded-xl" />
          </div>
        </div>
      </div>

      {/* Stepper Card Skeleton */}
      <div className="glass-panel rounded-3xl p-6 lg:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
          <div className="space-y-2">
            <Skeleton className="h-5 w-48 rounded-md" />
            <Skeleton className="h-3.5 w-36 rounded-md" />
          </div>
          <Skeleton className="h-7 w-36 rounded-full" />
        </div>
        <div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-4 md:grid-cols-7">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div key={idx} className="flex flex-col items-center gap-2.5">
              <Skeleton className="h-10 w-10 rounded-full" />
              <Skeleton className="h-3 w-16 rounded-md" />
            </div>
          ))}
        </div>
      </div>

      {/* Two-Column Detail Grid Skeleton */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 xl:gap-8">
        <div className="space-y-6 lg:col-span-7 xl:col-span-8">
          <div className="glass-panel rounded-3xl p-6">
            <Skeleton className="h-5 w-44 rounded-md" />
            <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200/70 bg-white/60">
              <TableRowSkeleton columns={4} />
              <TableRowSkeleton columns={4} />
              <TableRowSkeleton columns={4} />
            </div>
          </div>
          <div className="glass-panel rounded-3xl p-6">
            <Skeleton className="h-5 w-52 rounded-md" />
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Skeleton className="h-28 rounded-2xl" />
              <Skeleton className="h-28 rounded-2xl" />
              <Skeleton className="h-28 rounded-2xl" />
              <Skeleton className="h-28 rounded-2xl" />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 xl:col-span-4">
          <div className="glass-panel rounded-3xl p-6">
            <Skeleton className="h-5 w-40 rounded-md" />
            <div className="mt-5 space-y-4">
              <Skeleton className="h-24 rounded-2xl" />
              <Skeleton className="h-24 rounded-2xl" />
              <Skeleton className="h-24 rounded-2xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, profile, isGuest } = useAuth();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [guestActionLabel, setGuestActionLabel] = useState<string | undefined>(
    undefined,
  );

  const openGuestModal = useCallback((actionLabel?: string) => {
    setGuestActionLabel(actionLabel);
    setGuestModalOpen(true);
  }, []);

  const [order, setOrder] = useState<Order | null>(null);
  const [customer, setCustomer] = useState<ClaimStubCustomer | null>(null);
  const [items, setItems] = useState<ClaimStubLineItem[]>([]);
  const [payments, setPayments] = useState<OrderPayment[]>([]);
  const [statusLogs, setStatusLogs] = useState<OrderStatusLog[]>([]);
  const [review, setReview] = useState<OrderReview | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [claimStubOpen, setClaimStubOpen] = useState(false);
  const [weighModalOpen, setWeighModalOpen] = useState(false);
  const [savingWeighIn, setSavingWeighIn] = useState(false);
  const [weighError, setWeighError] = useState<string | null>(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [activeReceiptPayment, setActiveReceiptPayment] =
    useState<OrderPayment | null>(null);
  const [approvingPayment, setApprovingPayment] = useState(false);
  const [rejectingPayment, setRejectingPayment] = useState(false);

  const isAdmin = profile?.role === 'admin';
  const backRoute = isAdmin ? '/admin/orders' : '/customer';
  const backLabel = isAdmin ? 'Back to Order Queue' : 'Back to My Orders';

  const loadOrderDetails = useCallback(
    async (isBackgroundRefresh = false) => {
      if (isGuest) {
        const demo = getGuestDemoOrderDetail(id);
        if (!demo) {
          setOrder(null);
          setCustomer(null);
          setItems([]);
          setPayments([]);
          setStatusLogs([]);
          setReview(null);
          setError(null);
          setNotFound(true);
          setLoading(false);
          setRefreshing(false);
          return;
        }

        setOrder(demo.order);
        setCustomer(demo.customer);
        setItems(demo.items);
        setPayments(demo.payments);
        setStatusLogs(demo.statusLogs);
        setReview(demo.review);
        setError(null);
        setNotFound(false);
        setLoading(false);
        setRefreshing(false);
        return;
      }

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

      const [orderRes, logsRes, reviewRes, paymentsRes] = await Promise.all([
        supabase
          .from('orders')
          .select(
            `
            id,
            tracking_code,
            customer_id,
            service_mode,
            pickup_address,
            pickup_lat,
            pickup_lng,
            pickup_date,
            status,
            payment_method,
            payment_status,
            payment_receipt_url,
            payment_reference,
            weight_verified,
            weight_verified_at,
            weight_adjustment_note,
            amount_paid,
            total_amount,
            estimated_delivery_at,
            assigned_rider,
            special_instructions,
            delivery_confirmed_by_customer,
            delivery_confirmed_at,
            delivery_disputed,
            delivery_dispute_note,
            delivery_disputed_at,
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
          .select(
            'id, order_id, status, updated_by, location_note, notes, changed_at',
          )
          .eq('order_id', id)
          .order('changed_at', { ascending: false }),
        supabase
          .from('order_reviews')
          .select('id, order_id, customer_id, rating, comment, created_at')
          .eq('order_id', id)
          .maybeSingle(),
        supabase
          .from('order_payments')
          .select(
            'id, order_id, submitted_by, payment_method, payment_type, amount, reference_number, receipt_url, status, verified_by, verified_at, notes, created_at',
          )
          .eq('order_id', id)
          .order('created_at', { ascending: true }),
      ]);

      if (orderRes.error) {
        setError(`Unable to load order details: ${orderRes.error.message}`);
        if (isBackgroundRefresh) {
          toast.error('Refresh Failed', orderRes.error.message);
        }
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
        setError(
          `Loaded order, but failed to load status timeline: ${logsRes.error.message}`,
        );
      } else if (reviewRes.error) {
        setError(
          `Loaded order, but failed to load order review: ${reviewRes.error.message}`,
        );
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
        pickup_lat: row.pickup_lat != null ? Number(row.pickup_lat) : null,
        pickup_lng: row.pickup_lng != null ? Number(row.pickup_lng) : null,
        pickup_date: row.pickup_date,
        status: row.status,
        payment_method: row.payment_method,
        payment_status: normalizePaymentStatus(row.payment_status),
        payment_receipt_url: row.payment_receipt_url ?? null,
        payment_reference: row.payment_reference ?? null,
        weight_verified: Boolean(row.weight_verified),
        weight_verified_at: row.weight_verified_at ?? null,
        weight_adjustment_note: row.weight_adjustment_note ?? null,
        amount_paid: Number(row.amount_paid ?? 0),
        total_amount: Number(row.total_amount),
        estimated_delivery_at: row.estimated_delivery_at,
        assigned_rider: row.assigned_rider,
        special_instructions: row.special_instructions,
        delivery_confirmed_by_customer: Boolean(
          row.delivery_confirmed_by_customer,
        ),
        delivery_confirmed_at: row.delivery_confirmed_at ?? null,
        delivery_disputed: Boolean(row.delivery_disputed),
        delivery_dispute_note: row.delivery_dispute_note ?? null,
        delivery_disputed_at: row.delivery_disputed_at ?? null,
        created_at: row.created_at,
      });

      setCustomer(
        profileObj
          ? { full_name: profileObj.full_name, phone: profileObj.phone }
          : null,
      );
      setItems(mappedItems);
      setPayments(
        (paymentsRes.data ?? []).map((p) => ({
          ...p,
          amount: Number(p.amount),
        })),
      );
      setStatusLogs(logsRes.data ?? []);
      setReview(reviewRes.data ?? null);
      setLoading(false);
      setRefreshing(false);
    },
    [id, isGuest, toast],
  );

  useEffect(() => {
    void loadOrderDetails(false);
  }, [loadOrderDetails]);

  // Map most recent logged timestamp per stage for stepper subtitles
  const stageTimestampMap = useMemo(() => {
    const map = new Map<OrderStatus, string>();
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

  const horizontalProgressRatio = useMemo(() => {
    if (!order || order.status === 'cancelled' || currentStageIndex < 0) {
      return 0;
    }
    if (order.status === 'completed') return 1;
    return currentStageIndex / (ACTIVE_ORDER_STAGES.length - 1);
  }, [order, currentStageIndex]);

  const cancelledLog = useMemo(
    () => statusLogs.find((log) => log.status === 'cancelled') ?? null,
    [statusLogs],
  );

  const paymentDisplayMeta = useMemo(
    () => (order ? getPaymentDisplayMeta(order, payments) : null),
    [order, payments],
  );

  const balanceSummary = useMemo(
    () => (order ? getOrderBalanceSummary(order) : null),
    [order],
  );

  const totalOrderWeightKg = useMemo(
    () => items.reduce((acc, item) => acc + Number(item.quantity || 0), 0),
    [items],
  );

  const openOrderReceiptModal = (payment: OrderPayment | null = null) => {
    if (isGuest) {
      openGuestModal('View Payment Receipt');
      return;
    }
    setActiveReceiptPayment(payment);
    setReceiptModalOpen(true);
  };

  const handleApproveGcashPayment = async () => {
    if (!order || !isAdmin || !user) return;
    setApprovingPayment(true);

    let errMsg: string | null = null;
    if (activeReceiptPayment) {
      const { error: payErr } = await supabase
        .from('order_payments')
        .update({
          status: 'Approved',
          verified_by: user.id,
          verified_at: new Date().toISOString(),
        })
        .eq('id', activeReceiptPayment.id);
      if (payErr) errMsg = payErr.message;
    } else {
      const pendingInitial = payments.find(
        (p) => p.status === 'Pending' && p.receipt_url === order.payment_receipt_url,
      );
      if (pendingInitial) {
        const { error: payErr } = await supabase
          .from('order_payments')
          .update({
            status: 'Approved',
            verified_by: user.id,
            verified_at: new Date().toISOString(),
          })
          .eq('id', pendingInitial.id);
        if (payErr) errMsg = payErr.message;
      } else if (order.total_amount > 0) {
        const { error: insErr } = await supabase.from('order_payments').insert({
          order_id: order.id,
          submitted_by: order.customer_id,
          payment_method: 'GCash',
          payment_type: 'Initial',
          amount: order.total_amount,
          reference_number: order.payment_reference ?? null,
          receipt_url: order.payment_receipt_url ?? null,
          status: 'Approved',
          verified_by: user.id,
          verified_at: new Date().toISOString(),
          notes: 'Approved via receipt viewer.',
        });
        if (insErr) errMsg = insErr.message;
      }
    }

    setApprovingPayment(false);

    if (errMsg) {
      toast.error('Payment Approval Failed', errMsg);
      return;
    }

    setReceiptModalOpen(false);
    setActiveReceiptPayment(null);
    toast.success(
      'Payment Approved',
      'GCash payment approved and order balance reconciled.',
    );
    await loadOrderDetails(true);
  };

  const handleRejectGcashPayment = async () => {
    if (!order || !isAdmin || !user || !activeReceiptPayment) return;
    setRejectingPayment(true);

    const { error: rejErr } = await supabase
      .from('order_payments')
      .update({
        status: 'Rejected',
        verified_by: user.id,
        verified_at: new Date().toISOString(),
      })
      .eq('id', activeReceiptPayment.id);

    setRejectingPayment(false);

    if (rejErr) {
      toast.error('Rejection Failed', rejErr.message);
      return;
    }

    setReceiptModalOpen(false);
    setActiveReceiptPayment(null);
    toast.info(
      'Receipt Rejected',
      'Payment receipt marked as Rejected. Customer can submit a new receipt.',
    );
    await loadOrderDetails(true);
  };

  const handleSaveWeighVerification = async (
    payload: WeighVerifySubmitPayload,
  ) => {
    if (!order || !user || !isAdmin) return;
    setSavingWeighIn(true);
    setWeighError(null);

    const changedItems = payload.updatedItems.filter((item) => item.changed);
    if (changedItems.length > 0) {
      const results = await Promise.all(
        changedItems.map((item) =>
          supabase
            .from('order_items')
            .update({ quantity: item.quantity })
            .eq('id', item.id),
        ),
      );
      const failed = results.find((res) => res.error);
      if (failed?.error) {
        setSavingWeighIn(false);
        setWeighError(`Failed to update weighed items: ${failed.error.message}`);
        toast.error('Weigh-In Failed', failed.error.message);
        return;
      }
    }

    const { error: orderErr } = await supabase
      .from('orders')
      .update({
        total_amount: payload.newTotal,
        weight_verified: true,
        weight_verified_at: new Date().toISOString(),
        weight_adjustment_note: payload.note || null,
      })
      .eq('id', payload.orderId);

    if (orderErr) {
      setSavingWeighIn(false);
      setWeighError(`Failed to save weigh-in verification: ${orderErr.message}`);
      toast.error('Weigh-In Failed', orderErr.message);
      return;
    }

    const summaryParts: string[] = [
      `Shop weigh-in verified: total updated from ${formatPHP(payload.originalTotal)} to ${formatPHP(payload.newTotal)}.`,
    ];
    if (payload.amountPaid > 0 && payload.remainingBalance > 0) {
      summaryParts.push(
        `Remaining balance due: ${formatPHP(payload.remainingBalance)} (Partial).`,
      );
    } else if (payload.refundDue > 0) {
      summaryParts.push(
        `Overpaid by ${formatPHP(payload.refundDue)} (Refund Due).`,
      );
    }
    if (payload.note) {
      summaryParts.push(`Note: ${payload.note}`);
    }

    await supabase.from('order_status_logs').insert({
      order_id: payload.orderId,
      status: order.status,
      updated_by: user.id,
      location_note: 'Shop Weigh-In Scale',
      notes: summaryParts.join(' '),
    });

    setSavingWeighIn(false);
    setWeighModalOpen(false);
    toast.success(
      'Weigh-In Verified',
      payload.amountPaid > 0 && payload.remainingBalance > 0
        ? `New total ${formatPHP(payload.newTotal)} — Balance due ${formatPHP(payload.remainingBalance)}.`
        : payload.refundDue > 0
          ? `New total ${formatPHP(payload.newTotal)} — Refund due ${formatPHP(payload.refundDue)}.`
          : `Final load verified at ${formatPHP(payload.newTotal)}.`,
    );
    await loadOrderDetails(true);
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent pb-16 text-[#1D1D1F] print:min-h-0 print:bg-white print:pb-0 print:text-black">
      {/* Main Interactive Order Detail View (hidden when printing the Claim Stub modal) */}
      <div className={claimStubOpen ? 'print:hidden' : ''}>
        <Navbar />

        <PageTransition>
          <main className="mx-auto w-[calc(100%-32px)] max-w-[1600px] pt-8 sm:pt-10 lg:w-[92%] print:w-full print:max-w-none print:pt-0">
            <GuestBanner />
            {loading ? (
              <OrderDetailSkeleton />
            ) : notFound ? (
              <section
                aria-label="Order Not Found"
                className="glass-panel mx-auto max-w-xl rounded-3xl px-6 py-16 text-center sm:px-10"
              >
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-600 ring-1 ring-amber-500/20">
                  <AlertCircle className="h-7 w-7" />
                </div>
                <h1 className="font-display mt-5 text-2xl font-bold tracking-tight text-[#1D1D1F]">
                  Order Not Found
                </h1>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#3A3A3C]">
                  We couldn&apos;t find this laundry order, or your account
                  doesn&apos;t have permission to view it.
                </p>
                <Link
                  to={backRoute}
                  className="btn-apple-blue mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
                >
                  <ArrowLeft className="h-4 w-4" />
                  {backLabel}
                </Link>
              </section>
            ) : !order ? (
              <section
                role="alert"
                className="glass-panel mx-auto flex max-w-2xl flex-col items-start justify-between gap-4 rounded-3xl border-rose-200/90 p-6 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3 text-sm text-rose-800">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600">
                    <AlertCircle className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-bold text-[#1D1D1F]">
                      Unable to Load Order
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-rose-700 sm:text-sm">
                      {error ?? 'Something went wrong loading this order.'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    to={backRoute}
                    className="glass-pill inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] transition hover:bg-white"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </Link>
                  <button
                    type="button"
                    onClick={() => void loadOrderDetails(false)}
                    className="btn-apple-blue inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </button>
                </div>
              </section>
            ) : (
              <>
                {/* Non-fatal warning banner (e.g. logs query failed while order succeeded) */}
                {error && (
                  <div
                    role="alert"
                    className="glass-panel mb-5 flex items-start gap-2.5 rounded-2xl border-amber-200/90 px-4 py-3.5 text-sm text-amber-800 print:hidden"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{error}</span>
                  </div>
                )}

                {/* ==============================================================
                    TOP NAVIGATION & HEADER CARD
                ============================================================== */}
                <section
                  aria-label="Order Overview"
                  className="glass-panel rounded-3xl p-6 lg:p-8 print:rounded-none print:border print:border-slate-300 print:p-5"
                >
                  {/* Back Navigation Link */}
                  <div className="print:hidden">
                    <Link
                      to={backRoute}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#007AFF] transition hover:text-[#0066D6] active:scale-[0.97]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      {backLabel}
                    </Link>
                  </div>

                  <div className="mt-4 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                    {/* Left: Order Code, Status Pill, Title & Timestamp */}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center rounded-xl bg-[#1D1D1F] px-3 py-1.5 font-mono text-xs font-bold tracking-wider text-white shadow-2xs sm:text-sm print:border print:border-black print:bg-white print:text-black">
                          {order.tracking_code}
                        </span>
                        {isGuest && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-500/25 dark:text-amber-300 print:hidden">
                            <Eye className="h-3.5 w-3.5" />
                            Sample Order Preview
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold print:border print:border-black print:bg-white print:text-black print:ring-0 ${ORDER_STATUS_META[order.status].badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full print:bg-black ${ORDER_STATUS_META[order.status].dotClass}`}
                          />
                          {ORDER_STATUS_META[order.status].label}
                        </span>
                        {paymentDisplayMeta && (
                          <span
                            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tabular-nums print:border print:border-black print:bg-white print:text-black print:ring-0 ${paymentDisplayMeta.badgeClass}`}
                          >
                            {paymentDisplayMeta.label}
                          </span>
                        )}
                        {order.weight_verified && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 print:border print:border-black print:bg-white print:text-black print:ring-0">
                            <Scale className="h-3.5 w-3.5" />
                            Weight Verified
                          </span>
                        )}
                        {(order.status === 'out_for_delivery' ||
                          order.status === 'completed' ||
                          order.delivery_disputed) && (
                          order.delivery_disputed ? (
                            <span
                              title={order.delivery_dispute_note ?? undefined}
                              className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 ring-1 ring-inset ring-rose-600/25 print:border print:border-black print:bg-white print:text-black print:ring-0"
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Disputed: Not Received
                            </span>
                          ) : order.delivery_confirmed_by_customer ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 print:border print:border-black print:bg-white print:text-black print:ring-0">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {isAdmin
                                ? 'Customer Confirmed'
                                : 'Delivery Confirmed by You'}
                            </span>
                          ) : isAdmin ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/[0.05] px-3 py-1 text-xs font-semibold text-[#6E6E73] ring-1 ring-inset ring-slate-300/60 print:hidden">
                              Awaiting Receipt Confirm
                            </span>
                          ) : null
                        )}
                      </div>

                      <h1 className="font-display mt-3 text-2xl font-extrabold tracking-[-0.03em] text-[#1D1D1F] sm:text-3xl print:text-black">
                        Live Order Tracker
                      </h1>

                      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#3A3A3C] sm:text-sm print:text-black">
                        <span>Placed</span>
                        <time
                          dateTime={order.created_at}
                          className="font-sans text-xs font-medium text-[#1D1D1F] tabular-nums sm:text-[13px] print:text-black"
                        >
                          {formatDateTime(order.created_at)}
                        </time>
                        {customer?.full_name && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              &middot;
                            </span>
                            <span>
                              Customer:{' '}
                              <span className="font-semibold text-[#1D1D1F] print:text-black">
                                {customer.full_name}
                              </span>
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    {/* Right: Grand Total Pill + Contextual Actions */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center lg:justify-end">
                      <div className="flex items-baseline justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/85 px-4 py-2.5 shadow-2xs sm:flex-col sm:items-end sm:gap-0.5 print:border-black print:bg-white">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] print:text-black">
                          Grand Total
                        </span>
                        <span className="font-sans text-xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums sm:text-2xl print:text-black">
                          {formatPHP(order.total_amount)}
                        </span>
                        {balanceSummary &&
                          order.payment_status === 'Partial' &&
                          balanceSummary.remainingBalance > 0 && (
                            <span className="font-sans text-[11px] font-bold text-rose-600 tabular-nums print:text-black">
                              Paid {formatPHP(balanceSummary.amountPaid)} &middot;
                              Bal {formatPHP(balanceSummary.remainingBalance)}
                            </span>
                          )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 print:hidden">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setWeighError(null);
                              setWeighModalOpen(true);
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#007AFF]/25 bg-[#007AFF]/[0.09] px-4 py-2.5 text-sm font-semibold text-[#007AFF] transition-all hover:bg-[#007AFF]/15 active:scale-[0.97] sm:flex-initial"
                          >
                            <Scale className="h-4 w-4" />
                            <span>Weigh &amp; Verify</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void loadOrderDetails(true)}
                          disabled={refreshing}
                          className="glass-pill inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 sm:flex-initial"
                        >
                          {refreshing ? (
                            <Loader2 className="h-4 w-4 animate-spin text-[#007AFF]" />
                          ) : (
                            <RefreshCw className="h-4 w-4 text-[#007AFF]" />
                          )}
                          Refresh
                        </button>

                        <button
                          type="button"
                          onClick={() => setClaimStubOpen(true)}
                          className="btn-apple-blue inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold active:scale-[0.97] sm:flex-initial"
                        >
                          <Printer className="h-4 w-4" />
                          <span>Print Claim Stub</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </section>

                {/* ==============================================================
                    CUSTOMER DELIVERY CONFIRMATION / NON-RECEIPT DISPUTE CARD
                ============================================================== */}
                <DeliveryConfirmationCard
                  order={order}
                  currentUserId={user?.id ?? profile?.id ?? null}
                  isAdmin={isAdmin}
                  isGuest={isGuest}
                  onGuestAction={openGuestModal}
                  onOrderUpdated={() => loadOrderDetails(true)}
                />

                {/* ==============================================================
                    ANIMATED LIVE PROGRESS STEPPER (Shopee-Style Apple Glass)
                ============================================================== */}
                <section
                  aria-label="Order Progress Tracker"
                  className="glass-panel mt-6 rounded-3xl p-5 sm:p-6 lg:p-8 print:rounded-none print:border print:border-slate-300 print:p-5"
                >
                  {order.status === 'cancelled' ? (
                    <div className="flex flex-col gap-4 rounded-2xl border border-rose-200/90 bg-rose-50/75 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 print:border-black print:bg-white">
                      <div className="flex items-start gap-3.5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600 ring-1 ring-rose-500/20 print:border print:border-black print:bg-white print:text-black">
                          <XCircle className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-display text-base font-bold text-[#1D1D1F] print:text-black">
                              Order Cancelled
                            </h2>
                            <span className="inline-flex items-center rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 print:border print:border-black print:bg-white print:text-black">
                              Cancelled
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#3A3A3C] sm:text-sm print:text-black">
                            {cancelledLog?.notes ||
                              'This laundry order has been cancelled and is no longer queued for processing.'}
                          </p>
                        </div>
                      </div>
                      {cancelledLog?.changed_at && (
                        <time
                          dateTime={cancelledLog.changed_at}
                          className="shrink-0 self-start rounded-full border border-rose-200/90 bg-white/90 px-3 py-1.5 font-sans text-xs font-semibold text-rose-700 tabular-nums sm:self-center print:border-black print:text-black"
                        >
                          {formatDateTime(cancelledLog.changed_at)}
                        </time>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4 print:border-slate-300">
                        <div>
                          <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F] sm:text-lg print:text-black">
                            Garment &amp; Delivery Progress
                          </h2>
                          <p className="mt-0.5 text-xs text-[#3A3A3C] print:text-black">
                            Stage{' '}
                            <span className="font-sans font-semibold text-[#1D1D1F] tabular-nums print:text-black">
                              {currentStageIndex + 1}/{ACTIVE_ORDER_STAGES.length}
                            </span>{' '}
                            &middot;{' '}
                            <span className="font-semibold text-[#007AFF] print:text-black">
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
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 print:border print:border-black print:bg-white print:text-black print:ring-0">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Order Completed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2 rounded-full bg-[#007AFF]/10 px-3 py-1 text-xs font-semibold text-[#007AFF] ring-1 ring-inset ring-[#007AFF]/20 print:border print:border-black print:bg-white print:text-black print:ring-0">
                            <span className="relative flex h-2 w-2 print:hidden">
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#007AFF]/60 opacity-75" />
                              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#007AFF]" />
                            </span>
                            Live Tracking Active
                          </span>
                        )}
                      </div>

                      {/* Desktop Horizontal Stepper (md+) */}
                      <div className="relative mt-7 hidden md:block">
                        {/* Continuous Center-to-Center Background & Animated Fill Track */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute top-5 right-[7.142857%] left-[7.142857%] h-1 -translate-y-1/2 overflow-hidden rounded-full bg-slate-200/85 print:bg-slate-300"
                        >
                          <motion.div
                            initial={{
                              scaleX: prefersReducedMotion
                                ? horizontalProgressRatio
                                : 0,
                            }}
                            animate={{ scaleX: horizontalProgressRatio }}
                            transition={{
                              duration: prefersReducedMotion ? 0 : 0.72,
                              ease: APPLE_EASE,
                            }}
                            style={{ transformOrigin: '0% 50%' }}
                            className="h-full w-full rounded-full bg-gradient-to-r from-[#1A8BFF] to-[#007AFF] print:bg-black print:bg-none"
                          />
                        </div>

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
                                {/* Stage Node */}
                                <div className="relative z-10 flex h-10 w-10 items-center justify-center">
                                  {isCurrent && !prefersReducedMotion && (
                                    <motion.span
                                      aria-hidden="true"
                                      initial={{ scale: 1, opacity: 0.45 }}
                                      animate={{
                                        scale: [1, 1.52],
                                        opacity: [0.45, 0],
                                      }}
                                      transition={{
                                        duration: 1.9,
                                        repeat: Infinity,
                                        ease: 'easeOut',
                                      }}
                                      className="pointer-events-none absolute inset-0 rounded-full bg-[#007AFF]/35 print:hidden"
                                    />
                                  )}

                                  <motion.div
                                    initial={
                                      prefersReducedMotion
                                        ? false
                                        : { scale: 0.9, opacity: 0 }
                                    }
                                    animate={{ scale: 1, opacity: 1 }}
                                    transition={{
                                      duration: prefersReducedMotion ? 0 : 0.35,
                                      delay: prefersReducedMotion
                                        ? 0
                                        : idx * 0.045,
                                      ease: APPLE_EASE,
                                    }}
                                    className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors ${
                                      isCompleted
                                        ? 'border-[#007AFF] bg-[#007AFF] text-white shadow-[0_6px_16px_rgba(0,122,255,0.28)] print:border-black print:bg-black print:shadow-none'
                                        : isCurrent
                                          ? 'border-[#007AFF] bg-[#007AFF] text-white shadow-[0_8px_22px_rgba(0,122,255,0.34)] ring-4 ring-[#007AFF]/18 print:border-black print:bg-black print:ring-0 print:shadow-none'
                                          : 'border-slate-200/90 bg-white/95 text-slate-400 print:border-slate-400 print:bg-white print:text-slate-500'
                                    }`}
                                  >
                                    {isCompleted ? (
                                      <Check
                                        className="h-5 w-5"
                                        strokeWidth={2.5}
                                      />
                                    ) : (
                                      <StageIcon className="h-4 w-4" />
                                    )}
                                  </motion.div>
                                </div>

                                {/* Stage Label */}
                                <span
                                  className={`mt-3 text-xs font-bold leading-snug ${
                                    isCurrent
                                      ? 'text-[#007AFF] print:text-black'
                                      : isCompleted
                                        ? 'text-[#1D1D1F] print:text-black'
                                        : 'text-[#6E6E73] print:text-slate-500'
                                  }`}
                                >
                                  {stageInfo.label}
                                </span>

                                {isCurrent && (
                                  <span className="mt-1 inline-flex rounded-full bg-[#007AFF]/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#007AFF] print:border print:border-black print:bg-white print:text-black">
                                    Current
                                  </span>
                                )}

                                {loggedAt && (
                                  <time
                                    dateTime={loggedAt}
                                    className="mt-1 font-sans text-[10px] leading-tight text-[#6E6E73] tabular-nums print:text-black"
                                  >
                                    {formatDateTime(loggedAt)}
                                  </time>
                                )}
                              </li>
                            );
                          })}
                        </ol>
                      </div>

                      {/* Mobile Vertical Stepper (< md, zero overflow at 375px) */}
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
                          const isSegmentFilled =
                            order.status === 'completed' ||
                            idx < currentStageIndex;
                          const loggedAt = stageTimestampMap.get(stage);
                          const isLast = idx === ACTIVE_ORDER_STAGES.length - 1;

                          return (
                            <li
                              key={stage}
                              className="relative flex gap-3.5 pb-5 last:pb-0"
                            >
                              {!isLast && (
                                <span
                                  aria-hidden="true"
                                  className="absolute top-9 bottom-0 left-[18px] w-0.5 -translate-x-1/2 overflow-hidden rounded-full bg-slate-200/90 print:bg-slate-300"
                                >
                                  {isSegmentFilled && (
                                    <motion.span
                                      initial={{
                                        scaleY: prefersReducedMotion ? 1 : 0,
                                      }}
                                      animate={{ scaleY: 1 }}
                                      transition={{
                                        duration: prefersReducedMotion
                                          ? 0
                                          : 0.4,
                                        delay: prefersReducedMotion
                                          ? 0
                                          : idx * 0.06,
                                        ease: APPLE_EASE,
                                      }}
                                      style={{ transformOrigin: '50% 0%' }}
                                      className="block h-full w-full bg-[#007AFF] print:bg-black"
                                    />
                                  )}
                                </span>
                              )}

                              <div className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center">
                                {isCurrent && !prefersReducedMotion && (
                                  <motion.span
                                    aria-hidden="true"
                                    initial={{ scale: 1, opacity: 0.45 }}
                                    animate={{
                                      scale: [1, 1.5],
                                      opacity: [0.45, 0],
                                    }}
                                    transition={{
                                      duration: 1.9,
                                      repeat: Infinity,
                                      ease: 'easeOut',
                                    }}
                                    className="pointer-events-none absolute inset-0 rounded-full bg-[#007AFF]/35 print:hidden"
                                  />
                                )}
                                <div
                                  className={`relative flex h-9 w-9 items-center justify-center rounded-full border-2 ${
                                    isCompleted
                                      ? 'border-[#007AFF] bg-[#007AFF] text-white shadow-[0_4px_12px_rgba(0,122,255,0.25)] print:border-black print:bg-black print:shadow-none'
                                      : isCurrent
                                        ? 'border-[#007AFF] bg-[#007AFF] text-white ring-4 ring-[#007AFF]/18 print:border-black print:bg-black print:ring-0'
                                        : 'border-slate-200/90 bg-white/95 text-slate-400 print:border-slate-400 print:bg-white'
                                  }`}
                                >
                                  {isCompleted ? (
                                    <Check
                                      className="h-4 w-4"
                                      strokeWidth={2.5}
                                    />
                                  ) : (
                                    <StageIcon className="h-4 w-4" />
                                  )}
                                </div>
                              </div>

                              <div className="min-w-0 flex-1 pt-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`text-sm font-bold ${
                                      isCurrent
                                        ? 'text-[#007AFF] print:text-black'
                                        : isCompleted
                                          ? 'text-[#1D1D1F] print:text-black'
                                          : 'text-[#6E6E73] print:text-slate-500'
                                    }`}
                                  >
                                    {stageInfo.label}
                                  </span>
                                  {isCurrent && (
                                    <span className="inline-flex rounded-full bg-[#007AFF]/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#007AFF] print:border print:border-black print:bg-white print:text-black">
                                      Current Stage
                                    </span>
                                  )}
                                </div>
                                {loggedAt && (
                                  <time
                                    dateTime={loggedAt}
                                    className="mt-0.5 block font-sans text-[11px] text-[#6E6E73] tabular-nums print:text-black"
                                  >
                                    {formatDateTime(loggedAt)}
                                  </time>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    </>
                  )}
                </section>

                {/* ==============================================================
                    TWO-COLUMN DETAIL GRID
                ============================================================== */}
                <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-12 xl:gap-8">
                  {/* LEFT COLUMN: Balance Settlement / Ledger, Itemized Services, Fulfillment & Payment, Review Card */}
                  <div className="min-w-0 space-y-6 lg:col-span-7 xl:col-span-8">
                    {/* 0. Weigh-In Balance Settlement, Refund Info & Payment History Ledger */}
                    <OrderPaymentsSection
                      order={order}
                      payments={payments}
                      currentUserId={user?.id ?? profile?.id ?? null}
                      isAdmin={isAdmin}
                      isGuest={isGuest}
                      onGuestAction={openGuestModal}
                      onViewPaymentReceipt={(entry) =>
                        openOrderReceiptModal(entry)
                      }
                      onPaymentsChanged={() => loadOrderDetails(true)}
                    />

                    {/* 1. Itemized Services Card */}
                    <section
                      aria-label="Itemized Services"
                      className="glass-panel rounded-3xl p-5 sm:p-6 lg:p-7 print:rounded-none print:border print:border-slate-300 print:p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4 print:border-slate-300">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF] ring-1 ring-[#007AFF]/15 print:border print:border-black print:bg-white print:text-black print:ring-0">
                            <ShoppingBag className="h-4.5 w-4.5" />
                          </div>
                          <div>
                            <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F] print:text-black">
                              Itemized Services
                            </h2>
                            <p className="text-xs text-[#6E6E73] print:text-black">
                              {items.length}{' '}
                              {items.length === 1
                                ? 'service item'
                                : 'service items'}{' '}
                              with locked unit price snapshots
                            </p>
                          </div>
                        </div>

                        <span className="rounded-full bg-[#007AFF]/10 px-3 py-1 font-sans text-xs font-bold text-[#007AFF] tabular-nums print:border print:border-black print:bg-white print:text-black">
                          {order.weight_verified ? 'Verified' : 'Est.'}{' '}
                          {formatKg(totalOrderWeightKg)}
                        </span>
                      </div>

                      {order.weight_verified && order.weight_adjustment_note?.trim() && (
                        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/75 px-3.5 py-2.5 text-xs text-[#3A3A3C]">
                          <Scale className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <div>
                            <span className="font-bold text-[#1D1D1F]">
                              Shop Scale Verified ({formatKg(totalOrderWeightKg)}):{' '}
                            </span>
                            <span>{order.weight_adjustment_note.trim()}</span>
                          </div>
                        </div>
                      )}

                      {items.length === 0 ? (
                        <p className="py-10 text-center text-sm text-[#6E6E73]">
                          No service line items recorded for this order.
                        </p>
                      ) : (
                        <>
                          {/* Desktop & Tablet Table (sm+) */}
                          <div className="mt-5 hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white/75 sm:block print:rounded-none print:border-black print:bg-white">
                            <table className="min-w-full divide-y divide-slate-200/80 text-left text-sm print:divide-slate-300">
                              <thead className="bg-slate-100/70 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] print:bg-white print:text-black">
                                <tr>
                                  <th scope="col" className="px-4 py-3">
                                    Service
                                  </th>
                                  <th
                                    scope="col"
                                    className="px-4 py-3 text-right"
                                  >
                                    {order.weight_verified
                                      ? 'Verified Weight (kg)'
                                      : 'Est. Weight (kg)'}
                                  </th>
                                  <th
                                    scope="col"
                                    className="px-4 py-3 text-right"
                                  >
                                    Rate (₱ / kg)
                                  </th>
                                  <th
                                    scope="col"
                                    className="px-4 py-3 text-right"
                                  >
                                    Subtotal
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200/60 print:divide-slate-300">
                                {items.map((item) => {
                                  return (
                                    <tr
                                      key={item.id}
                                      className="transition-colors hover:bg-white/80"
                                    >
                                      <td className="px-4 py-3.5 font-semibold text-[#1D1D1F] print:text-black">
                                        {item.serviceName}
                                      </td>
                                      <td className="px-4 py-3.5 text-right font-sans font-semibold text-[#3A3A3C] tabular-nums print:text-black">
                                        {formatKg(item.quantity)}
                                      </td>
                                      <td className="px-4 py-3.5 text-right font-sans text-[#3A3A3C] tabular-nums print:text-black">
                                        {formatPHP(item.unit_price)}{' '}
                                        <span className="font-sans text-xs text-[#6E6E73] print:text-black">
                                          / kg
                                        </span>
                                      </td>
                                      <td className="px-4 py-3.5 text-right font-sans font-semibold tracking-tight text-[#1D1D1F] tabular-nums print:text-black">
                                        {formatPHP(item.subtotal)}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                              <tfoot className="bg-slate-100/80 print:bg-white">
                                <tr>
                                  <td
                                    colSpan={3}
                                    className="px-4 py-3.5 text-right text-xs font-bold uppercase tracking-wider text-[#3A3A3C] print:text-black"
                                  >
                                    Grand Total
                                  </td>
                                  <td className="px-4 py-3.5 text-right font-sans text-base font-extrabold tracking-tight text-[#1D1D1F] tabular-nums print:text-black">
                                    {formatPHP(order.total_amount)}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>

                          {/* Mobile Breakdown List (< sm, zero overflow at 375px) */}
                          <div className="mt-4 space-y-2.5 sm:hidden">
                            {items.map((item) => (
                              <div
                                key={item.id}
                                className="rounded-2xl border border-slate-200/80 bg-white/80 p-3.5 print:rounded-none print:border-black print:bg-white"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="min-w-0 break-words text-sm font-semibold text-[#1D1D1F] print:text-black">
                                    {item.serviceName}
                                  </span>
                                  <span className="shrink-0 font-sans text-sm font-bold tracking-tight text-[#1D1D1F] tabular-nums print:text-black">
                                    {formatPHP(item.subtotal)}
                                  </span>
                                </div>
                                <p className="mt-1 font-sans text-xs text-[#6E6E73] tabular-nums print:text-black">
                                  {formatKg(item.quantity)} &times;{' '}
                                  {formatPHP(item.unit_price)} / kg
                                </p>
                              </div>
                            ))}

                            <div className="flex items-center justify-between rounded-2xl bg-[#1D1D1F] px-4 py-3.5 text-white print:rounded-none print:border print:border-black print:bg-white print:text-black">
                              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 print:text-black">
                                Grand Total
                              </span>
                              <span className="font-sans text-base font-extrabold tracking-tight tabular-nums">
                                {formatPHP(order.total_amount)}
                              </span>
                            </div>
                          </div>
                        </>
                      )}
                    </section>

                    {/* 2. Fulfillment & Payment Details Card */}
                    <section
                      aria-label="Fulfillment and Payment Details"
                      className="glass-panel rounded-3xl p-5 sm:p-6 lg:p-7 print:rounded-none print:border print:border-slate-300 print:p-5"
                    >
                      <div className="flex items-center gap-3 border-b border-slate-200/70 pb-4 print:border-slate-300">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF] ring-1 ring-[#007AFF]/15 print:border print:border-black print:bg-white print:text-black print:ring-0">
                          {order.service_mode === 'pickup_delivery' ? (
                            <Truck className="h-4.5 w-4.5" />
                          ) : (
                            <Store className="h-4.5 w-4.5" />
                          )}
                        </div>
                        <div>
                          <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F] print:text-black">
                            Fulfillment &amp; Payment Details
                          </h2>
                          <p className="text-xs text-[#6E6E73] print:text-black">
                            Schedule, address, assigned rider, and payment
                            summary
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {/* Fulfillment & Address */}
                        <div className="rounded-2xl border border-slate-200/75 bg-white/75 p-4 print:rounded-none print:border-slate-300 print:bg-white">
                          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] print:text-black">
                            {order.service_mode === 'pickup_delivery' ? (
                              <Truck className="h-3.5 w-3.5 text-[#007AFF] print:text-black" />
                            ) : (
                              <Store className="h-3.5 w-3.5 text-[#007AFF] print:text-black" />
                            )}
                            Fulfillment Type
                          </div>
                          <p className="mt-2 text-sm font-bold text-[#1D1D1F] print:text-black">
                            {SERVICE_MODE_LABELS[order.service_mode]}
                          </p>
                          <div className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-[#3A3A3C] print:text-black">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007AFF] print:text-black" />
                            <span className="break-words">
                              {order.service_mode === 'pickup_delivery'
                                ? order.pickup_address || 'Address not provided'
                                : 'FreshPress Laundry Shop Front Desk'}
                            </span>
                          </div>
                        </div>

                        {/* Preferred Schedule & Live ETA */}
                        <div className="rounded-2xl border border-slate-200/75 bg-white/75 p-4 print:rounded-none print:border-slate-300 print:bg-white">
                          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] print:text-black">
                            <Calendar className="h-3.5 w-3.5 text-[#007AFF] print:text-black" />
                            Schedule &amp; ETA
                          </div>
                          <p className="mt-2 font-sans text-sm font-bold text-[#1D1D1F] tabular-nums print:text-black">
                            {formatShortDate(order.pickup_date)}
                            {decodedNotes.preferredTime
                              ? ` · ${formatTime24To12(decodedNotes.preferredTime)}`
                              : ''}
                          </p>
                          <div className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-[#3A3A3C] print:text-black">
                            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6E6E73] print:text-black" />
                            <span>
                              <strong className="font-semibold text-[#1D1D1F] print:text-black">
                                {order.service_mode === 'walk_in'
                                  ? 'Est. Ready:'
                                  : 'Est. Delivery:'}
                              </strong>{' '}
                              <span
                                className={
                                  order.estimated_delivery_at
                                    ? 'font-sans text-[11.5px] tabular-nums'
                                    : ''
                                }
                              >
                                {order.estimated_delivery_at
                                  ? formatDateTime(order.estimated_delivery_at)
                                  : order.status === 'completed'
                                    ? 'Completed'
                                    : order.status === 'cancelled'
                                      ? 'Cancelled'
                                      : 'To be confirmed by shop'}
                              </span>
                            </span>
                          </div>
                        </div>

                        {/* Assigned Rider & Customer Contact */}
                        <div className="rounded-2xl border border-slate-200/75 bg-white/75 p-4 print:rounded-none print:border-slate-300 print:bg-white">
                          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] print:text-black">
                            <UserIcon className="h-3.5 w-3.5 text-[#007AFF] print:text-black" />
                            Assigned Rider
                          </div>
                          <p
                            className={`mt-2 break-words text-sm font-bold ${
                              order.assigned_rider?.trim()
                                ? 'text-[#1D1D1F] print:text-black'
                                : 'text-amber-700 print:text-black'
                            }`}
                          >
                            {order.assigned_rider?.trim()
                              ? order.assigned_rider.trim()
                              : 'Pending rider assignment'}
                          </p>
                          {customer?.phone && (
                            <div className="mt-2 flex items-center gap-1.5 text-xs text-[#3A3A3C] print:text-black">
                              <Phone className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] print:text-black" />
                              <span className="truncate">
                                Customer:{' '}
                                <span className="font-sans font-medium tabular-nums">
                                  {customer.phone}
                                </span>
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Payment Method, Status & GCash Receipt */}
                        <div className="rounded-2xl border border-slate-200/75 bg-white/75 p-4 print:rounded-none print:border-slate-300 print:bg-white">
                          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] print:text-black">
                            {order.payment_method === 'gcash' ? (
                              <Smartphone className="h-3.5 w-3.5 text-[#007AFF] print:text-black" />
                            ) : (
                              <Banknote className="h-3.5 w-3.5 text-[#007AFF] print:text-black" />
                            )}
                            Payment
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#1D1D1F] print:text-black">
                              {PAYMENT_METHOD_LABELS[order.payment_method]}
                            </span>
                            {paymentDisplayMeta && (
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold print:border print:border-black print:bg-white print:text-black print:ring-0 ${paymentDisplayMeta.badgeClass}`}
                              >
                                {paymentDisplayMeta.label}
                              </span>
                            )}
                          </div>
                          <p className="mt-2 font-sans text-sm font-extrabold tracking-tight text-[#1D1D1F] tabular-nums print:text-black">
                            Total: {formatPHP(order.total_amount)}
                          </p>
                          {balanceSummary && balanceSummary.amountPaid > 0 && (
                            <p className="mt-0.5 font-sans text-xs font-semibold text-emerald-700 tabular-nums print:text-black">
                              Paid: {formatPHP(balanceSummary.amountPaid)}
                              {balanceSummary.remainingBalance > 0
                                ? ` · Balance: ${formatPHP(balanceSummary.remainingBalance)}`
                                : balanceSummary.refundDue > 0
                                  ? ` · Refund Due: ${formatPHP(balanceSummary.refundDue)}`
                                  : ''}
                            </p>
                          )}

                          {order.payment_reference?.trim() && (
                            <p className="mt-1.5 break-all text-xs text-[#3A3A3C] tabular-nums print:text-black">
                              <span className="font-semibold text-[#6E6E73] print:text-black">
                                GCash Ref:
                              </span>{' '}
                              {order.payment_reference.trim()}
                            </p>
                          )}

                          {order.payment_receipt_url && (
                            <div className="mt-3 print:hidden">
                              <button
                                type="button"
                                onClick={() => openOrderReceiptModal(null)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#007AFF]/25 bg-[#007AFF]/[0.09] px-3 py-2 text-xs font-semibold text-[#007AFF] transition-all hover:bg-[#007AFF]/15 active:scale-[0.97]"
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                <span>View Payment Receipt</span>
                              </button>
                            </div>
                          )}

                          {isGuest && order.payment_status !== 'Paid' && (
                            <div className="mt-3 print:hidden">
                              <button
                                type="button"
                                onClick={() =>
                                  openGuestModal('Upload GCash Receipt')
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#007AFF]/25 bg-[#007AFF]/[0.09] px-3 py-2 text-xs font-semibold text-[#007AFF] transition-all hover:bg-[#007AFF]/15 active:scale-[0.97]"
                              >
                                <UploadCloud className="h-3.5 w-3.5" />
                                <span>Upload GCash Receipt</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Pinned Pick-Up & Delivery Map Preview */}
                      {order.service_mode === 'pickup_delivery' &&
                        isValidCoordinatePair(
                          order.pickup_lat,
                          order.pickup_lng,
                        ) && (
                          <OrderLocationMap
                            lat={order.pickup_lat}
                            lng={order.pickup_lng}
                            address={order.pickup_address}
                            className="mt-4"
                          />
                        )}

                      {/* Special Garment Care Notes */}
                      <div className="mt-4 rounded-2xl border border-slate-200/75 bg-white/75 p-4 print:rounded-none print:border-slate-300 print:bg-white">
                        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] print:text-black">
                          <FileText className="h-3.5 w-3.5 text-[#007AFF] print:text-black" />
                          Special Garment Care Notes
                        </div>
                        <p className="mt-2 break-words text-sm leading-relaxed text-[#3A3A3C] print:text-black">
                          {decodedNotes.careNotes ||
                            'No special garment care instructions were added for this order.'}
                        </p>
                      </div>
                    </section>

                    {/* 3. Customer Rating / Review Card */}
                    <OrderReviewCard
                      order={order}
                      review={review}
                      currentUserId={user?.id ?? profile?.id ?? null}
                      isAdmin={isAdmin}
                      isGuest={isGuest}
                      onGuestAction={openGuestModal}
                      customerName={customer?.full_name ?? null}
                      onReviewSubmitted={(createdReview) =>
                        setReview(createdReview)
                      }
                    />
                  </div>

                  {/* RIGHT COLUMN: Timestamped Status Audit Timeline */}
                  <div className="min-w-0 space-y-6 lg:col-span-5 xl:col-span-4">
                    <section
                      aria-label="Status Audit Timeline"
                      className="glass-panel rounded-3xl p-5 sm:p-6 print:rounded-none print:border print:border-slate-300 print:p-5"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-4 print:border-slate-300">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF] ring-1 ring-[#007AFF]/15 print:border print:border-black print:bg-white print:text-black print:ring-0">
                            <History className="h-4.5 w-4.5" />
                          </div>
                          <div>
                            <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F] print:text-black">
                              Status Audit Timeline
                            </h2>
                            <p className="text-xs text-[#6E6E73] print:text-black">
                              Chronological updates &amp; shop checkpoints
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 rounded-full bg-slate-900/[0.05] px-2.5 py-1 font-sans text-xs font-semibold text-[#3A3A3C] tabular-nums print:border print:border-black print:bg-white print:text-black">
                          {statusLogs.length}{' '}
                          {statusLogs.length === 1 ? 'log' : 'logs'}
                        </span>
                      </div>

                      {statusLogs.length === 0 ? (
                        <div className="mt-5 rounded-2xl border border-dashed border-slate-300/80 bg-white/60 px-4 py-10 text-center">
                          <p className="font-display text-sm font-semibold text-[#1D1D1F]">
                            No status updates logged yet
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                            Updates will appear here automatically whenever this
                            order advances to a new stage.
                          </p>
                        </div>
                      ) : (
                        <motion.ol
                          key={`${order.id}-${statusLogs.length}`}
                          variants={STAGGER_CONTAINER}
                          initial={prefersReducedMotion ? false : 'hidden'}
                          animate="visible"
                          className="mt-5 space-y-0"
                        >
                          {statusLogs.map((log, index) => {
                            const isLatest = index === 0;
                            const isLast = index === statusLogs.length - 1;
                            const logStatusMeta = ORDER_STATUS_META[log.status];

                            return (
                              <motion.li
                                key={log.id}
                                variants={FADE_UP_ITEM}
                                className="relative flex gap-3.5 pb-5 last:pb-0"
                              >
                                {/* Vertical Rail */}
                                {!isLast && (
                                  <span
                                    aria-hidden="true"
                                    className="absolute top-6 bottom-0 left-2.5 w-0.5 -translate-x-1/2 bg-slate-200/90 print:bg-slate-400"
                                  />
                                )}

                                {/* Timeline Dot */}
                                <div className="relative z-10 mt-1.5 flex h-5 w-5 shrink-0 items-center justify-center">
                                  {isLatest &&
                                    log.status !== 'cancelled' &&
                                    !prefersReducedMotion && (
                                      <span
                                        aria-hidden="true"
                                        className="absolute inline-flex h-5 w-5 animate-ping rounded-full bg-[#007AFF]/35 print:hidden"
                                      />
                                    )}
                                  <span
                                    className={`relative inline-flex h-3 w-3 rounded-full ring-4 ring-white print:ring-0 ${
                                      isLatest
                                        ? log.status === 'cancelled'
                                          ? 'bg-rose-500 print:bg-black'
                                          : log.status === 'completed'
                                            ? 'bg-emerald-500 print:bg-black'
                                            : 'bg-[#007AFF] print:bg-black'
                                        : 'bg-slate-300 print:bg-slate-500'
                                    }`}
                                  />
                                </div>

                                {/* Log Content */}
                                <div
                                  className={`min-w-0 flex-1 rounded-2xl border p-3.5 transition-colors print:rounded-none print:border-slate-300 print:bg-white ${
                                    isLatest
                                      ? 'border-[#007AFF]/25 bg-[#007AFF]/[0.05]'
                                      : 'border-slate-200/75 bg-white/75'
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span
                                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold print:border print:border-black print:bg-white print:text-black print:ring-0 ${logStatusMeta.badgeClass}`}
                                    >
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full print:bg-black ${logStatusMeta.dotClass}`}
                                      />
                                      {logStatusMeta.label}
                                    </span>
                                    <time
                                      dateTime={log.changed_at}
                                      className="font-sans text-[11px] font-medium text-[#6E6E73] tabular-nums print:text-black"
                                    >
                                      {formatDateTime(log.changed_at)}
                                    </time>
                                  </div>

                                  <p className="mt-2 break-words text-xs font-bold text-[#1D1D1F] print:text-black">
                                    {log.location_note}
                                  </p>

                                  {log.notes && (
                                    <p className="mt-1 break-words text-xs leading-relaxed text-[#3A3A3C] print:text-black">
                                      {log.notes}
                                    </p>
                                  )}
                                </div>
                              </motion.li>
                            );
                          })}
                        </motion.ol>
                      )}
                    </section>
                  </div>
                </div>
              </>
            )}
          </main>
        </PageTransition>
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

      {/* Admin Weigh & Verify Load Modal */}
      {order && isAdmin && (
        <WeighVerifyModal
          open={weighModalOpen}
          order={order}
          customerName={customer?.full_name}
          items={items}
          saving={savingWeighIn}
          serverError={weighError}
          onSubmit={handleSaveWeighVerification}
          onClose={() => {
            if (!savingWeighIn) setWeighModalOpen(false);
          }}
        />
      )}

      {/* Signed-URL GCash Payment Receipt Viewer Modal */}
      {order && (
        <ReceiptViewerModal
          open={receiptModalOpen}
          receiptPath={
            activeReceiptPayment?.receipt_url ?? order.payment_receipt_url
          }
          orderCode={order.tracking_code}
          amount={activeReceiptPayment?.amount ?? order.total_amount}
          referenceNumber={
            activeReceiptPayment?.reference_number ?? order.payment_reference
          }
          paymentStatus={order.payment_status}
          paymentType={activeReceiptPayment?.payment_type}
          entryStatus={activeReceiptPayment?.status}
          approving={approvingPayment}
          rejecting={rejectingPayment}
          onApprovePayment={isAdmin ? handleApproveGcashPayment : undefined}
          onRejectPayment={
            isAdmin && activeReceiptPayment
              ? handleRejectGcashPayment
              : undefined
          }
          onClose={() => {
            if (!approvingPayment && !rejectingPayment) {
              setReceiptModalOpen(false);
              setActiveReceiptPayment(null);
            }
          }}
        />
      )}
      {/* Guest Mode Auth Prompt Modal */}
      <GuestPromptModal
        open={guestModalOpen}
        actionLabel={guestActionLabel}
        onClose={() => setGuestModalOpen(false)}
      />
    </div>
  );
}
