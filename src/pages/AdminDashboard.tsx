import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  ORDER_STATUSES,
  type LaundryDashboardSummary,
  type OrderStatus,
  type PaymentStatus,
  type ServiceMode,
} from '../types/database';
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  SERVICE_MODE_LABELS,
  formatPHP,
  formatShortDate,
} from '../utils/orders';

const ACTIVE_PIPELINE_STATUSES: OrderStatus[] = [
  'pending',
  'picked_up',
  'washing',
  'drying',
  'folding',
  'out_for_delivery',
];

const PIPELINE_BAR_COLOR: Record<OrderStatus, string> = {
  pending: 'bg-amber-500',
  picked_up: 'bg-sky-500',
  washing: 'bg-blue-500',
  drying: 'bg-indigo-500',
  folding: 'bg-violet-500',
  out_for_delivery: 'bg-cyan-500',
  completed: 'bg-emerald-500',
  cancelled: 'bg-rose-400',
};

interface RecentActiveOrder {
  id: string;
  tracking_code: string;
  service_mode: ServiceMode;
  pickup_date: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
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

  const loadDashboardData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setFetchError(null);

    const [summaryRes, statusesRes, recentRes, reviewsRes] = await Promise.all([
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
          payment_status,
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
          payment_status: row.payment_status,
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
  }, []);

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

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Top Header + Compact Admin Account Status Badge + Refresh */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin Overview
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  fetchError
                    ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20'
                    : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {profile?.full_name || user?.email || 'Admin'} &middot;{' '}
                {fetchError ? 'Sync Error' : 'Live Connected'}
              </span>
            </div>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Shop Operations Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Real-time KPIs from{' '}
              <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs text-slate-800">
                laundry_dashboard_summary
              </code>
              , live order pipeline breakdown, and active queue shortcuts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={loading || refreshing}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading || refreshing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Refresh
            </button>

            <Link
              to="/admin/orders"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-xs transition hover:bg-indigo-700"
            >
              <ClipboardList className="h-4 w-4" />
              Order Queue
            </Link>

            <Link
              to="/admin/services"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
            >
              <Sparkles className="h-4 w-4 text-sky-600" />
              Services
            </Link>
          </div>
        </div>

        {/* Error Alert */}
        {fetchError && (
          <div
            role="alert"
            className="mt-5 flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{fetchError}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              className="shrink-0 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-rose-700 shadow-2xs transition hover:bg-rose-100"
            >
              Retry
            </button>
          </div>
        )}

        {/* ================================================================
            SECTION 1: Live KPI Summary Cards (All 8 SQL View Columns)
        ================================================================ */}
        <section aria-label="Live KPI Summary" className="mt-6">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {/* 1. total_completed_revenue */}
              <Link
                to="/admin/orders?status=completed"
                className="group rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-2xs transition hover:border-emerald-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Completed Revenue
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Banknote className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 truncate font-mono text-2xl font-extrabold text-emerald-700">
                  {formatPHP(summary.total_completed_revenue)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  From completed laundry orders
                </p>
              </Link>

              {/* 2. pending_pickups */}
              <Link
                to="/admin/orders?status=pending"
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-amber-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Pending Pick-Ups
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                    <Clock className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-extrabold text-slate-900">
                  {summary.pending_pickups}
                </p>
                <p className="mt-1 text-xs text-amber-700">
                  Awaiting dispatch or drop-off
                </p>
              </Link>

              {/* 3. active_loads */}
              <Link
                to="/admin/orders"
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-sky-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Active Loads
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                    <Layers className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-extrabold text-slate-900">
                  {summary.active_loads}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Picked up, washing, drying &amp; folding
                </p>
              </Link>

              {/* 4. out_for_delivery */}
              <Link
                to="/admin/orders?status=out_for_delivery"
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-cyan-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Out for Delivery
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-600">
                    <Truck className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-extrabold text-slate-900">
                  {summary.out_for_delivery}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  In transit or ready at shop counter
                </p>
              </Link>

              {/* 5. completed_orders */}
              <Link
                to="/admin/orders?status=completed"
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-emerald-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Completed Orders
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-extrabold text-slate-900">
                  {summary.completed_orders}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Delivered &amp; claimed orders
                </p>
              </Link>

              {/* 6. unpaid_orders */}
              <Link
                to="/admin/orders?payment=unpaid"
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-rose-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Unpaid Orders
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                    <Wallet className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-extrabold text-rose-700">
                  {summary.unpaid_orders}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Active/completed awaiting payment
                </p>
              </Link>

              {/* 7. total_orders */}
              <Link
                to="/admin/orders"
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-indigo-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Total Orders
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Package className="h-5 w-5" />
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-extrabold text-slate-900">
                  {summary.total_orders}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  All-time recorded laundry orders
                </p>
              </Link>

              {/* 8. average_rating */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Average Rating
                  </span>
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
                    <Star className="h-5 w-5 fill-amber-400 text-amber-500" />
                  </div>
                </div>
                <p className="mt-3 font-mono text-2xl font-extrabold text-slate-900">
                  {summary.average_rating > 0
                    ? `${summary.average_rating.toFixed(2)} / 5`
                    : '—'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {totalReviewCount > 0
                    ? `Across ${totalReviewCount} customer ${totalReviewCount === 1 ? 'review' : 'reviews'}`
                    : 'No customer reviews yet'}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* ================================================================
            SECTION 2: Order Pipeline Breakdown + Recent Active Orders
        ================================================================ */}
        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* LEFT: Visual Order Pipeline Breakdown */}
          <section
            aria-label="Order Pipeline Breakdown"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Order Pipeline Breakdown
                </h2>
                <p className="text-xs text-slate-500">
                  Click any stage to filter the Order Queue
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-700">
                {totalPipelineCount}
              </span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {ORDER_STATUSES.map((st) => {
                  const count = stageCounts[st];
                  const meta = ORDER_STATUS_META[st];
                  const pct =
                    totalPipelineCount > 0
                      ? Math.round((count / totalPipelineCount) * 100)
                      : 0;
                  const barWidth =
                    count > 0 ? Math.max(8, Math.round((count / maxStageCount) * 100)) : 0;

                  return (
                    <li key={st}>
                      <Link
                        to={`/admin/orders?status=${st}`}
                        className="group block rounded-xl p-2 transition hover:bg-slate-50"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex items-center gap-2 font-semibold text-slate-800 group-hover:text-indigo-700">
                            <span
                              className={`h-2 w-2 rounded-full ${meta.dotClass}`}
                            />
                            {meta.label}
                          </span>
                          <span className="font-mono font-bold text-slate-900">
                            {count}{' '}
                            <span className="font-sans text-[11px] font-normal text-slate-400">
                              ({pct}%)
                            </span>
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all ${PIPELINE_BAR_COLOR[st]}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Quick Admin Links */}
            <div className="mt-5 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <Link
                to="/admin/orders"
                className="inline-flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100"
              >
                <span>Open Order Queue</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/admin/services"
                className="inline-flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs font-bold text-sky-700 transition hover:bg-sky-100"
              >
                <span>Manage Services</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>

          {/* RIGHT: Recent Active Orders */}
          <section
            aria-label="Recent Active Orders"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Recent Active Orders
                </h2>
                <p className="text-xs text-slate-500">
                  Orders currently pending, in shop processing, or out for delivery
                </p>
              </div>
              <Link
                to="/admin/orders"
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 transition hover:text-indigo-700"
              >
                Manage all
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              </div>
            ) : recentActiveOrders.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-12 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
                <p className="mt-2 text-sm font-semibold text-slate-700">
                  All caught up! No active orders in the queue.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  New customer laundry bookings will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {recentActiveOrders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status];
                  const paymentMeta = PAYMENT_STATUS_META[order.payment_status];

                  return (
                    <div
                      key={order.id}
                      className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/orders/${order.id}`}
                            className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-900 transition hover:bg-indigo-100 hover:text-indigo-800"
                          >
                            {order.tracking_code}
                          </Link>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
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

                        <p className="mt-1.5 truncate text-sm font-semibold text-slate-900">
                          {order.customerName}
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            {order.service_mode === 'pickup_delivery' ? (
                              <Truck className="h-3.5 w-3.5 text-sky-600" />
                            ) : (
                              <Store className="h-3.5 w-3.5 text-indigo-600" />
                            )}
                            {SERVICE_MODE_LABELS[order.service_mode]}
                          </span>
                          <span>&middot; Sched: {formatShortDate(order.pickup_date)}</span>
                          {order.assigned_rider?.trim() && (
                            <span className="truncate">
                              &middot; Rider: {order.assigned_rider}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-1.5">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {formatPHP(order.total_amount)}
                        </span>
                        <Link
                          to={`/orders/${order.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 transition hover:bg-sky-100"
                        >
                          <Navigation className="h-3 w-3" />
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
    </div>
  );
}
