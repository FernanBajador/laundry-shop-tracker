import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  Loader2,
  MapPin,
  Navigation,
  PackageCheck,
  PackageSearch,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Shirt,
  ShoppingBag,
  Store,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import ConfirmDialog from '../components/ConfirmDialog';
import GuestBanner from '../components/GuestBanner';
import GuestPromptModal from '../components/GuestPromptModal';
import EditOrderModal, {
  type EditOrderValues,
} from '../components/customer/EditOrderModal';
import PageTransition from '../components/ui/PageTransition';
import { CardSkeleton, StatSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/ToastProvider';
import { useAuth } from '../context/AuthContext';
import { buildGuestDemoOrders } from '../data/guestDemoData';
import { supabase } from '../lib/supabase';
import {
  ORDER_STATUSES,
  type Order,
  type OrderStatus,
  type UnitType,
} from '../types/database';
import {
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  SERVICE_MODE_LABELS,
  decodeSpecialInstructions,
  formatKg,
  formatPHP,
  formatShortDate,
  formatTime24To12,
  getOrderBalanceSummary,
  getPaymentDisplayMeta,
  normalizePaymentStatus,
} from '../utils/orders';
import {
  APPLE_EASE,
  FADE_UP_ITEM,
  SPRING_SNAPPY,
  STAGGER_CONTAINER,
} from '../utils/motion';

interface OrderLineItemSummary {
  id: string;
  service_id: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  serviceName: string;
  unitType: UnitType | null;
}

interface CustomerOrderWithItems extends Order {
  items: OrderLineItemSummary[];
}

interface FeedbackBanner {
  type: 'success' | 'error';
  message: string;
}

interface LocationBookingState {
  orderBookedMessage?: string;
}

export default function CustomerDashboard() {
  const { profile, isGuest } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  // Guest Prompt Modal state
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [guestActionLabel, setGuestActionLabel] = useState<string | undefined>(
    undefined,
  );

  // Orders state
  const [orders, setOrders] = useState<CustomerOrderWithItems[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);

  // Search & Filter state
  const [searchCode, setSearchCode] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('');

  // Edit Pending Order Modal state
  const [editingOrder, setEditingOrder] = useState<CustomerOrderWithItems | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editModalError, setEditModalError] = useState<string | null>(null);

  // Cancel Pending Order ConfirmDialog state
  const [cancellingOrder, setCancellingOrder] =
    useState<CustomerOrderWithItems | null>(null);
  const [cancellingLoading, setCancellingLoading] = useState(false);

  // Pick up redirect confirmation banner from /customer/book
  useEffect(() => {
    const state = location.state as LocationBookingState | null;
    if (state?.orderBookedMessage) {
      setFeedback({
        type: 'success',
        message: state.orderBookedMessage,
      });
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  // Fetch customer's orders (automatically scoped to auth.uid() = customer_id by Supabase RLS)
  const fetchOrders = useCallback(async () => {
    setLoadingOrders(true);

    if (isGuest) {
      setOrders(buildGuestDemoOrders());
      setLoadingOrders(false);
      return;
    }

    const { data, error } = await supabase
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
      .order('created_at', { ascending: false });

    if (error) {
      const msg = `Failed to load your laundry orders: ${error.message}`;
      setFeedback({
        type: 'error',
        message: msg,
      });
      toast.error('Unable to Load Orders', error.message);
      setLoadingOrders(false);
      return;
    }

    const mapped: CustomerOrderWithItems[] = (data ?? []).map((row) => {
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

      const items: OrderLineItemSummary[] = rawItems.map((item) => {
        const svcObj = Array.isArray(item.services)
          ? item.services[0]
          : item.services;
        return {
          id: item.id,
          service_id: item.service_id,
          quantity: Number(item.quantity),
          unit_price: Number(item.unit_price),
          subtotal: Number(item.subtotal),
          serviceName: svcObj?.name ?? 'Laundry Service',
          unitType: svcObj?.unit_type ?? null,
        };
      });

      return {
        id: row.id,
        tracking_code: row.tracking_code,
        customer_id: row.customer_id,
        service_mode: row.service_mode,
        pickup_address: row.pickup_address,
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
        items,
      };
    });

    setOrders(mapped);
    setLoadingOrders(false);
  }, [isGuest, toast]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  // Filtered orders by tracking_code search & status dropdown
  const filteredOrders = useMemo(() => {
    const query = searchCode.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesCode =
        !query || order.tracking_code.toLowerCase().includes(query);
      const matchesStatus = !statusFilter || order.status === statusFilter;
      return matchesCode && matchesStatus;
    });
  }, [orders, searchCode, statusFilter]);

  // Summary metrics
  const summaryStats = useMemo(() => {
    let pending = 0;
    let active = 0;
    let completed = 0;
    for (const o of orders) {
      if (o.status === 'pending') pending += 1;
      else if (
        o.status === 'picked_up' ||
        o.status === 'washing' ||
        o.status === 'drying' ||
        o.status === 'folding' ||
        o.status === 'out_for_delivery'
      ) {
        active += 1;
      } else if (o.status === 'completed') {
        completed += 1;
      }
    }
    return { total: orders.length, pending, active, completed };
  }, [orders]);

  // --------------------------------------------------------------------------
  // Edit Pending Order Handler
  // --------------------------------------------------------------------------
  const openEditModal = (order: CustomerOrderWithItems) => {
    if (isGuest) {
      setGuestActionLabel('Edit Laundry Order');
      setGuestModalOpen(true);
      return;
    }
    if (order.status !== 'pending') return;
    setEditingOrder(order);
    setEditModalError(null);
  };

  const handleSaveEditedOrder = async (values: EditOrderValues) => {
    if (isGuest) {
      setEditingOrder(null);
      setGuestActionLabel('Edit Laundry Order');
      setGuestModalOpen(true);
      return;
    }
    if (!editingOrder) return;
    setSavingEdit(true);
    setEditModalError(null);

    const { data, error } = await supabase
      .from('orders')
      .update({
        pickup_address: values.pickup_address,
        pickup_date: values.pickup_date,
        special_instructions: values.special_instructions,
      })
      .eq('id', editingOrder.id)
      .eq('status', 'pending')
      .select('id');

    setSavingEdit(false);

    if (error) {
      setEditModalError(error.message);
      toast.error('Update Failed', error.message);
      return;
    }

    if (!data || data.length === 0) {
      const code = editingOrder.tracking_code;
      const msg = `Order ${code} is no longer pending and can no longer be edited.`;
      setEditingOrder(null);
      setFeedback({ type: 'error', message: msg });
      toast.error('Order Locked', msg);
      await fetchOrders();
      return;
    }

    const code = editingOrder.tracking_code;
    const successMsg = `Updated schedule and details for order ${code}.`;
    setEditingOrder(null);
    setFeedback({ type: 'success', message: successMsg });
    toast.success('Order Updated', successMsg);
    await fetchOrders();
  };

  // --------------------------------------------------------------------------
  // Cancel Pending Order Handler
  // --------------------------------------------------------------------------
  const handleConfirmCancelOrder = async () => {
    if (isGuest) {
      setCancellingOrder(null);
      setGuestActionLabel('Cancel Laundry Order');
      setGuestModalOpen(true);
      return;
    }
    if (!cancellingOrder) return;
    const target = cancellingOrder;
    setCancellingLoading(true);

    const { data, error } = await supabase
      .from('orders')
      .update({ status: 'cancelled' })
      .eq('id', target.id)
      .eq('status', 'pending')
      .select('id');

    setCancellingLoading(false);
    setCancellingOrder(null);

    if (error) {
      const msg = `Could not cancel order ${target.tracking_code}: ${error.message}`;
      setFeedback({ type: 'error', message: msg });
      toast.error('Cancellation Failed', error.message);
      return;
    }

    if (!data || data.length === 0) {
      const msg = `Order ${target.tracking_code} is already being processed and can no longer be cancelled.`;
      setFeedback({ type: 'error', message: msg });
      toast.error('Cannot Cancel Order', msg);
      await fetchOrders();
      return;
    }

    const successMsg = `Order ${target.tracking_code} has been cancelled.`;
    setFeedback({ type: 'success', message: successMsg });
    toast.success('Order Cancelled', successMsg);
    await fetchOrders();
  };

  const hasActiveFilters = Boolean(searchCode.trim() || statusFilter);

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent text-[#1D1D1F] pb-16">
      <Navbar />

      <PageTransition>
        <main className="mx-auto w-[calc(100%-32px)] max-w-[1600px] pt-8 sm:pt-10 lg:w-[92%]">
          <GuestBanner />

          {/* Page Header & Actions */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F]">
                <PackageSearch className="h-3.5 w-3.5 text-[#007AFF]" />
                {isGuest ? 'Customer Portal Preview' : 'Customer Portal'}
              </span>
              <h1 className="font-display mt-3 text-3xl font-extrabold tracking-[-0.03em] text-[#1D1D1F] sm:text-4xl">
                My Laundry Orders
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[#3A3A3C] sm:text-[15px]">
                {isGuest ? (
                  <>
                    Exploring as a{' '}
                    <span className="font-semibold text-[#1D1D1F]">
                      Guest Visitor
                    </span>
                    . Preview realistic sample orders below or test our live
                    booking flow.
                  </>
                ) : (
                  <>
                    Welcome back,{' '}
                    <span className="font-semibold text-[#1D1D1F]">
                      {profile?.full_name ?? 'Customer'}
                    </span>
                    . Track your live laundry loads or manage upcoming pick-ups.
                  </>
                )}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void fetchOrders()}
                disabled={loadingOrders}
                className="glass-pill inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loadingOrders ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#007AFF]" />
                ) : (
                  <RefreshCw className="h-4 w-4 text-[#007AFF]" />
                )}
                Refresh
              </button>

              <Link
                to="/customer/book"
                className="btn-apple-blue inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold active:scale-[0.97]"
              >
                <Plus className="h-4 w-4" />
                Book Laundry
              </Link>
            </div>
          </div>

          {/* Dismissible Feedback Banner */}
          <AnimatePresence>
            {feedback && (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: APPLE_EASE }}
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`glass-panel mt-6 flex items-start justify-between gap-3 rounded-3xl px-5 py-3.5 text-sm ${
                  feedback.type === 'error'
                    ? 'border-rose-200/85 text-rose-800'
                    : 'border-emerald-200/85 text-emerald-800'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {feedback.type === 'error' ? (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  )}
                  <span className="leading-relaxed">{feedback.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  aria-label="Dismiss alert"
                  className="rounded-xl p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100 active:scale-[0.97]"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Quick Summary KPI Cards */}
          <section
            aria-label="Order Summary"
            className="mt-7 grid grid-cols-2 gap-3.5 sm:grid-cols-4 sm:gap-5"
          >
            {loadingOrders ? (
              <>
                <StatSkeleton className="rounded-3xl" />
                <StatSkeleton className="rounded-3xl" />
                <StatSkeleton className="rounded-3xl" />
                <StatSkeleton className="rounded-3xl" />
              </>
            ) : (
              <>
                <div className="glass-panel rounded-3xl p-4 sm:p-5">
                  <p className="text-xs font-semibold text-[#6E6E73]">Total Orders</p>
                  <p className="mt-2 font-sans text-2xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums sm:text-3xl">
                    {summaryStats.total}
                  </p>
                </div>
                <div className="glass-panel rounded-3xl p-4 sm:p-5">
                  <p className="text-xs font-semibold text-amber-700">Pending</p>
                  <p className="mt-2 font-sans text-2xl font-extrabold tracking-tight text-amber-700 tabular-nums sm:text-3xl">
                    {summaryStats.pending}
                  </p>
                </div>
                <div className="glass-panel rounded-3xl p-4 sm:p-5">
                  <p className="text-xs font-semibold text-[#007AFF]">In Progress</p>
                  <p className="mt-2 font-sans text-2xl font-extrabold tracking-tight text-[#007AFF] tabular-nums sm:text-3xl">
                    {summaryStats.active}
                  </p>
                </div>
                <div className="glass-panel rounded-3xl p-4 sm:p-5">
                  <p className="text-xs font-semibold text-emerald-700">Completed</p>
                  <p className="mt-2 font-sans text-2xl font-extrabold tracking-tight text-emerald-700 tabular-nums sm:text-3xl">
                    {summaryStats.completed}
                  </p>
                </div>
              </>
            )}
          </section>

          {/* Compact Frosted-Glass Search & Status Filter Toolbar */}
          <section
            aria-label="Filter Orders"
            className="glass-panel mt-6 rounded-3xl p-3.5 sm:p-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                <input
                  type="search"
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value)}
                  placeholder="Search by order code (e.g., LND-...)..."
                  aria-label="Search orders by order code"
                  className="block w-full rounded-xl border border-slate-200/85 bg-white/85 py-2.5 pr-4 pl-10 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                />
              </div>

              <div className="relative sm:w-64">
                <Filter className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as OrderStatus | '')
                  }
                  aria-label="Filter orders by status"
                  className="block w-full rounded-xl border border-slate-200/85 bg-white/85 py-2.5 pr-8 pl-10 text-sm font-medium text-[#1D1D1F] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                >
                  <option value="">All Statuses</option>
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {ORDER_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchCode('');
                    setStatusFilter('');
                  }}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200/85 bg-white/90 px-3.5 py-2.5 text-xs font-semibold text-[#3A3A3C] transition-all hover:bg-white hover:text-[#1D1D1F] active:scale-[0.97]"
                >
                  <X className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>
          </section>

          {/* Orders Content Grid */}
          <section aria-label="Orders List" className="mt-6">
            {loadingOrders ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <CardSkeleton key={idx} className="rounded-3xl" />
                ))}
              </div>
            ) : orders.length === 0 ? (
              <div className="glass-panel rounded-3xl px-6 py-16 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF] ring-1 ring-[#007AFF]/20">
                  <Shirt className="h-7 w-7" />
                </div>
                <h2 className="font-display mt-4 text-xl font-bold tracking-tight text-[#1D1D1F]">
                  No laundry orders yet
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#3A3A3C]">
                  Browse our service catalog to schedule your first door-to-door laundry pick-up or
                  walk-in drop-off with real-time stage tracking.
                </p>
                <Link
                  to="/customer/book"
                  className="btn-apple-blue mt-6 inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold active:scale-[0.97]"
                >
                  <ShoppingBag className="h-4 w-4" />
                  Book Your First Laundry Order
                </Link>
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="glass-panel rounded-3xl px-6 py-14 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-200/70 text-[#6E6E73]">
                  <Search className="h-5 w-5" />
                </div>
                <p className="font-display mt-3.5 text-base font-bold text-[#1D1D1F]">
                  No orders match your search or status filter
                </p>
                <p className="mt-1 text-xs text-[#3A3A3C]">
                  Try clearing your filters or searching with another tracking code.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchCode('');
                    setStatusFilter('');
                  }}
                  className="btn-apple-blue mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold active:scale-[0.97]"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <motion.div
                key={statusFilter || 'all'}
                variants={STAGGER_CONTAINER}
                initial="hidden"
                animate="visible"
                className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
              >
                {filteredOrders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status];
                  const paymentMeta = getPaymentDisplayMeta(order);
                  const balanceInfo = getOrderBalanceSummary(order);
                  const decodedNotes = decodeSpecialInstructions(
                    order.special_instructions,
                  );
                  const isPendingEditable =
                    order.status === 'pending' &&
                    order.payment_status === 'Unpaid';

                  return (
                    <motion.article
                      key={order.id}
                      variants={FADE_UP_ITEM}
                      whileHover={
                        prefersReducedMotion
                          ? undefined
                          : { y: -3, transition: SPRING_SNAPPY }
                      }
                      onClick={() => navigate(`/orders/${order.id}`)}
                      className="glass-panel glass-panel-dense group flex cursor-pointer flex-col justify-between rounded-3xl p-5 transition-shadow hover:shadow-[0_18px_46px_rgba(15,23,42,0.10)] sm:p-6"
                    >
                      <div>
                        {/* Card Top Row: Tracking Code + Sample Preview + Status Pill */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/orders/${order.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center rounded-xl border border-slate-200/80 bg-white/95 px-3 py-1 font-mono text-xs font-bold tracking-tight text-[#1D1D1F] shadow-2xs transition group-hover:border-[#007AFF]/35 group-hover:text-[#007AFF] active:scale-[0.97]"
                            >
                              {order.tracking_code}
                            </Link>
                            {isGuest && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-500/25 dark:text-amber-300">
                                <Eye className="h-3 w-3" />
                                Sample Preview
                              </span>
                            )}
                          </div>

                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                            />
                            {statusMeta.label}
                          </span>
                        </div>

                        {/* Fulfillment & Schedule Metadata */}
                        <div className="mt-4 grid grid-cols-1 gap-2 text-xs text-[#3A3A3C] sm:grid-cols-2">
                          <div className="flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                            {order.service_mode === 'pickup_delivery' ? (
                              <Truck className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                            ) : (
                              <Store className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                            )}
                            <span className="truncate">
                              {SERVICE_MODE_LABELS[order.service_mode]}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 text-[#3A3A3C] tabular-nums">
                            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#6E6E73]" />
                            <span className="truncate">
                              {formatShortDate(order.pickup_date)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${paymentMeta.badgeClass}`}
                            >
                              {order.payment_status === 'Partial' &&
                              balanceInfo.remainingBalance > 0
                                ? `Partial — Balance Due: ${formatPHP(balanceInfo.remainingBalance)}`
                                : order.payment_status === 'Refund Due' &&
                                    balanceInfo.refundDue > 0
                                  ? `Refund Due: ${formatPHP(balanceInfo.refundDue)}`
                                  : paymentMeta.label}
                            </span>
                            {order.weight_verified && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                <Scale className="h-2.5 w-2.5" />
                                Weight Verified
                              </span>
                            )}
                            <span className="truncate text-[#6E6E73]">
                              {PAYMENT_METHOD_LABELS[order.payment_method]}
                            </span>
                            {(order.status === 'out_for_delivery' ||
                              order.status === 'completed' ||
                              order.delivery_disputed) && (
                              order.delivery_disputed ? (
                                <Link
                                  to={`/orders/${order.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[10.5px] font-bold text-rose-700 ring-1 ring-inset ring-rose-600/25 transition hover:brightness-95"
                                >
                                  <AlertTriangle className="h-3 w-3" />
                                  Disputed — Not Received
                                </Link>
                              ) : order.delivery_confirmed_by_customer ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Receipt Confirmed
                                </span>
                              ) : (
                                <Link
                                  to={`/orders/${order.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#007AFF]/10 px-2.5 py-0.5 text-[10.5px] font-bold text-[#007AFF] ring-1 ring-inset ring-[#007AFF]/25 transition hover:bg-[#007AFF]/15"
                                >
                                  <PackageCheck className="h-3 w-3" />
                                  Confirm Receipt
                                </Link>
                              )
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 text-[#6E6E73] tabular-nums">
                            {decodedNotes.preferredTime ? (
                              <>
                                <Clock className="h-3.5 w-3.5 shrink-0 text-[#6E6E73]" />
                                <span>{formatTime24To12(decodedNotes.preferredTime)}</span>
                              </>
                            ) : (
                              <span>Placed {formatShortDate(order.created_at)}</span>
                            )}
                          </div>
                        </div>

                        {/* Address Snippet */}
                        {order.service_mode === 'pickup_delivery' &&
                          order.pickup_address && (
                            <div className="mt-3 flex items-start gap-2 rounded-2xl border border-slate-200/70 bg-white/75 px-3 py-2 text-xs text-[#3A3A3C]">
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                              <span className="line-clamp-2 break-words">
                                {order.pickup_address}
                              </span>
                            </div>
                          )}

                        {/* Care Notes */}
                        {decodedNotes.careNotes && (
                          <p className="mt-2.5 line-clamp-1 break-words text-xs italic text-[#6E6E73]">
                            Note: {decodedNotes.careNotes}
                          </p>
                        )}

                        {/* Item Count & Service Preview */}
                        {order.items.length > 0 && (
                          <div className="mt-3.5 rounded-2xl border border-slate-200/70 bg-white/70 px-3.5 py-2.5">
                            <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                              <span>Services</span>
                              <span className="rounded-full bg-[#007AFF]/10 px-2 py-0.5 font-sans text-[10px] font-bold text-[#007AFF] tabular-nums">
                                {order.items.length}{' '}
                                {order.items.length === 1 ? 'item' : 'items'}
                              </span>
                            </div>
                            <ul className="divide-y divide-slate-200/55 text-xs">
                              {order.items.slice(0, 3).map((item) => (
                                <li
                                  key={item.id}
                                  className="flex items-center justify-between gap-2 py-1.5"
                                >
                                  <span className="min-w-0 truncate font-medium text-[#1D1D1F]">
                                    {item.serviceName}{' '}
                                    <span className="text-[#6E6E73] tabular-nums">
                                      &times; {formatKg(item.quantity)}
                                    </span>
                                  </span>
                                  <span className="shrink-0 font-sans font-semibold tracking-tight text-[#1D1D1F] tabular-nums">
                                    {formatPHP(item.subtotal)}
                                  </span>
                                </li>
                              ))}
                              {order.items.length > 3 && (
                                <li className="pt-1.5 text-[11px] font-medium text-[#007AFF]">
                                  +{order.items.length - 3} more{' '}
                                  {order.items.length - 3 === 1 ? 'service' : 'services'}
                                </li>
                              )}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* Footer: Total + Action Buttons */}
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4">
                        <div>
                          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                            Total
                          </span>
                          <span className="font-sans text-lg font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
                            {formatPHP(order.total_amount)}
                          </span>
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link
                            to={`/orders/${order.id}`}
                            className="btn-apple-blue inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold active:scale-[0.97]"
                          >
                            <Navigation className="h-3.5 w-3.5" />
                            View Tracker
                          </Link>

                          {isPendingEditable && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(order)}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-2 text-xs font-semibold text-[#1D1D1F] shadow-2xs transition-all hover:bg-white active:scale-[0.97]"
                              >
                                <Pencil className="h-3.5 w-3.5 text-[#007AFF]" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setCancellingOrder(order)}
                                className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-white/95 px-3 py-2 text-xs font-semibold text-rose-600 shadow-2xs transition-all hover:bg-rose-50 active:scale-[0.97]"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancel
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </motion.div>
            )}
          </section>
        </main>
      </PageTransition>

      {/* Edit Pending Order Modal */}
      <EditOrderModal
        open={Boolean(editingOrder)}
        order={editingOrder}
        defaultAddress={profile?.default_address}
        saving={savingEdit}
        serverError={editModalError}
        onSubmit={handleSaveEditedOrder}
        onClose={() => {
          if (!savingEdit) setEditingOrder(null);
        }}
      />

      {/* Cancel Order Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(cancellingOrder)}
        title="Cancel Laundry Order?"
        description={
          cancellingOrder
            ? `Are you sure you want to cancel order ${cancellingOrder.tracking_code} (${formatPHP(cancellingOrder.total_amount)})? Once cancelled, this order cannot be reopened.`
            : ''
        }
        confirmLabel="Yes, Cancel Order"
        cancelLabel="Keep Order"
        loading={cancellingLoading}
        onConfirm={() => void handleConfirmCancelOrder()}
        onCancel={() => {
          if (!cancellingLoading) setCancellingOrder(null);
        }}
      />

      {/* Guest Mode Auth Prompt Modal */}
      <GuestPromptModal
        open={guestModalOpen}
        actionLabel={guestActionLabel}
        onClose={() => setGuestModalOpen(false)}
      />
    </div>
  );
}
