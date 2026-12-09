import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Filter,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  Settings2,
  Store,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import ManageOrderModal, {
  type AdminOrderLineItem,
  type AdminOrderRecord,
  type ManageOrderSubmitPayload,
} from '../components/admin/ManageOrderModal';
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
} from '../utils/orders';

interface FeedbackBanner {
  type: 'success' | 'error';
  message: string;
}

function parseInitialStatusParam(raw: string | null): OrderStatus | '' {
  if (!raw) return '';
  return ORDER_STATUSES.includes(raw as OrderStatus) ? (raw as OrderStatus) : '';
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
  const [searchParams, setSearchParams] = useSearchParams();

  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);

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

  // Manage Order Modal State
  const [managingOrder, setManagingOrder] = useState<AdminOrderRecord | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const fetchAllOrders = useCallback(async (isRefresh = false) => {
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
      setFeedback({
        type: 'error',
        message: `Failed to load order queue: ${error.message}`,
      });
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const mapped: AdminOrderRecord[] = (data ?? []).map((row) => {
      const profileRel = row.profiles as unknown as
        | { id: string; full_name: string; phone: string | null }
        | Array<{ id: string; full_name: string; phone: string | null }>
        | null;
      const profileObj = Array.isArray(profileRel) ? profileRel[0] : profileRel;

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
  }, []);

  useEffect(() => {
    void fetchAllOrders(false);
  }, [fetchAllOrders]);

  // Live filtered orders
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesQuery =
        !q ||
        order.tracking_code.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        (order.customerPhone?.toLowerCase().includes(q) ?? false);
      const matchesStatus = !statusFilter || order.status === statusFilter;
      const matchesMode = !modeFilter || order.service_mode === modeFilter;
      const matchesPayment =
        !paymentFilter || order.payment_status === paymentFilter;
      return matchesQuery && matchesStatus && matchesMode && matchesPayment;
    });
  }, [orders, searchQuery, statusFilter, modeFilter, paymentFilter]);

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
    setFeedback({
      type: noteWarning ? 'error' : 'success',
      message: noteWarning
        ? `Updated order ${code}, but failed to append staff remark: ${noteWarning}`
        : statusChanged
          ? `Updated order ${code} to "${ORDER_STATUS_META[payload.status].label}" and logged status change.`
          : `Saved updates for order ${code} (${formatPHP(payload.total_amount)}).`,
    });

    await fetchAllOrders(true);
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilter || modeFilter || paymentFilter,
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Page Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
              <ClipboardList className="h-3.5 w-3.5" />
              Admin Operations
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Order Queue Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Advance laundry stages, assign riders, set ETAs, verify shop weights, and
              reconcile payments in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void fetchAllOrders(true)}
              disabled={loading || refreshing}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading || refreshing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Refresh Queue
            </button>
          </div>
        </div>

        {/* Dismissible Feedback Banner */}
        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`mt-5 flex items-start justify-between gap-3 rounded-2xl border px-4 py-3.5 text-sm shadow-xs ${
              feedback.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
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
              aria-label="Dismiss notification"
              className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Queue Card: Filters + Table/Cards */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
          {/* Search & Multi-Facet Filter Bar */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="relative sm:col-span-2 lg:col-span-4">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order code or customer name..."
                aria-label="Search by order code or customer name"
                className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div className="relative lg:col-span-3">
              <Filter className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as OrderStatus | '')
                }
                aria-label="Filter by order status"
                className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-7 pl-9 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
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
                className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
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
                className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                <option value="">All Payments</option>
                <option value="unpaid">Unpaid</option>
                <option value="paid">Paid</option>
              </select>
            </div>

            <div className="flex items-center lg:col-span-1">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Reset
                </button>
              ) : (
                <span className="w-full text-center text-xs font-semibold text-slate-500">
                  {filteredOrders.length} total
                </span>
              )}
            </div>
          </div>

          {/* Results Count Indicator when filtering */}
          {!loading && hasActiveFilters && (
            <p className="mt-3 text-xs text-slate-500">
              Showing{' '}
              <span className="font-semibold text-slate-800">
                {filteredOrders.length}
              </span>{' '}
              of {orders.length} {orders.length === 1 ? 'order' : 'orders'}
            </p>
          )}

          {/* Content */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
              <p className="mt-2.5 text-sm text-slate-500">
                Loading laundry order queue...
              </p>
            </div>
          ) : orders.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-12 text-center">
              <ClipboardList className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700">
                No orders in the queue yet.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Customer bookings will appear here automatically as soon as they are placed.
              </p>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center">
              <p className="text-sm font-semibold text-slate-700">
                No orders match your current search or filter criteria.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table (xl / 1280px+ zero horizontal overflow) */}
              <div className="mt-5 hidden overflow-hidden rounded-xl border border-slate-200 xl:block">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-4 py-3.5">
                        Order Code
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Customer
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Fulfillment &amp; Rider
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Payment
                      </th>
                      <th scope="col" className="px-4 py-3.5 text-right">
                        Total (₱)
                      </th>
                      <th scope="col" className="px-4 py-3.5 text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredOrders.map((order) => {
                      const statusMeta = ORDER_STATUS_META[order.status];
                      const paymentMeta = PAYMENT_STATUS_META[order.payment_status];
                      const decodedNotes = decodeSpecialInstructions(
                        order.special_instructions,
                      );

                      return (
                        <tr
                          key={order.id}
                          className="align-top transition hover:bg-slate-50/80"
                        >
                          <td className="px-4 py-4 whitespace-nowrap">
                            <Link
                              to={`/orders/${order.id}`}
                              className="inline-block rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-900 transition hover:bg-indigo-100 hover:text-indigo-800"
                            >
                              {order.tracking_code}
                            </Link>
                            <p className="mt-1 text-[11px] text-slate-500">
                              {formatShortDate(order.created_at)}
                            </p>
                            <p className="text-[11px] font-medium text-slate-500">
                              {order.items.length}{' '}
                              {order.items.length === 1 ? 'item' : 'items'}
                            </p>
                          </td>

                          <td className="max-w-[200px] px-4 py-4">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {order.customerName}
                            </p>
                            {order.customerPhone && (
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                                <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                                <span className="truncate">{order.customerPhone}</span>
                              </p>
                            )}
                            <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                              <Calendar className="h-3 w-3 shrink-0 text-slate-400" />
                              <span>
                                {formatShortDate(order.pickup_date)}
                                {decodedNotes.preferredTime
                                  ? ` · ${formatTime24To12(decodedNotes.preferredTime)}`
                                  : ''}
                              </span>
                            </p>
                          </td>

                          <td className="max-w-[230px] px-4 py-4">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                              {order.service_mode === 'pickup_delivery' ? (
                                <Truck className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                              ) : (
                                <Store className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                              )}
                              <span>{SERVICE_MODE_LABELS[order.service_mode]}</span>
                            </div>
                            {order.assigned_rider?.trim() ? (
                              <p className="mt-1 truncate text-xs text-slate-600">
                                Rider: {order.assigned_rider}
                              </p>
                            ) : (
                              <p className="mt-1 text-xs text-amber-700">
                                Unassigned rider
                              </p>
                            )}
                            {order.estimated_delivery_at && (
                              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                                <Clock className="h-3 w-3 shrink-0 text-slate-400" />
                                <span className="truncate">
                                  ETA: {formatDateTime(order.estimated_delivery_at)}
                                </span>
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                              />
                              {statusMeta.label}
                            </span>
                          </td>

                          <td className="px-4 py-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${paymentMeta.badgeClass}`}
                            >
                              {paymentMeta.label}
                            </span>
                            <p className="mt-1 text-xs text-slate-500">
                              {PAYMENT_METHOD_LABELS[order.payment_method]}
                            </p>
                          </td>

                          <td className="px-4 py-4 text-right font-mono text-sm font-bold text-slate-900 whitespace-nowrap">
                            {formatPHP(order.total_amount)}
                          </td>

                          <td className="px-4 py-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openManageModal(order)}
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700"
                              >
                                <Settings2 className="h-3.5 w-3.5" />
                                Manage Order
                              </button>
                              <Link
                                to={`/orders/${order.id}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                              >
                                <Navigation className="h-3.5 w-3.5 text-sky-600" />
                                View Tracker
                              </Link>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile & Tablet Order Cards (< xl, 375px-friendly zero overflow) */}
              <div className="mt-4 space-y-3.5 xl:hidden">
                {filteredOrders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status];
                  const paymentMeta = PAYMENT_STATUS_META[order.payment_status];
                  const decodedNotes = decodeSpecialInstructions(
                    order.special_instructions,
                  );

                  return (
                    <article
                      key={order.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                    >
                      {/* Top Row: Code + Status */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          to={`/orders/${order.id}`}
                          className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white"
                        >
                          {order.tracking_code}
                        </Link>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                          />
                          {statusMeta.label}
                        </span>
                      </div>

                      {/* Customer & Fulfillment */}
                      <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                        <div className="flex items-center gap-1.5 text-slate-800">
                          <UserIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate font-semibold">
                            {order.customerName}
                          </span>
                          {order.customerPhone && (
                            <span className="shrink-0 text-slate-500">
                              &middot; {order.customerPhone}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-slate-700">
                          {order.service_mode === 'pickup_delivery' ? (
                            <Truck className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                          ) : (
                            <Store className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                          )}
                          <span className="font-semibold">
                            {SERVICE_MODE_LABELS[order.service_mode]}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-slate-600">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>
                            {formatShortDate(order.pickup_date)}
                            {decodedNotes.preferredTime
                              ? ` · ${formatTime24To12(decodedNotes.preferredTime)}`
                              : ''}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${paymentMeta.badgeClass}`}
                          >
                            {paymentMeta.label}
                          </span>
                          <span className="text-slate-500">
                            &middot; {PAYMENT_METHOD_LABELS[order.payment_method]}
                          </span>
                        </div>
                      </div>

                      {/* Address & Rider Info */}
                      {order.service_mode === 'pickup_delivery' &&
                        order.pickup_address && (
                          <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-white px-3 py-2 text-xs text-slate-600">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                            <span className="break-words">{order.pickup_address}</span>
                          </div>
                        )}

                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          <strong className="font-semibold text-slate-700">Rider:</strong>{' '}
                          {order.assigned_rider?.trim() || 'Pending assignment'}
                        </span>
                        {order.estimated_delivery_at && (
                          <span>
                            <strong className="font-semibold text-slate-700">ETA:</strong>{' '}
                            {formatDateTime(order.estimated_delivery_at)}
                          </span>
                        )}
                      </div>

                      {/* Items Preview */}
                      {order.items.length > 0 && (
                        <ul className="mt-2.5 divide-y divide-slate-100 rounded-lg border border-slate-200/80 bg-white px-3 py-1.5 text-xs">
                          {order.items.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center justify-between gap-2 py-1"
                            >
                              <span className="min-w-0 truncate font-medium text-slate-700">
                                {item.serviceName} &times; {item.quantity}{' '}
                                {item.unitType
                                  ? UNIT_TYPE_LABELS[item.unitType].short
                                  : ''}
                              </span>
                              <span className="shrink-0 font-mono font-semibold text-slate-900">
                                {formatPHP(item.subtotal)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Footer: Total + Actions */}
                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3">
                        <div>
                          <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-500">
                            Total
                          </span>
                          <span className="font-mono text-base font-bold text-slate-900">
                            {formatPHP(order.total_amount)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openManageModal(order)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700"
                          >
                            <Settings2 className="h-3.5 w-3.5" />
                            Manage Order
                          </button>
                          <Link
                            to={`/orders/${order.id}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                          >
                            <Navigation className="h-3.5 w-3.5 text-sky-600" />
                            View Tracker
                          </Link>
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
    </div>
  );
}
