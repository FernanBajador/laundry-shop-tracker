import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Eye,
  Filter,
  Loader2,
  MapPin,
  Phone,
  Receipt,
  RefreshCw,
  Search,
  Settings2,
  Store,
  Trash2,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import ConfirmDialog from '../components/ConfirmDialog';
import ManageOrderModal, {
  type AdminOrderLineItem,
  type AdminOrderRecord,
  type ManageOrderSubmitPayload,
} from '../components/admin/ManageOrderModal';
import PageTransition from '../components/ui/PageTransition';
import ReceiptViewerModal from '../components/ui/ReceiptViewerModal';
import { CardSkeleton, TableRowSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/ToastProvider';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  ORDER_STATUSES,
  type OrderStatus,
  type PaymentStatus,
  type ServiceMode,
  type UnitType,
} from '../types/database';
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
  getPaymentDisplayMeta,
} from '../utils/orders';

function parseInitialStatusParam(raw: string | null): OrderStatus | '' {
  if (!raw) return '';
  return ORDER_STATUSES.includes(raw as OrderStatus)
    ? (raw as OrderStatus)
    : '';
}

function parseInitialPaymentParam(raw: string | null): PaymentStatus | '' {
  if (raw === 'paid' || raw === 'unpaid') return raw;
  return '';
}

function parseInitialModeParam(raw: string | null): ServiceMode | '' {
  if (raw === 'pickup_delivery' || raw === 'walk_in') return raw;
  return '';
}

export default function AdminOrdersPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters & Live Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>(() =>
    parseInitialStatusParam(searchParams.get('status')),
  );
  const [modeFilter, setModeFilter] = useState<ServiceMode | ''>(() =>
    parseInitialModeParam(searchParams.get('mode')),
  );
  const [paymentFilter, setPaymentFilter] = useState<PaymentStatus | ''>(() =>
    parseInitialPaymentParam(searchParams.get('payment')),
  );

  // Inline mutation states
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [updatingPaymentId, setUpdatingPaymentId] = useState<string | null>(
    null,
  );

  // Delete ConfirmDialog state
  const [deletingOrder, setDeletingOrder] = useState<AdminOrderRecord | null>(
    null,
  );
  const [deletingOrderLoading, setDeletingOrderLoading] = useState(false);

  // Manage Order Modal State
  const [managingOrder, setManagingOrder] = useState<AdminOrderRecord | null>(
    null,
  );
  const [savingOrder, setSavingOrder] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // GCash Receipt Viewer Modal State
  const [viewingReceiptOrder, setViewingReceiptOrder] =
    useState<AdminOrderRecord | null>(null);
  const [approvingReceipt, setApprovingReceipt] = useState(false);

  const fetchAllOrders = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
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
        .order('created_at', { ascending: false });

      if (error) {
        toast.error('Failed to Load Order Queue', error.message);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const mapped: AdminOrderRecord[] = (data ?? []).map((row) => {
        const profileRel = row.profiles as unknown as
          | { id: string; full_name: string; phone: string | null }
          | Array<{ id: string; full_name: string; phone: string | null }>
          | null;
        const profileObj = Array.isArray(profileRel)
          ? profileRel[0]
          : profileRel;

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

        const items: AdminOrderLineItem[] = rawItems.map((item) => {
          const svcObj = Array.isArray(item.services)
            ? item.services[0]
            : item.services;
          return {
            id: item.id,
            service_id: item.service_id,
            serviceName: svcObj?.name ?? 'Laundry Service',
            unitType: svcObj?.unit_type ?? null,
            quantity: Number(item.quantity),
            unit_price: Number(item.unit_price),
            subtotal: Number(item.subtotal),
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
          payment_status: row.payment_status,
          payment_receipt_url: row.payment_receipt_url ?? null,
          payment_reference: row.payment_reference ?? null,
          total_amount: Number(row.total_amount),
          estimated_delivery_at: row.estimated_delivery_at,
          assigned_rider: row.assigned_rider,
          special_instructions: row.special_instructions,
          created_at: row.created_at,
          customerName: profileObj?.full_name ?? 'Unknown Customer',
          customerPhone: profileObj?.phone ?? null,
          items,
        };
      });

      setOrders(mapped);
      setLoading(false);
      setRefreshing(false);
    },
    [toast],
  );

  useEffect(() => {
    void fetchAllOrders(false);
  }, [fetchAllOrders]);

  // Live filtered orders (order code, customer name, phone, notes)
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesQuery =
        !q ||
        order.tracking_code.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        (order.customerPhone?.toLowerCase().includes(q) ?? false) ||
        (order.special_instructions?.toLowerCase().includes(q) ?? false);
      const matchesStatus = !statusFilter || order.status === statusFilter;
      const matchesMode = !modeFilter || order.service_mode === modeFilter;
      const matchesPayment =
        !paymentFilter || order.payment_status === paymentFilter;
      return matchesQuery && matchesStatus && matchesMode && matchesPayment;
    });
  }, [orders, searchQuery, statusFilter, modeFilter, paymentFilter]);

  // Status counts for quick-filter pills
  const statusCounts = useMemo(() => {
    const counts: Record<OrderStatus, number> = {
      pending: 0,
      picked_up: 0,
      washing: 0,
      drying: 0,
      folding: 0,
      out_for_delivery: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const o of orders) {
      counts[o.status] += 1;
    }
    return counts;
  }, [orders]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('');
    setModeFilter('');
    setPaymentFilter('');
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  };

  const openManageModal = (order: AdminOrderRecord) => {
    setManagingOrder(order);
    setModalError(null);
  };

  // Inline Status Update (triggers trg_log_order_status_change audit log in DB)
  const handleInlineStatusChange = async (
    order: AdminOrderRecord,
    nextStatus: OrderStatus,
  ) => {
    if (nextStatus === order.status) return;
    setUpdatingStatusId(order.id);

    const { error } = await supabase
      .from('orders')
      .update({ status: nextStatus })
      .eq('id', order.id);

    setUpdatingStatusId(null);

    if (error) {
      toast.error(
        `Status Update Failed (${order.tracking_code})`,
        error.message,
      );
      return;
    }

    setOrders((prev) =>
      prev.map((item) =>
        item.id === order.id ? { ...item, status: nextStatus } : item,
      ),
    );
    toast.success(
      `Order ${order.tracking_code} Updated`,
      `Status changed to "${ORDER_STATUS_META[nextStatus].label}" and logged to timeline.`,
    );
  };

  // Inline Payment Status Toggle
  const handleInlinePaymentToggle = async (order: AdminOrderRecord) => {
    const nextPayment: PaymentStatus =
      order.payment_status === 'paid' ? 'unpaid' : 'paid';
    setUpdatingPaymentId(order.id);

    const { error } = await supabase
      .from('orders')
      .update({ payment_status: nextPayment })
      .eq('id', order.id);

    setUpdatingPaymentId(null);

    if (error) {
      toast.error(
        `Payment Update Failed (${order.tracking_code})`,
        error.message,
      );
      return;
    }

    setOrders((prev) =>
      prev.map((item) =>
        item.id === order.id ? { ...item, payment_status: nextPayment } : item,
      ),
    );
    toast.success(
      `Payment ${nextPayment === 'paid' ? 'Marked Paid' : 'Marked Unpaid'}`,
      `Order ${order.tracking_code} is now ${PAYMENT_STATUS_META[nextPayment].label}.`,
    );
  };

  // One-Click GCash Receipt Approval from ReceiptViewerModal
  const handleApproveReceiptPayment = async () => {
    if (!viewingReceiptOrder) return;
    const target = viewingReceiptOrder;
    setApprovingReceipt(true);

    const { error } = await supabase
      .from('orders')
      .update({ payment_status: 'paid' })
      .eq('id', target.id);

    setApprovingReceipt(false);

    if (error) {
      toast.error(
        `Approval Failed (${target.tracking_code})`,
        error.message,
      );
      return;
    }

    setOrders((prev) =>
      prev.map((item) =>
        item.id === target.id ? { ...item, payment_status: 'paid' } : item,
      ),
    );
    setViewingReceiptOrder(null);
    toast.success(
      'Payment Approved',
      'GCash payment approved and marked as Paid',
    );
  };

  // Confirm Delete Order (cascades order_items, order_status_logs, order_reviews)
  const handleConfirmDeleteOrder = async () => {
    if (!deletingOrder) return;
    const target = deletingOrder;
    setDeletingOrderLoading(true);

    const { error } = await supabase
      .from('orders')
      .delete()
      .eq('id', target.id);

    setDeletingOrderLoading(false);
    setDeletingOrder(null);

    if (error) {
      toast.error(
        `Failed to Delete ${target.tracking_code}`,
        error.message,
      );
      return;
    }

    setOrders((prev) => prev.filter((item) => item.id !== target.id));
    toast.success(
      'Order Deleted',
      `Order ${target.tracking_code} (${target.customerName}) has been removed.`,
    );
  };

  // Save updates from ManageOrderModal
  const handleSaveOrderUpdates = async (payload: ManageOrderSubmitPayload) => {
    if (!managingOrder) return;
    setSavingOrder(true);
    setModalError(null);

    // 1. Update any adjusted order_items quantities in parallel
    const changedItems = payload.updatedItems.filter((item) => item.changed);
    if (changedItems.length > 0) {
      const itemUpdateResults = await Promise.all(
        changedItems.map((item) =>
          supabase
            .from('order_items')
            .update({ quantity: item.quantity })
            .eq('id', item.id),
        ),
      );

      const failedItem = itemUpdateResults.find((res) => res.error);
      if (failedItem?.error) {
        setSavingOrder(false);
        setModalError(
          `Failed to update item quantities: ${failedItem.error.message}`,
        );
        toast.error('Quantity Update Failed', failedItem.error.message);
        return;
      }
    }

    // 2. Update parent public.orders row (trg_log_order_status_change fires if status changed)
    const { error: orderError } = await supabase
      .from('orders')
      .update({
        status: payload.status,
        assigned_rider: payload.assigned_rider,
        estimated_delivery_at: payload.estimated_delivery_at,
        payment_status: payload.payment_status,
        total_amount: payload.total_amount,
      })
      .eq('id', payload.orderId);

    if (orderError) {
      setSavingOrder(false);
      setModalError(`Failed to update order: ${orderError.message}`);
      toast.error('Order Update Failed', orderError.message);
      return;
    }

    // 3. If Admin included a custom remark/note, insert a timestamped entry into order_status_logs
    let noteWarning: string | null = null;
    if (payload.statusNote && user) {
      const { error: logError } = await supabase
        .from('order_status_logs')
        .insert({
          order_id: payload.orderId,
          status: payload.status,
          updated_by: user.id,
          location_note: 'Shop Staff Remark',
          notes: payload.statusNote,
        });

      if (logError) {
        noteWarning = logError.message;
      }
    }

    const code = managingOrder.tracking_code;
    const statusChanged = payload.status !== payload.previousStatus;

    setSavingOrder(false);
    setManagingOrder(null);

    if (noteWarning) {
      toast.error(
        `Order ${code} Saved (Remark Warning)`,
        `Order updated, but failed to append staff remark: ${noteWarning}`,
      );
    } else if (statusChanged) {
      toast.success(
        `Order ${code} Updated`,
        `Moved to "${ORDER_STATUS_META[payload.status].label}" and logged status change.`,
      );
    } else {
      toast.success(
        `Order ${code} Saved`,
        `Updated details saved (${formatPHP(payload.total_amount)}).`,
      );
    }

    await fetchAllOrders(true);
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilter || modeFilter || paymentFilter,
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-transparent pb-16 text-[#1D1D1F]">
      <Navbar />

      <PageTransition>
        <main className="mx-auto w-[calc(100%-32px)] max-w-[1600px] pt-8 sm:pt-10 lg:w-[92%]">
          {/* Page Header */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F]">
                <ClipboardList className="h-3.5 w-3.5 text-[#007AFF]" />
                Admin Operations
              </span>
              <h1 className="font-display mt-3 text-3xl font-extrabold tracking-[-0.03em] text-[#1D1D1F] sm:text-4xl">
                Order Queue Management
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#3A3A3C] sm:text-[15px]">
                Advance laundry stages inline, assign riders, set ETAs, weigh
                garment loads, and reconcile payments in real time.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <span className="glass-pill inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 font-sans text-xs font-bold text-[#1D1D1F] tabular-nums">
                {filteredOrders.length}
                <span className="font-sans font-medium text-[#6E6E73]">
                  {filteredOrders.length === 1 ? 'order' : 'orders'}
                </span>
              </span>

              <button
                type="button"
                onClick={() => void fetchAllOrders(true)}
                disabled={loading || refreshing}
                className="glass-pill inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-4 w-4 text-[#007AFF] ${
                    loading || refreshing ? 'animate-spin' : ''
                  }`}
                />
                Refresh Queue
              </button>
            </div>
          </div>

          {/* Frosted-Glass Filter Toolbar */}
          <section
            aria-label="Filter Order Queue"
            className="glass-panel mt-7 rounded-3xl p-4 sm:p-5"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
              <div className="relative sm:col-span-2 lg:col-span-4">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search code, customer, phone, or notes..."
                  aria-label="Search by order code, customer name, phone, or notes"
                  className="block w-full rounded-xl border border-slate-200/85 bg-white/85 py-2.5 pr-3.5 pl-10 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none"
                />
              </div>

              <div className="relative lg:col-span-3">
                <Filter className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as OrderStatus | '')
                  }
                  aria-label="Filter by order status"
                  className="block w-full rounded-xl border border-slate-200/85 bg-white/85 py-2.5 pr-7 pl-10 text-sm font-medium text-[#1D1D1F] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none"
                >
                  <option value="">All Statuses</option>
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {ORDER_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative lg:col-span-2">
                <select
                  value={modeFilter}
                  onChange={(e) =>
                    setModeFilter(e.target.value as ServiceMode | '')
                  }
                  aria-label="Filter by fulfillment type"
                  className="block w-full rounded-xl border border-slate-200/85 bg-white/85 px-3 py-2.5 text-sm font-medium text-[#1D1D1F] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none"
                >
                  <option value="">All Fulfillment</option>
                  <option value="pickup_delivery">Pick-Up &amp; Delivery</option>
                  <option value="walk_in">Walk-In Drop-Off</option>
                </select>
              </div>

              <div className="relative lg:col-span-2">
                <select
                  value={paymentFilter}
                  onChange={(e) =>
                    setPaymentFilter(e.target.value as PaymentStatus | '')
                  }
                  aria-label="Filter by payment status"
                  className="block w-full rounded-xl border border-slate-200/85 bg-white/85 px-3 py-2.5 text-sm font-medium text-[#1D1D1F] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none"
                >
                  <option value="">All Payments</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="paid">Paid</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 lg:col-span-1">
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-slate-200/85 bg-white/95 px-3 py-2.5 text-xs font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97]"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reset
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void fetchAllOrders(true)}
                    disabled={loading || refreshing}
                    title="Refresh order queue"
                    aria-label="Refresh order queue"
                    className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-slate-200/85 bg-white/85 text-[#007AFF] transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${
                        loading || refreshing ? 'animate-spin' : ''
                      }`}
                    />
                  </button>
                )}
              </div>
            </div>

            {/* Quick Status Filter Pills */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/60 pt-3">
              <button
                type="button"
                onClick={() => setStatusFilter('')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all active:scale-[0.97] ${
                  statusFilter === ''
                    ? 'bg-[#007AFF] text-white shadow-[0_4px_12px_rgba(0,122,255,0.28)]'
                    : 'bg-white/80 text-[#3A3A3C] ring-1 ring-slate-200/80 hover:bg-white hover:text-[#1D1D1F]'
                }`}
              >
                All
                <span
                  className={`font-sans text-[11px] tabular-nums ${
                    statusFilter === '' ? 'text-white/90' : 'text-[#6E6E73]'
                  }`}
                >
                  {orders.length}
                </span>
              </button>

              {ORDER_STATUSES.map((st) => {
                const active = statusFilter === st;
                const meta = ORDER_STATUS_META[st];
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(active ? '' : st)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all active:scale-[0.97] ${
                      active
                        ? 'bg-[#007AFF] text-white shadow-[0_4px_12px_rgba(0,122,255,0.28)]'
                        : 'bg-white/80 text-[#3A3A3C] ring-1 ring-slate-200/80 hover:bg-white hover:text-[#1D1D1F]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        active ? 'bg-white' : meta.dotClass
                      }`}
                    />
                    {meta.label}
                    <span
                      className={`font-sans text-[11px] tabular-nums ${
                        active ? 'text-white/90' : 'text-[#6E6E73]'
                      }`}
                    >
                      {statusCounts[st]}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Orders Display */}
          <section aria-label="Order Queue List" className="mt-6">
            {loading ? (
              <>
                {/* Desktop Loading Skeleton Table */}
                <div className="glass-panel hidden overflow-hidden rounded-3xl lg:block">
                  <div className="border-b border-slate-200/70 bg-white/55 px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Loading laundry order queue...
                  </div>
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <TableRowSkeleton key={idx} columns={7} />
                  ))}
                </div>

                {/* Mobile Loading Skeleton Cards */}
                <div className="space-y-4 lg:hidden">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <CardSkeleton key={idx} className="rounded-3xl" />
                  ))}
                </div>
              </>
            ) : orders.length === 0 ? (
              <div className="glass-panel rounded-3xl px-6 py-16 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF]">
                  <ClipboardList className="h-7 w-7" />
                </div>
                <h2 className="font-display mt-4 text-lg font-bold text-[#1D1D1F]">
                  No orders in the queue yet
                </h2>
                <p className="mt-1.5 text-sm text-[#6E6E73]">
                  Customer bookings will appear here automatically as soon as
                  they are placed.
                </p>
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="glass-panel rounded-3xl px-6 py-14 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-200/70 text-[#6E6E73]">
                  <Search className="h-5 w-5" />
                </div>
                <p className="font-display mt-3.5 text-base font-bold text-[#1D1D1F]">
                  No orders match your current search or filters
                </p>
                <p className="mt-1 text-xs text-[#6E6E73]">
                  Try clearing your active filters or searching with another
                  order code or customer name.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="btn-apple-blue mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold active:scale-[0.97]"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <>
                {/* Desktop Table (lg+, zero horizontal overflow) */}
                <div className="glass-panel glass-panel-dense hidden overflow-hidden rounded-3xl lg:block">
                  <div className="overflow-x-auto">
                  <table className="w-full table-auto divide-y divide-slate-200/70 text-left text-sm">
                    <thead className="bg-white/55 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                      <tr>
                        <th scope="col" className="px-3 py-4 xl:px-5">
                          Order Code
                        </th>
                        <th scope="col" className="px-3 py-4 xl:px-5">
                          Customer
                        </th>
                        <th scope="col" className="px-3 py-4 xl:px-5">
                          Fulfillment &amp; Rider
                        </th>
                        <th scope="col" className="px-3 py-4 xl:px-5">
                          Status
                        </th>
                        <th scope="col" className="px-3 py-4 xl:px-5">
                          Payment
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-4 text-right xl:px-5"
                        >
                          Total (₱)
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-4 text-right xl:px-5"
                        >
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 bg-white/40">
                      {filteredOrders.map((order) => {
                        const statusMeta = ORDER_STATUS_META[order.status];
                        const paymentMeta = getPaymentDisplayMeta(order);
                        const decodedNotes = decodeSpecialInstructions(
                          order.special_instructions,
                        );
                        const isStatusBusy = updatingStatusId === order.id;
                        const isPaymentBusy = updatingPaymentId === order.id;

                        return (
                          <tr
                            key={order.id}
                            className="align-top transition hover:bg-white/80"
                          >
                            {/* Order Code */}
                            <td className="px-3 py-4 whitespace-nowrap xl:px-5">
                              <Link
                                to={`/orders/${order.id}`}
                                className="inline-block rounded-xl border border-slate-200/85 bg-white px-2.5 py-1 font-mono text-xs font-bold text-[#1D1D1F] shadow-2xs transition hover:border-[#007AFF]/40 hover:text-[#007AFF] active:scale-[0.97]"
                              >
                                {order.tracking_code}
                              </Link>
                              <p className="mt-1.5 font-sans text-[11px] text-[#6E6E73] tabular-nums">
                                {formatShortDate(order.created_at)}
                              </p>
                              <p className="text-[11px] font-medium text-[#6E6E73] tabular-nums">
                                {order.items.length}{' '}
                                {order.items.length === 1 ? 'item' : 'items'}
                              </p>
                            </td>

                            {/* Customer */}
                            <td className="max-w-[140px] px-3 py-4 xl:max-w-[210px] xl:px-5">
                              <p className="truncate text-sm font-bold text-[#1D1D1F]">
                                {order.customerName}
                              </p>
                              {order.customerPhone && (
                                <p className="mt-0.5 flex items-center gap-1 font-sans text-[11px] text-[#6E6E73] tabular-nums">
                                  <Phone className="h-3 w-3 shrink-0" />
                                  <span className="truncate">
                                    {order.customerPhone}
                                  </span>
                                </p>
                              )}
                              <p className="mt-1 flex items-center gap-1 text-[11px] text-[#6E6E73]">
                                <Calendar className="h-3 w-3 shrink-0" />
                                <span className="truncate font-sans tabular-nums">
                                  {formatShortDate(order.pickup_date)}
                                  {decodedNotes.preferredTime
                                    ? ` · ${formatTime24To12(decodedNotes.preferredTime)}`
                                    : ''}
                                </span>
                              </p>
                            </td>

                            {/* Fulfillment & Rider */}
                            <td className="max-w-[135px] px-3 py-4 xl:max-w-[220px] xl:px-5">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                                {order.service_mode === 'pickup_delivery' ? (
                                  <Truck className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                                ) : (
                                  <Store className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                                )}
                                <span className="truncate">
                                  {SERVICE_MODE_LABELS[order.service_mode]}
                                </span>
                              </div>
                              {order.assigned_rider?.trim() ? (
                                <p className="mt-1 truncate text-xs text-[#3A3A3C]">
                                  Rider: {order.assigned_rider}
                                </p>
                              ) : (
                                <p className="mt-1 text-xs font-medium text-amber-700">
                                  Unassigned rider
                                </p>
                              )}
                              {order.estimated_delivery_at && (
                                <p className="mt-0.5 flex items-center gap-1 font-sans text-[11px] text-[#6E6E73] tabular-nums">
                                  <Clock className="h-3 w-3 shrink-0" />
                                  <span className="truncate">
                                    {formatDateTime(
                                      order.estimated_delivery_at,
                                    )}
                                  </span>
                                </p>
                              )}
                            </td>

                            {/* Inline Status Update Control */}
                            <td className="px-3 py-4 whitespace-nowrap xl:px-5">
                              <div className="relative inline-flex items-center">
                                <span
                                  className={`pointer-events-none absolute left-2.5 h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                                />
                                <select
                                  aria-label={`Update status for ${order.tracking_code}`}
                                  disabled={isStatusBusy}
                                  value={order.status}
                                  onChange={(e) =>
                                    void handleInlineStatusChange(
                                      order,
                                      e.target.value as OrderStatus,
                                    )
                                  }
                                  className={`max-w-[138px] cursor-pointer appearance-none truncate rounded-full py-1.5 pr-7 pl-6 text-xs font-semibold transition focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 xl:max-w-none ${statusMeta.badgeClass}`}
                                >
                                  {ORDER_STATUSES.map((st) => (
                                    <option
                                      key={st}
                                      value={st}
                                      className="bg-white text-[#1D1D1F]"
                                    >
                                      {ORDER_STATUS_META[st].label}
                                    </option>
                                  ))}
                                </select>
                                {isStatusBusy ? (
                                  <Loader2 className="pointer-events-none absolute right-2 h-3 w-3 animate-spin" />
                                ) : (
                                  <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 opacity-70" />
                                )}
                              </div>
                            </td>

                            {/* Inline Payment Status Toggle & Receipt Review */}
                            <td className="max-w-[165px] px-3 py-4 xl:max-w-none xl:px-5">
                              <div className="flex flex-col items-start gap-1.5">
                                <button
                                  type="button"
                                  disabled={isPaymentBusy}
                                  onClick={() =>
                                    void handleInlinePaymentToggle(order)
                                  }
                                  title={`Click to mark as ${order.payment_status === 'paid' ? 'Unpaid' : 'Paid'}`}
                                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-all hover:brightness-95 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 ${paymentMeta.badgeClass}`}
                                >
                                  {isPaymentBusy ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : order.payment_status === 'paid' ? (
                                    <CheckCircle2 className="h-3 w-3" />
                                  ) : null}
                                  {paymentMeta.label}
                                </button>
                                <p className="truncate text-[11px] text-[#6E6E73]">
                                  {PAYMENT_METHOD_LABELS[order.payment_method]}
                                </p>
                                {order.payment_receipt_url && (
                                  <button
                                    type="button"
                                    onClick={() => setViewingReceiptOrder(order)}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#007AFF]/25 bg-[#007AFF]/[0.08] px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#007AFF] transition-all hover:bg-[#007AFF]/15 active:scale-[0.97]"
                                  >
                                    <Receipt className="h-3 w-3" />
                                    View Receipt
                                  </button>
                                )}
                              </div>
                            </td>

                            {/* Total */}
                            <td className="px-3 py-4 text-right font-sans text-sm font-extrabold tracking-tight whitespace-nowrap text-[#1D1D1F] tabular-nums xl:px-5">
                              {formatPHP(order.total_amount)}
                            </td>

                            {/* Actions */}
                            <td className="px-3 py-4 text-right whitespace-nowrap xl:px-5">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openManageModal(order)}
                                  title="Manage order details"
                                  className="btn-apple-blue inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold active:scale-[0.97] xl:px-3"
                                >
                                  <Settings2 className="h-3.5 w-3.5" />
                                  <span className="hidden xl:inline">
                                    Manage
                                  </span>
                                </button>
                                <Link
                                  to={`/orders/${order.id}`}
                                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97]"
                                >
                                  <Eye className="h-3.5 w-3.5 text-[#007AFF]" />
                                  <span>View</span>
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => setDeletingOrder(order)}
                                  aria-label={`Delete order ${order.tracking_code}`}
                                  title={`Delete order ${order.tracking_code}`}
                                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-white/95 px-2 py-1.5 text-xs font-semibold text-rose-600 transition-all hover:bg-rose-50 active:scale-[0.97] xl:px-2.5"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span className="hidden 2xl:inline">
                                    Delete
                                  </span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                </div>

                {/* Mobile & Tablet Stacked Cards (< lg, 375px-safe zero overflow) */}
                <div className="space-y-4 lg:hidden">
                  {filteredOrders.map((order) => {
                    const statusMeta = ORDER_STATUS_META[order.status];
                    const paymentMeta = getPaymentDisplayMeta(order);
                    const decodedNotes = decodeSpecialInstructions(
                      order.special_instructions,
                    );
                    const isStatusBusy = updatingStatusId === order.id;
                    const isPaymentBusy = updatingPaymentId === order.id;

                    return (
                      <article
                        key={order.id}
                        className="glass-panel glass-panel-dense rounded-3xl p-5"
                      >
                        {/* Top Row: Code + Inline Status Select */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link
                            to={`/orders/${order.id}`}
                            className="rounded-xl border border-slate-200/85 bg-white px-2.5 py-1 font-mono text-xs font-bold text-[#1D1D1F] shadow-2xs transition hover:border-[#007AFF]/40 hover:text-[#007AFF] active:scale-[0.97]"
                          >
                            {order.tracking_code}
                          </Link>

                          <div className="relative inline-flex items-center">
                            <span
                              className={`pointer-events-none absolute left-2.5 h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                            />
                            <select
                              aria-label={`Update status for ${order.tracking_code}`}
                              disabled={isStatusBusy}
                              value={order.status}
                              onChange={(e) =>
                                void handleInlineStatusChange(
                                  order,
                                  e.target.value as OrderStatus,
                                )
                              }
                              className={`cursor-pointer appearance-none rounded-full py-1 pr-7 pl-6 text-xs font-semibold transition focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none disabled:opacity-60 ${statusMeta.badgeClass}`}
                            >
                              {ORDER_STATUSES.map((st) => (
                                <option
                                  key={st}
                                  value={st}
                                  className="bg-white text-[#1D1D1F]"
                                >
                                  {ORDER_STATUS_META[st].label}
                                </option>
                              ))}
                            </select>
                            {isStatusBusy ? (
                              <Loader2 className="pointer-events-none absolute right-2 h-3 w-3 animate-spin" />
                            ) : (
                              <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 opacity-70" />
                            )}
                          </div>
                        </div>

                        {/* Customer & Fulfillment */}
                        <div className="mt-3.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[#1D1D1F]">
                            <UserIcon className="h-3.5 w-3.5 shrink-0 text-[#6E6E73]" />
                            <span className="truncate font-bold">
                              {order.customerName}
                            </span>
                            {order.customerPhone && (
                              <span className="shrink-0 font-sans text-[11px] text-[#6E6E73] tabular-nums">
                                &middot; {order.customerPhone}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 text-[#3A3A3C]">
                            {order.service_mode === 'pickup_delivery' ? (
                              <Truck className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                            ) : (
                              <Store className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                            )}
                            <span className="font-semibold">
                              {SERVICE_MODE_LABELS[order.service_mode]}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 font-sans text-[11px] text-[#6E6E73] tabular-nums">
                            <Calendar className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {formatShortDate(order.pickup_date)}
                              {decodedNotes.preferredTime
                                ? ` · ${formatTime24To12(decodedNotes.preferredTime)}`
                                : ''}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isPaymentBusy}
                              onClick={() =>
                                void handleInlinePaymentToggle(order)
                              }
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-all active:scale-[0.97] disabled:opacity-60 ${paymentMeta.badgeClass}`}
                            >
                              {isPaymentBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : order.payment_status === 'paid' ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : null}
                              {paymentMeta.label}
                            </button>
                            <span className="text-[#6E6E73]">
                              &middot;{' '}
                              {PAYMENT_METHOD_LABELS[order.payment_method]}
                            </span>
                            {order.payment_receipt_url && (
                              <button
                                type="button"
                                onClick={() => setViewingReceiptOrder(order)}
                                className="inline-flex items-center gap-1 rounded-full border border-[#007AFF]/25 bg-[#007AFF]/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-[#007AFF] transition-all hover:bg-[#007AFF]/15 active:scale-[0.97]"
                              >
                                <Receipt className="h-3 w-3" />
                                View Receipt
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Address & Rider Info */}
                        {order.service_mode === 'pickup_delivery' &&
                          order.pickup_address && (
                            <div className="mt-3 flex items-start gap-2 rounded-2xl border border-slate-200/70 bg-white/80 px-3 py-2 text-xs text-[#3A3A3C]">
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                              <span className="break-words">
                                {order.pickup_address}
                              </span>
                            </div>
                          )}

                        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#3A3A3C]">
                          <span>
                            <strong className="font-semibold text-[#1D1D1F]">
                              Rider:
                            </strong>{' '}
                            {order.assigned_rider?.trim() ||
                              'Pending assignment'}
                          </span>
                          {order.estimated_delivery_at && (
                            <span className="font-sans text-[11px] text-[#6E6E73] tabular-nums">
                              <strong className="font-sans font-semibold text-[#1D1D1F]">
                                ETA:
                              </strong>{' '}
                              {formatDateTime(order.estimated_delivery_at)}
                            </span>
                          )}
                        </div>

                        {/* Items Preview */}
                        {order.items.length > 0 && (
                          <ul className="mt-3 divide-y divide-slate-200/60 rounded-2xl border border-slate-200/75 bg-white/75 px-3.5 py-1.5 text-xs">
                            {order.items.map((item) => (
                              <li
                                key={item.id}
                                className="flex items-center justify-between gap-2 py-1.5"
                              >
                                <span className="min-w-0 truncate font-medium text-[#1D1D1F]">
                                  {item.serviceName}{' '}
                                  <span className="text-[#6E6E73] tabular-nums">
                                    &times; {item.quantity}{' '}
                                    {item.unitType
                                      ? UNIT_TYPE_LABELS[item.unitType].short
                                      : ''}
                                  </span>
                                </span>
                                <span className="shrink-0 font-sans font-semibold tracking-tight text-[#1D1D1F] tabular-nums">
                                  {formatPHP(item.subtotal)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {/* Footer: Total + Actions */}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3.5">
                          <div>
                            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                              Total
                            </span>
                            <span className="font-sans text-base font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
                              {formatPHP(order.total_amount)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openManageModal(order)}
                              className="btn-apple-blue inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold active:scale-[0.97]"
                            >
                              <Settings2 className="h-3.5 w-3.5" />
                              Manage
                            </button>
                            <Link
                              to={`/orders/${order.id}`}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97]"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#007AFF]" />
                              View
                            </Link>
                            <button
                              type="button"
                              onClick={() => setDeletingOrder(order)}
                              aria-label={`Delete order ${order.tracking_code}`}
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition-all hover:bg-rose-50 active:scale-[0.97]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </main>
      </PageTransition>

      {/* Manage Order Modal */}
      <ManageOrderModal
        open={Boolean(managingOrder)}
        order={managingOrder}
        saving={savingOrder}
        serverError={modalError}
        onSubmit={handleSaveOrderUpdates}
        onClose={() => {
          if (!savingOrder) setManagingOrder(null);
        }}
      />

      {/* GCash Receipt Viewer Modal */}
      <ReceiptViewerModal
        open={Boolean(viewingReceiptOrder)}
        receiptPath={viewingReceiptOrder?.payment_receipt_url}
        orderCode={viewingReceiptOrder?.tracking_code ?? ''}
        amount={viewingReceiptOrder?.total_amount ?? 0}
        referenceNumber={viewingReceiptOrder?.payment_reference}
        paymentStatus={viewingReceiptOrder?.payment_status ?? 'unpaid'}
        approving={approvingReceipt}
        onApprovePayment={handleApproveReceiptPayment}
        onClose={() => {
          if (!approvingReceipt) setViewingReceiptOrder(null);
        }}
      />

      {/* Delete Order Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deletingOrder)}
        title="Delete Laundry Order?"
        description={
          deletingOrder
            ? `Are you sure you want to permanently delete order ${deletingOrder.tracking_code} for ${deletingOrder.customerName} (${formatPHP(deletingOrder.total_amount)})? This will also remove its line items, status timeline logs, and review.`
            : ''
        }
        confirmLabel="Delete Order"
        loading={deletingOrderLoading}
        onConfirm={() => void handleConfirmDeleteOrder()}
        onCancel={() => setDeletingOrder(null)}
      />
    </div>
  );
}
