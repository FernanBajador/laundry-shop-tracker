import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  ClipboardList,
  Clock,
  Layers,
  Loader2,
  Navigation,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Truck,
  Wallet,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import RecentReviewsSection, {
  type RecentCustomerReview,
} from '../components/admin/RecentReviewsSection';
import PageTransition from '../components/ui/PageTransition';
import {
  Skeleton,
  StatSkeleton,
  TableRowSkeleton,
} from '../components/ui/Skeleton';
import { useToast } from '../components/ui/ToastProvider';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  ORDER_STATUSES,
  type LaundryDashboardSummary,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type ServiceMode,
} from '../types/database';
import {
  ORDER_STATUS_META,
  SERVICE_MODE_LABELS,
  formatPHP,
  formatShortDate,
  getPaymentDisplayMeta,
  normalizePaymentStatus,
} from '../utils/orders';
import {
  APPLE_EASE,
  FADE_UP_ITEM,
  SPRING_SNAPPY,
  STAGGER_CONTAINER,
} from '../utils/motion';

const ACTIVE_PIPELINE_STATUSES: OrderStatus[] = [
  'pending',
  'picked_up',
  'washing',
  'drying',
  'folding',
  'out_for_delivery',
];

interface RecentActiveOrder {
  id: string;
  tracking_code: string;
  service_mode: ServiceMode;
  pickup_date: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_receipt_url: string | null;
  amount_paid: number;
  weight_verified: boolean;
  total_amount: number;
  assigned_rider: string | null;
  created_at: string;
  customerName: string;
}

const EMPTY_SUMMARY: LaundryDashboardSummary = {
  pending_pickups: 0,
  active_loads: 0,
  out_for_delivery: 0,
  completed_orders: 0,
  unpaid_orders: 0,
  total_orders: 0,
  total_completed_revenue: 0,
  average_rating: 0,
};

export default function AdminDashboard() {
  const { profile, user, refreshProfile } = useAuth();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  const [summary, setSummary] = useState<LaundryDashboardSummary>(EMPTY_SUMMARY);
  const [stageCounts, setStageCounts] = useState<Record<OrderStatus, number>>({
    pending: 0,
    picked_up: 0,
    washing: 0,
    drying: 0,
    folding: 0,
    out_for_delivery: 0,
    completed: 0,
    cancelled: 0,
  });
  const [recentActiveOrders, setRecentActiveOrders] = useState<
    RecentActiveOrder[]
  >([]);
  const [recentReviews, setRecentReviews] = useState<RecentCustomerReview[]>(
    [],
  );
  const [totalReviewCount, setTotalReviewCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const loadDashboardData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setFetchError(null);

      const [summaryRes, statusesRes, recentRes, reviewsRes] =
        await Promise.all([
          supabase.from('laundry_dashboard_summary').select('*').single(),
          supabase.from('orders').select('status'),
          supabase
            .from('orders')
            .select(
              `
              id,
              tracking_code,
              service_mode,
              pickup_date,
              status,
              payment_method,
              payment_status,
              payment_receipt_url,
              amount_paid,
              weight_verified,
              total_amount,
              assigned_rider,
              created_at,
              profiles:customer_id (
                id,
                full_name
              )
            `,
            )
            .in('status', ACTIVE_PIPELINE_STATUSES)
            .order('created_at', { ascending: false })
            .limit(8),
          supabase
            .from('order_reviews')
            .select(
              `
              id,
              order_id,
              rating,
              comment,
              created_at,
              orders:order_id (
                id,
                tracking_code
              ),
              profiles:customer_id (
                id,
                full_name
              )
            `,
              { count: 'exact' },
            )
            .order('created_at', { ascending: false })
            .limit(8),
        ]);

      const firstError =
        summaryRes.error ??
        statusesRes.error ??
        recentRes.error ??
        reviewsRes.error;
      if (firstError) {
        setFetchError(`Failed to load dashboard metrics: ${firstError.message}`);
        toast.error('Dashboard Sync Failed', firstError.message);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (summaryRes.data) {
        setSummary({
          pending_pickups: Number(summaryRes.data.pending_pickups ?? 0),
          active_loads: Number(summaryRes.data.active_loads ?? 0),
          out_for_delivery: Number(summaryRes.data.out_for_delivery ?? 0),
          completed_orders: Number(summaryRes.data.completed_orders ?? 0),
          unpaid_orders: Number(summaryRes.data.unpaid_orders ?? 0),
          total_orders: Number(summaryRes.data.total_orders ?? 0),
          total_completed_revenue: Number(
            summaryRes.data.total_completed_revenue ?? 0,
          ),
          average_rating: Number(summaryRes.data.average_rating ?? 0),
        });
      }

      const nextCounts: Record<OrderStatus, number> = {
        pending: 0,
        picked_up: 0,
        washing: 0,
        drying: 0,
        folding: 0,
        out_for_delivery: 0,
        completed: 0,
        cancelled: 0,
      };
      for (const row of statusesRes.data ?? []) {
        if (row.status in nextCounts) {
          nextCounts[row.status] += 1;
        }
      }
      setStageCounts(nextCounts);

      const mappedRecent: RecentActiveOrder[] = (recentRes.data ?? []).map(
        (row) => {
          const profileRel = row.profiles as unknown as
            | { id: string; full_name: string }
            | Array<{ id: string; full_name: string }>
            | null;
          const profileObj = Array.isArray(profileRel)
            ? profileRel[0]
            : profileRel;

          return {
            id: row.id,
            tracking_code: row.tracking_code,
            service_mode: row.service_mode,
            pickup_date: row.pickup_date,
            status: row.status,
            payment_method: row.payment_method,
            payment_status: normalizePaymentStatus(row.payment_status),
            payment_receipt_url: row.payment_receipt_url ?? null,
            amount_paid: Number(row.amount_paid ?? 0),
            weight_verified: Boolean(row.weight_verified),
            total_amount: Number(row.total_amount),
            assigned_rider: row.assigned_rider,
            created_at: row.created_at,
            customerName: profileObj?.full_name ?? 'Unknown Customer',
          };
        },
      );

      setRecentActiveOrders(mappedRecent);

      const mappedReviews: RecentCustomerReview[] = (reviewsRes.data ?? []).map(
        (row) => {
          const orderRel = row.orders as unknown as
            | { id: string; tracking_code: string }
            | Array<{ id: string; tracking_code: string }>
            | null;
          const orderObj = Array.isArray(orderRel) ? orderRel[0] : orderRel;

          const profileRel = row.profiles as unknown as
            | { id: string; full_name: string }
            | Array<{ id: string; full_name: string }>
            | null;
          const profileObj = Array.isArray(profileRel)
            ? profileRel[0]
            : profileRel;

          return {
            id: row.id,
            order_id: row.order_id,
            trackingCode: orderObj?.tracking_code ?? 'Unknown Order',
            customerName: profileObj?.full_name ?? 'Unknown Customer',
            rating: Number(row.rating),
            comment: row.comment,
            created_at: row.created_at,
          };
        },
      );

      setRecentReviews(mappedReviews);
      setTotalReviewCount(reviewsRes.count ?? mappedReviews.length);
      setLoading(false);
      setRefreshing(false);
    },
    [toast],
  );

  useEffect(() => {
    void loadDashboardData(false);
  }, [loadDashboardData]);

  const handleRefresh = async () => {
    await Promise.all([loadDashboardData(true), refreshProfile()]);
  };

  const maxStageCount = useMemo(() => {
    let max = 0;
    for (const st of ORDER_STATUSES) {
      if (stageCounts[st] > max) max = stageCounts[st];
    }
    return Math.max(max, 1);
  }, [stageCounts]);

  const totalPipelineCount = useMemo(() => {
    return ORDER_STATUSES.reduce((acc, st) => acc + stageCounts[st], 0);
  }, [stageCounts]);

  const hoverLift = prefersReducedMotion
    ? undefined
    : { y: -3, transition: SPRING_SNAPPY };

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent pb-16 text-[#1D1D1F]">
      <Navbar />

      <PageTransition>
        <main className="mx-auto w-[calc(100%-32px)] max-w-[1600px] pt-8 sm:pt-10 lg:w-[92%]">
          {/* Header Row */}
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="glass-pill inline-flex max-w-full items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                  <span className="shrink-0">Admin Overview</span>
                  <span
                    aria-hidden="true"
                    className="h-3 w-px shrink-0 bg-slate-300/80"
                  />
                  <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[#3A3A3C]">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        fetchError ? 'bg-rose-500' : 'bg-[#10B981]'
                      }`}
                    />
                    <span className="truncate">
                      {profile?.full_name || user?.email || 'Admin'} &middot;{' '}
                      {fetchError ? 'Sync Error' : 'Live Connected'}
                    </span>
                  </span>
                </span>
              </div>

              <h1 className="font-display mt-3 text-3xl font-extrabold tracking-[-0.03em] text-[#1D1D1F] sm:text-4xl">
                Shop Operations Dashboard
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#3A3A3C] sm:text-[15px]">
                Real-time shop KPIs, live order pipeline breakdown, and active
                queue shortcuts.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={loading || refreshing}
                className="glass-pill inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading || refreshing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#007AFF]" />
                ) : (
                  <RefreshCw className="h-4 w-4 text-[#007AFF]" />
                )}
                Refresh
              </button>

              <Link
                to="/admin/orders"
                className="btn-apple-blue inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold active:scale-[0.97]"
              >
                <ClipboardList className="h-4 w-4" />
                Order Queue
              </Link>

              <Link
                to="/admin/services"
                className="glass-pill inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97]"
              >
                <Sparkles className="h-4 w-4 text-[#007AFF]" />
                Services
              </Link>
            </div>
          </div>

          {/* Error Alert */}
          {fetchError && (
            <div
              role="alert"
              className="glass-panel mt-6 flex flex-col items-start justify-between gap-3 rounded-3xl border-rose-200/90 px-5 py-3.5 text-sm text-rose-800 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{fetchError}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleRefresh()}
                className="shrink-0 rounded-xl border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-700 shadow-2xs transition hover:bg-rose-50 active:scale-[0.97]"
              >
                Retry
              </button>
            </div>
          )}

          {/* ================================================================
              SECTION 1: Live KPI Summary Grid (All 8 SQL View Columns)
          ================================================================ */}
          <section aria-label="Live KPI Summary" className="mt-7">
            {loading ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <StatSkeleton key={idx} className="rounded-3xl p-6" />
                ))}
              </div>
            ) : (
              <motion.div
                variants={STAGGER_CONTAINER}
                initial="hidden"
                animate="visible"
                className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
              >
                {/* 1. total_completed_revenue */}
                <motion.div variants={FADE_UP_ITEM} whileHover={hoverLift} className="h-full">
                  <Link
                    to="/admin/orders?status=completed"
                    className="glass-panel group flex h-full flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-[0_18px_46px_rgba(15,23,42,0.10)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                        Completed Revenue
                      </span>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#10B981]/12 text-[#10B981]">
                        <Banknote className="h-5 w-5" />
                      </div>
                    </div>
                    <div>
                      <p className="mt-4 truncate font-sans text-2xl font-extrabold tracking-tight text-[#10B981] tabular-nums sm:text-[28px]">
                        {formatPHP(summary.total_completed_revenue)}
                      </p>
                      <p className="mt-1.5 text-xs text-[#6E6E73]">
                        From completed laundry orders
                      </p>
                    </div>
                  </Link>
                </motion.div>

                {/* 2. pending_pickups */}
                <motion.div variants={FADE_UP_ITEM} whileHover={hoverLift} className="h-full">
                  <Link
                    to="/admin/orders?status=pending"
                    className="glass-panel group flex h-full flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-[0_18px_46px_rgba(15,23,42,0.10)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                        Pending Pick-Ups
                      </span>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-600">
                        <Clock className="h-5 w-5" />
                      </div>
                    </div>
                    <div>
                      <p className="mt-4 font-sans text-2xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums sm:text-[28px]">
                        {summary.pending_pickups}
                      </p>
                      <p className="mt-1.5 text-xs font-medium text-amber-700">
                        Awaiting dispatch or drop-off
                      </p>
                    </div>
                  </Link>
                </motion.div>

                {/* 3. active_loads */}
                <motion.div variants={FADE_UP_ITEM} whileHover={hoverLift} className="h-full">
                  <Link
                    to="/admin/orders"
                    className="glass-panel group flex h-full flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-[0_18px_46px_rgba(15,23,42,0.10)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                        Active Loads
                      </span>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/12 text-[#007AFF]">
                        <Layers className="h-5 w-5" />
                      </div>
                    </div>
                    <div>
                      <p className="mt-4 font-sans text-2xl font-extrabold tracking-tight text-[#007AFF] tabular-nums sm:text-[28px]">
                        {summary.active_loads}
                      </p>
                      <p className="mt-1.5 text-xs text-[#6E6E73]">
                        Picked up, washing, drying &amp; folding
                      </p>
                    </div>
                  </Link>
                </motion.div>

                {/* 4. out_for_delivery */}
                <motion.div variants={FADE_UP_ITEM} whileHover={hoverLift} className="h-full">
                  <Link
                    to="/admin/orders?status=out_for_delivery"
                    className="glass-panel group flex h-full flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-[0_18px_46px_rgba(15,23,42,0.10)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                        Out for Delivery
                      </span>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-cyan-500/12 text-cyan-600">
                        <Truck className="h-5 w-5" />
                      </div>
                    </div>
                    <div>
                      <p className="mt-4 font-sans text-2xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums sm:text-[28px]">
                        {summary.out_for_delivery}
                      </p>
                      <p className="mt-1.5 text-xs text-[#6E6E73]">
                        In transit or ready at shop counter
                      </p>
                    </div>
                  </Link>
                </motion.div>

                {/* 5. completed_orders */}
                <motion.div variants={FADE_UP_ITEM} whileHover={hoverLift} className="h-full">
                  <Link
                    to="/admin/orders?status=completed"
                    className="glass-panel group flex h-full flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-[0_18px_46px_rgba(15,23,42,0.10)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                        Completed Orders
                      </span>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#10B981]/12 text-[#10B981]">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                    </div>
                    <div>
                      <p className="mt-4 font-sans text-2xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums sm:text-[28px]">
                        {summary.completed_orders}
                      </p>
                      <p className="mt-1.5 text-xs text-[#6E6E73]">
                        Delivered &amp; claimed orders
                      </p>
                    </div>
                  </Link>
                </motion.div>

                {/* 6. unpaid_orders */}
                <motion.div variants={FADE_UP_ITEM} whileHover={hoverLift} className="h-full">
                  <Link
                    to="/admin/orders?payment=Unpaid"
                    className="glass-panel group flex h-full flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-[0_18px_46px_rgba(15,23,42,0.10)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                        Unpaid &amp; Partial
                      </span>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-500/12 text-rose-600">
                        <Wallet className="h-5 w-5" />
                      </div>
                    </div>
                    <div>
                      <p className="mt-4 font-sans text-2xl font-extrabold tracking-tight text-rose-600 tabular-nums sm:text-[28px]">
                        {summary.unpaid_orders}
                      </p>
                      <p className="mt-1.5 text-xs text-[#6E6E73]">
                        Unpaid &amp; partial balance orders
                      </p>
                    </div>
                  </Link>
                </motion.div>

                {/* 7. total_orders */}
                <motion.div variants={FADE_UP_ITEM} whileHover={hoverLift} className="h-full">
                  <Link
                    to="/admin/orders"
                    className="glass-panel group flex h-full flex-col justify-between rounded-3xl p-6 transition-shadow hover:shadow-[0_18px_46px_rgba(15,23,42,0.10)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                        Total Orders
                      </span>
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-900/[0.06] text-[#1D1D1F]">
                        <Package className="h-5 w-5" />
                      </div>
                    </div>
                    <div>
                      <p className="mt-4 font-sans text-2xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums sm:text-[28px]">
                        {summary.total_orders}
                      </p>
                      <p className="mt-1.5 text-xs text-[#6E6E73]">
                        All-time recorded laundry orders
                      </p>
                    </div>
                  </Link>
                </motion.div>

                {/* 8. average_rating */}
                <motion.div
                  variants={FADE_UP_ITEM}
                  className="glass-panel flex h-full flex-col justify-between rounded-3xl p-6"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                      Average Rating
                    </span>
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-500">
                      <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
                    </div>
                  </div>
                  <div>
                    <p className="mt-4 font-sans text-2xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums sm:text-[28px]">
                      {summary.average_rating > 0
                        ? `${summary.average_rating.toFixed(2)} / 5`
                        : '—'}
                    </p>
                    <p className="mt-1.5 text-xs text-[#6E6E73] tabular-nums">
                      {totalReviewCount > 0
                        ? `Across ${totalReviewCount} customer ${totalReviewCount === 1 ? 'review' : 'reviews'}`
                        : 'No customer reviews yet'}
                    </p>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </section>

          {/* ================================================================
              SECTION 2: Executive 2-Column Layout
              Order Pipeline Breakdown + Recent Active Orders
          ================================================================ */}
          <div className="mt-6 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            {/* LEFT: Status Breakdown / Operations Summary */}
            <section
              aria-label="Order Pipeline Breakdown"
              className="glass-panel glass-panel-dense flex min-w-0 flex-col rounded-3xl p-5 sm:p-6 lg:col-span-5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-4">
                <div>
                  <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                    Order Pipeline Breakdown
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6E6E73]">
                    Click any stage to filter the live Order Queue
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#007AFF]/10 px-3 py-1 font-sans text-xs font-bold text-[#007AFF] tabular-nums">
                  {totalPipelineCount}
                </span>
              </div>

              {loading ? (
                <div className="mt-5 space-y-4">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <Skeleton className="h-3.5 w-28" />
                        <Skeleton className="h-3.5 w-14" />
                      </div>
                      <Skeleton className="h-2 w-full rounded-full" />
                    </div>
                  ))}
                </div>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {ORDER_STATUSES.map((st, idx) => {
                    const count = stageCounts[st];
                    const meta = ORDER_STATUS_META[st];
                    const pct =
                      totalPipelineCount > 0
                        ? Math.round((count / totalPipelineCount) * 100)
                        : 0;
                    const barWidth =
                      count > 0
                        ? Math.max(8, Math.round((count / maxStageCount) * 100))
                        : 0;

                    return (
                      <li key={st}>
                        <Link
                          to={`/admin/orders?status=${st}`}
                          className="group block rounded-2xl px-2.5 py-2 transition-all hover:bg-white/75 active:scale-[0.98]"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex items-center gap-2 font-semibold text-[#1D1D1F] transition-colors group-hover:text-[#007AFF]">
                              <span
                                className={`h-2 w-2 rounded-full ${meta.dotClass}`}
                              />
                              {meta.label}
                            </span>
                            <span className="font-sans font-bold text-[#1D1D1F] tabular-nums">
                              {count}{' '}
                              <span className="text-[11px] font-medium text-[#6E6E73]">
                                ({pct}%)
                              </span>
                            </span>
                          </div>
                          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/75">
                            <motion.div
                              initial={
                                prefersReducedMotion
                                  ? { width: `${barWidth}%` }
                                  : { width: 0 }
                              }
                              animate={{ width: `${barWidth}%` }}
                              transition={{
                                duration: prefersReducedMotion ? 0 : 0.65,
                                delay: prefersReducedMotion ? 0 : idx * 0.04,
                                ease: APPLE_EASE,
                              }}
                              className="h-full rounded-full bg-gradient-to-r from-[#1A8BFF] to-[#007AFF]"
                            />
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Quick Admin Links */}
              <div className="mt-auto pt-5">
                <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200/70 pt-4 sm:grid-cols-2">
                  <Link
                    to="/admin/orders"
                    className="inline-flex items-center justify-between rounded-xl border border-[#007AFF]/20 bg-[#007AFF]/[0.08] px-3.5 py-2.5 text-xs font-semibold text-[#007AFF] transition-all hover:bg-[#007AFF]/12 active:scale-[0.97]"
                  >
                    <span>Open Order Queue</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    to="/admin/services"
                    className="inline-flex items-center justify-between rounded-xl border border-slate-200/85 bg-white/85 px-3.5 py-2.5 text-xs font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97]"
                  >
                    <span>Manage Services</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#007AFF]" />
                  </Link>
                </div>
              </div>
            </section>

            {/* RIGHT: Recent Active Orders */}
            <section
              aria-label="Recent Active Orders"
              className="glass-panel glass-panel-dense flex min-w-0 flex-col rounded-3xl p-5 sm:p-6 lg:col-span-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-4">
                <div>
                  <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                    Recent Active Orders
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6E6E73]">
                    Orders currently pending, in shop processing, or out for
                    delivery
                  </p>
                </div>
                <Link
                  to="/admin/orders"
                  className="inline-flex items-center gap-1 rounded-xl bg-[#007AFF]/10 px-3 py-1.5 text-xs font-semibold text-[#007AFF] transition-all hover:bg-[#007AFF]/15 active:scale-[0.97]"
                >
                  Manage all
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {loading ? (
                <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200/60 bg-white/60">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <TableRowSkeleton key={idx} columns={4} />
                  ))}
                </div>
              ) : recentActiveOrders.length === 0 ? (
                <div className="mt-5 rounded-2xl border border-dashed border-slate-300/80 bg-white/55 px-4 py-12 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#10B981]/12 text-[#10B981]">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <p className="font-display mt-3 text-sm font-bold text-[#1D1D1F]">
                    All caught up! No active orders in the queue.
                  </p>
                  <p className="mt-1 text-xs text-[#6E6E73]">
                    New customer laundry bookings will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-slate-200/65">
                  {recentActiveOrders.map((order) => {
                    const statusMeta = ORDER_STATUS_META[order.status];
                    const paymentMeta = getPaymentDisplayMeta(order);

                    return (
                      <div
                        key={order.id}
                        className="flex flex-col gap-3 rounded-2xl px-2 py-3.5 transition first:pt-2 last:pb-2 hover:bg-white/65 sm:flex-row sm:items-center sm:justify-between sm:px-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/orders/${order.id}`}
                              className="rounded-xl border border-slate-200/85 bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-[#1D1D1F] shadow-2xs transition hover:border-[#007AFF]/35 hover:text-[#007AFF] active:scale-[0.97]"
                            >
                              {order.tracking_code}
                            </Link>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                              />
                              {statusMeta.label}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${paymentMeta.badgeClass}`}
                            >
                              {paymentMeta.label}
                            </span>
                          </div>

                          <p className="mt-2 truncate text-sm font-bold text-[#1D1D1F]">
                            {order.customerName}
                          </p>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6E6E73]">
                            <span className="inline-flex items-center gap-1 font-medium text-[#3A3A3C]">
                              {order.service_mode === 'pickup_delivery' ? (
                                <Truck className="h-3.5 w-3.5 text-[#007AFF]" />
                              ) : (
                                <Store className="h-3.5 w-3.5 text-[#007AFF]" />
                              )}
                              {SERVICE_MODE_LABELS[order.service_mode]}
                            </span>
                            <span className="font-sans text-[11px] tabular-nums">
                              &middot; {formatShortDate(order.pickup_date)}
                            </span>
                            {order.assigned_rider?.trim() && (
                              <span className="truncate">
                                &middot; Rider: {order.assigned_rider}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-1.5">
                          <span className="font-sans text-sm font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
                            {formatPHP(order.total_amount)}
                          </span>
                          <Link
                            to={`/orders/${order.id}`}
                            className="btn-apple-blue inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold active:scale-[0.97]"
                          >
                            <Navigation className="h-3.5 w-3.5" />
                            View Tracker
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* ================================================================
              SECTION 3: Recent Customer Reviews
          ================================================================ */}
          <RecentReviewsSection
            averageRating={summary.average_rating}
            totalReviewCount={totalReviewCount}
            reviews={recentReviews}
            loading={loading}
          />
        </main>
      </PageTransition>
    </div>
  );
}
