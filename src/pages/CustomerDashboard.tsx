import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  Loader2,
  MapPin,
  Navigation,
  PackageSearch,
  Pencil,
  Plus,
  RefreshCw,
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
import EditOrderModal, {
  type EditOrderValues,
} from '../components/customer/EditOrderModal';
import { useAuth } from '../context/AuthContext';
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
  PAYMENT_STATUS_META,
  SERVICE_MODE_LABELS,
  UNIT_TYPE_LABELS,
  decodeSpecialInstructions,
  formatPHP,
  formatShortDate,
  formatTime24To12,
} from '../utils/orders';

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
  const { profile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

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

  // Pick up redirect confirmation toast from /customer/book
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
        message: `Failed to load your laundry orders: ${error.message}`,
      });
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
        payment_status: row.payment_status,
        total_amount: Number(row.total_amount),
        estimated_delivery_at: row.estimated_delivery_at,
        assigned_rider: row.assigned_rider,
        special_instructions: row.special_instructions,
        created_at: row.created_at,
        items,
      };
    });

    setOrders(mapped);
    setLoadingOrders(false);
  }, []);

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
    if (order.status !== 'pending') return;
    setEditingOrder(order);
    setEditModalError(null);
  };

  const handleSaveEditedOrder = async (values: EditOrderValues) => {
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
      return;
    }

    if (!data || data.length === 0) {
      setEditingOrder(null);
      setFeedback({
        type: 'error',
        message: `Order ${editingOrder.tracking_code} is no longer pending and can no longer be edited.`,
      });
      await fetchOrders();
      return;
    }

    const code = editingOrder.tracking_code;
    setEditingOrder(null);
    setFeedback({
      type: 'success',
      message: `Updated schedule and details for order ${code}.`,
    });
    await fetchOrders();
  };

  // --------------------------------------------------------------------------
  // Cancel Pending Order Handler
  // --------------------------------------------------------------------------
  const handleConfirmCancelOrder = async () => {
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
      setFeedback({
        type: 'error',
        message: `Could not cancel order ${target.tracking_code}: ${error.message}`,
      });
      return;
    }

    if (!data || data.length === 0) {
      setFeedback({
        type: 'error',
        message: `Order ${target.tracking_code} is already being processed and can no longer be cancelled.`,
      });
      await fetchOrders();
      return;
    }

    setFeedback({
      type: 'success',
      message: `Order ${target.tracking_code} has been cancelled.`,
    });
    await fetchOrders();
  };

  const hasActiveFilters = Boolean(searchCode.trim() || statusFilter);

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Page Header & Actions */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-700">
              <PackageSearch className="h-3.5 w-3.5" />
              Customer Dashboard
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              My Laundry Orders
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Welcome back,{' '}
              <span className="font-semibold text-slate-800">
                {profile?.full_name ?? 'Customer'}
              </span>
              . Track your active loads or manage pending pick-up bookings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void fetchOrders()}
              disabled={loadingOrders}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingOrders ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Refresh
            </button>

            <Link
              to="/customer/book"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-sky-700"
            >
              <Plus className="h-4 w-4" />
              Book Laundry
            </Link>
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
              aria-label="Dismiss alert"
              className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Quick Summary KPI Cards */}
        <section
          aria-label="Order Summary"
          className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4"
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-slate-500">Total Orders</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
              {summaryStats.total}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-amber-700">Pending</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-700">
              {summaryStats.pending}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-sky-700">In Progress</p>
            <p className="mt-1 font-mono text-2xl font-bold text-sky-700">
              {summaryStats.active}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-emerald-700">Completed</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700">
              {summaryStats.completed}
            </p>
          </div>
        </section>

        {/* Orders List Card */}
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
          {/* Search & Status Filter Bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchCode}
                onChange={(e) => setSearchCode(e.target.value)}
                placeholder="Search by order code (e.g., LND-...)..."
                aria-label="Search orders by order code"
                className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
              />
            </div>

            <div className="relative sm:w-60">
              <Filter className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as OrderStatus | '')
                }
                aria-label="Filter orders by status"
                className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-8 pl-10 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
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
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
                Reset
              </button>
            )}
          </div>

          {/* Orders Content */}
          {loadingOrders ? (
            <div className="flex flex-col items-center justify-center py-16">
              <Loader2 className="h-7 w-7 animate-spin text-sky-600" />
              <p className="mt-2.5 text-sm text-slate-500">
                Loading your laundry orders...
              </p>
            </div>
          ) : orders.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-sky-600">
                <Shirt className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-bold text-slate-900">
                No laundry orders yet
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                Browse our service catalog to schedule your first door-to-door laundry pick-up or
                walk-in drop-off.
              </p>
              <Link
                to="/customer/book"
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-sky-700"
              >
                <ShoppingBag className="h-4 w-4" />
                Book Your First Laundry Order
              </Link>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center">
              <p className="text-sm font-semibold text-slate-700">
                No orders match your search or status filter.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try clearing your filters or entering another order code.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table (xl / 1280px+ clean tabular layout, zero overflow) */}
              <div className="mt-5 hidden overflow-hidden rounded-xl border border-slate-200 xl:block">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-4 py-3.5">
                        Order Code
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Fulfillment
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Items
                      </th>
                      <th scope="col" className="px-4 py-3.5">
                        Date &amp; Schedule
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
                      const isPendingEditable =
                        order.status === 'pending' &&
                        order.payment_status === 'unpaid';

                      return (
                        <tr
                          key={order.id}
                          onClick={() => navigate(`/orders/${order.id}`)}
                          className="cursor-pointer align-top transition hover:bg-sky-50/40"
                        >
                          <td className="px-4 py-4">
                            <Link
                              to={`/orders/${order.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-block rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-900 transition hover:bg-sky-100 hover:text-sky-800"
                            >
                              {order.tracking_code}
                            </Link>
                            <p className="mt-1 text-[11px] text-slate-500">
                              Placed {formatShortDate(order.created_at)}
                            </p>
                          </td>

                          <td className="px-4 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                              />
                              {statusMeta.label}
                            </span>
                          </td>

                          <td className="max-w-[220px] px-4 py-4">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                              {order.service_mode === 'pickup_delivery' ? (
                                <Truck className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                              ) : (
                                <Store className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                              )}
                              <span>{SERVICE_MODE_LABELS[order.service_mode]}</span>
                            </div>
                            {order.service_mode === 'pickup_delivery' &&
                              order.pickup_address && (
                                <p
                                  className="mt-1 line-clamp-2 break-words text-xs text-slate-500"
                                  title={order.pickup_address}
                                >
                                  {order.pickup_address}
                                </p>
                              )}
                            {decodedNotes.careNotes && (
                              <p
                                className="mt-1 line-clamp-1 break-words text-[11px] italic text-slate-500"
                                title={decodedNotes.careNotes}
                              >
                                Note: {decodedNotes.careNotes}
                              </p>
                            )}
                          </td>

                          <td className="max-w-[220px] px-4 py-4">
                            <span className="inline-flex items-center rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
                              {order.items.length}{' '}
                              {order.items.length === 1 ? 'item' : 'items'}
                            </span>
                            {order.items.length > 0 && (
                              <ul className="mt-1.5 space-y-0.5 text-xs text-slate-600">
                                {order.items.map((item) => (
                                  <li key={item.id} className="truncate">
                                    {item.serviceName} &times; {item.quantity}{' '}
                                    {item.unitType
                                      ? UNIT_TYPE_LABELS[item.unitType].short
                                      : ''}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>

                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                              <Calendar className="h-3.5 w-3.5 text-slate-400" />
                              {formatShortDate(order.pickup_date)}
                            </div>
                            {decodedNotes.preferredTime && (
                              <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                                <Clock className="h-3.5 w-3.5 text-slate-400" />
                                {formatTime24To12(decodedNotes.preferredTime)}
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-4">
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

                          <td
                            className="px-4 py-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Link
                                to={`/orders/${order.id}`}
                                className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100"
                              >
                                <Navigation className="h-3.5 w-3.5" />
                                Track Order
                              </Link>
                              {isPendingEditable && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(order)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCancellingOrder(order)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Cancel
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile & Tablet Order Cards (< xl, optimized for 375px with zero horizontal overflow) */}
              <div className="mt-4 space-y-3.5 xl:hidden">
                {filteredOrders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status];
                  const paymentMeta = PAYMENT_STATUS_META[order.payment_status];
                  const decodedNotes = decodeSpecialInstructions(
                    order.special_instructions,
                  );
                  const isPendingEditable =
                    order.status === 'pending' &&
                    order.payment_status === 'unpaid';

                  return (
                    <article
                      key={order.id}
                      onClick={() => navigate(`/orders/${order.id}`)}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition hover:border-sky-300 hover:bg-sky-50/30"
                    >
                      {/* Card Top Row: Order Code + Status Badge */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                          {order.tracking_code}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                          />
                          {statusMeta.label}
                        </span>
                      </div>

                      {/* Fulfillment, Payment, Date & Item Count Grid */}
                      <div className="mt-3 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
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
                            Schedule: {formatShortDate(order.pickup_date)}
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

                        <div className="text-slate-500">
                          Placed {formatShortDate(order.created_at)} &middot;{' '}
                          <span className="font-semibold text-slate-700">
                            {order.items.length}{' '}
                            {order.items.length === 1 ? 'item' : 'items'}
                          </span>
                        </div>
                      </div>

                      {/* Address & Notes */}
                      {order.service_mode === 'pickup_delivery' &&
                        order.pickup_address && (
                          <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-white px-3 py-2 text-xs text-slate-600">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                            <span className="break-words">{order.pickup_address}</span>
                          </div>
                        )}

                      {decodedNotes.careNotes && (
                        <p className="mt-2 break-words text-xs italic text-slate-500">
                          Care notes: {decodedNotes.careNotes}
                        </p>
                      )}

                      {/* Order Line Items Breakdown */}
                      {order.items.length > 0 && (
                        <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200/80 bg-white px-3 py-1.5 text-xs">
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

                      {/* Bottom Total + Pending Actions */}
                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3">
                        <div>
                          <span className="block text-[11px] font-medium uppercase tracking-wide text-slate-500">
                            Order Total
                          </span>
                          <span className="font-mono text-base font-bold text-slate-900">
                            {formatPHP(order.total_amount)}
                          </span>
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link
                            to={`/orders/${order.id}`}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-sky-700"
                          >
                            <Navigation className="h-3.5 w-3.5" />
                            Track Order
                          </Link>
                          {isPendingEditable && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(order)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setCancellingOrder(order)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancel
                              </button>
                            </>
                          )}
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
    </div>
  );
}
