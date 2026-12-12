import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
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
  Scale,
  Search,
  Settings2,
  ShieldCheck,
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
import WeighVerifyModal, {
  type WeighVerifySubmitPayload,
} from '../components/admin/WeighVerifyModal';
import PageTransition from '../components/ui/PageTransition';
import ReceiptViewerModal from '../components/ui/ReceiptViewerModal';
import { CardSkeleton, TableRowSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/ToastProvider';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  type OrderPayment,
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
  decodeSpecialInstructions,
  formatDateTime,
  formatKg,
  formatPHP,
  formatShortDate,
  formatTime24To12,
  getOrderBalanceSummary,
  getPaymentDisplayMeta,
  hasPendingCodBalanceSettlement,
  isOrderReleaseBlocked,
  mapOrderMethodToLedgerMethod,
  normalizePaymentStatus,
} from '../utils/orders';

function parseInitialStatusParam(raw: string | null): OrderStatus | '' {
  if (!raw) return '';
  return ORDER_STATUSES.includes(raw as OrderStatus)
    ? (raw as OrderStatus)
    : '';
}

function parseInitialPaymentParam(raw: string | null): PaymentStatus | '' {
  if (!raw) return '';
  const lower = raw.trim().toLowerCase();
  if (lower === 'unpaid') return 'Unpaid';
  if (lower === 'partial') return 'Partial';
  if (lower === 'paid') return 'Paid';
  if (lower === 'refund due') return 'Refund Due';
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
  const [resolvingDisputeId, setResolvingDisputeId] = useState<string | null>(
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

  // Weigh & Verify Modal State
  const [weighingOrder, setWeighingOrder] = useState<AdminOrderRecord | null>(
    null,
  );
  const [savingWeighIn, setSavingWeighIn] = useState(false);
  const [weighError, setWeighError] = useState<string | null>(null);

  // GCash Receipt Viewer Modal State
  const [viewingReceiptTarget, setViewingReceiptTarget] = useState<{
    order: AdminOrderRecord;
    payment: OrderPayment | null;
  } | null>(null);
  const [approvingReceipt, setApprovingReceipt] = useState(false);
  const [rejectingReceipt, setRejectingReceipt] = useState(false);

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
          ),
          order_payments (
            id,
            order_id,
            submitted_by,
            payment_method,
            payment_type,
            amount,
            reference_number,
            receipt_url,
            status,
            verified_by,
            verified_at,
            notes,
            created_at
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

        const rawPayments = (row.order_payments ?? []) as unknown as OrderPayment[];
        const payments: OrderPayment[] = rawPayments
          .map((p) => ({
            ...p,
            amount: Number(p.amount),
          }))
          .sort(
            (a, b) =>
              new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
          );

        return {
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
          customerName: profileObj?.full_name ?? 'Unknown Customer',
          customerPhone: profileObj?.phone ?? null,
          items,
          payments,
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

  const openWeighModal = (order: AdminOrderRecord) => {
    setWeighingOrder(order);
    setWeighError(null);
  };

  const getPrimaryReceiptPayment = (
    order: AdminOrderRecord,
  ): OrderPayment | null => {
    const pendingWithReceipt = [...order.payments]
      .reverse()
      .find((p) => p.status === 'Pending' && Boolean(p.receipt_url?.trim()));
    if (pendingWithReceipt) return pendingWithReceipt;
    const anyWithReceipt = [...order.payments]
      .reverse()
      .find((p) => Boolean(p.receipt_url?.trim()));
    return anyWithReceipt ?? null;
  };

  // Inline Status Update (with Delivery & Release Hold Safeguard)
  const handleInlineStatusChange = async (
    order: AdminOrderRecord,
    nextStatus: OrderStatus,
  ) => {
    if (nextStatus === order.status) return;

    if (
      isOrderReleaseBlocked(order, order.payments) &&
      (nextStatus === 'out_for_delivery' || nextStatus === 'completed')
    ) {
      toast.error(
        'Delivery Hold Active',
        `Settle Partial Balance or log COD collection before releasing ${order.tracking_code}.`,
      );
      return;
    }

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

  // Resolve & Clear Non-Receipt Dispute
  const handleResolveDeliveryDispute = async (order: AdminOrderRecord) => {
    if (!user) return;
    setResolvingDisputeId(order.id);

    const { error } = await supabase
      .from('orders')
      .update({ delivery_disputed: false })
      .eq('id', order.id);

    if (error) {
      setResolvingDisputeId(null);
      toast.error(
        `Could Not Clear Dispute (${order.tracking_code})`,
        error.message,
      );
      return;
    }

    await supabase.from('order_status_logs').insert({
      order_id: order.id,
      status: order.status,
      updated_by: user.id,
      location_note: 'Admin Dispute Resolution',
      notes: `Admin resolved and cleared non-receipt dispute${
        order.delivery_dispute_note?.trim()
          ? ` (Original report: ${order.delivery_dispute_note.trim()})`
          : '.'
      }`,
    });

    setResolvingDisputeId(null);
    setOrders((prev) =>
      prev.map((item) =>
        item.id === order.id ? { ...item, delivery_disputed: false } : item,
      ),
    );
    toast.success(
      'Dispute Resolved',
      `Cleared delivery dispute flag for ${order.tracking_code}.`,
    );
  };

  // Quick Cash/COD Collection or Payment Status Reconciliation
  const handleInlinePaymentToggle = async (order: AdminOrderRecord) => {
    if (!user) return;
    const currentStatus = normalizePaymentStatus(order.payment_status);

    // If Partial or Refund Due, direct to settle via ledger or record exact remaining cash
    if (currentStatus === 'Partial') {
      const { remainingBalance } = getOrderBalanceSummary(order);
      if (remainingBalance <= 0) return;
      setUpdatingPaymentId(order.id);

      const pendingCod = hasPendingCodBalanceSettlement(order.payments);
      if (pendingCod) {
        const pendingRow = order.payments.find(
          (p) =>
            p.status === 'Pending' &&
            p.payment_method === 'COD' &&
            p.payment_type === 'Balance Adjustment',
        );
        if (pendingRow) {
          const { error } = await supabase
            .from('order_payments')
            .update({
              status: 'Approved',
              verified_by: user.id,
              verified_at: new Date().toISOString(),
            })
            .eq('id', pendingRow.id);

          setUpdatingPaymentId(null);
          if (error) {
            toast.error('COD Settlement Failed', error.message);
            return;
          }
          toast.success(
            'COD Balance Approved',
            `Recorded ${formatPHP(pendingRow.amount)} COD balance collected for ${order.tracking_code}.`,
          );
          await fetchAllOrders(true);
          return;
        }
      }

      const { error } = await supabase.from('order_payments').insert({
        order_id: order.id,
        submitted_by: user.id,
        payment_method: order.service_mode === 'walk_in' ? 'Cash' : 'COD',
        payment_type: 'Balance Adjustment',
        amount: remainingBalance,
        status: 'Approved',
        verified_by: user.id,
        verified_at: new Date().toISOString(),
        notes: 'Balance collected at shop counter / delivery.',
      });

      setUpdatingPaymentId(null);
      if (error) {
        toast.error('Balance Collection Failed', error.message);
        return;
      }

      toast.success(
        'Balance Settled',
        `Recorded ${formatPHP(remainingBalance)} collected for ${order.tracking_code}.`,
      );
      await fetchAllOrders(true);
      return;
    }

    if (currentStatus === 'Refund Due') {
      toast.info(
        'Refund Due',
        `Open ${order.tracking_code} to record the refund payout in the Payment Ledger.`,
      );
      return;
    }

    setUpdatingPaymentId(order.id);

    if (currentStatus === 'Unpaid') {
      // If there is a pending payment entry, approve it; otherwise insert an Approved initial payment
      const pendingEntry = order.payments.find((p) => p.status === 'Pending');
      if (pendingEntry) {
        const { error } = await supabase
          .from('order_payments')
          .update({
            status: 'Approved',
            verified_by: user.id,
            verified_at: new Date().toISOString(),
          })
          .eq('id', pendingEntry.id);

        setUpdatingPaymentId(null);
        if (error) {
          toast.error('Payment Approval Failed', error.message);
          return;
        }
      } else if (order.total_amount > 0) {
        const { error } = await supabase.from('order_payments').insert({
          order_id: order.id,
          submitted_by: user.id,
          payment_method: mapOrderMethodToLedgerMethod(order.payment_method),
          payment_type: 'Initial',
          amount: order.total_amount,
          status: 'Approved',
          verified_by: user.id,
          verified_at: new Date().toISOString(),
          notes: 'Marked paid via Admin Order Queue.',
        });

        setUpdatingPaymentId(null);
        if (error) {
          toast.error('Payment Update Failed', error.message);
          return;
        }
      } else {
        const { error } = await supabase
          .from('orders')
          .update({ payment_status: 'Paid' })
          .eq('id', order.id);

        setUpdatingPaymentId(null);
        if (error) {
          toast.error('Payment Update Failed', error.message);
          return;
        }
      }

      toast.success(
        'Payment Marked Paid',
        `Order ${order.tracking_code} is now Paid.`,
      );
      await fetchAllOrders(true);
      return;
    }

    // Paid -> revert approved entries? Better: warn and direct to ledger if multiple payments exist
    if (order.payments.filter((p) => p.status === 'Approved').length > 1) {
      setUpdatingPaymentId(null);
      toast.info(
        'Manage Multi-Payment Ledger',
        `Open ${order.tracking_code} to adjust individual payment entries.`,
      );
      return;
    }

    const approvedSingle = order.payments.find((p) => p.status === 'Approved');
    if (approvedSingle) {
      const { error } = await supabase
        .from('order_payments')
        .update({ status: 'Pending', verified_by: null, verified_at: null })
        .eq('id', approvedSingle.id);
      setUpdatingPaymentId(null);
      if (error) {
        toast.error('Payment Update Failed', error.message);
        return;
      }
    } else {
      const { error } = await supabase
        .from('orders')
        .update({ payment_status: 'Unpaid', amount_paid: 0 })
        .eq('id', order.id);
      setUpdatingPaymentId(null);
      if (error) {
        toast.error('Payment Update Failed', error.message);
        return;
      }
    }

    toast.success(
      'Payment Marked Unpaid',
      `Order ${order.tracking_code} is now Unpaid.`,
    );
    await fetchAllOrders(true);
  };

  // Approve Receipt Payment from ReceiptViewerModal (updates order_payments so trigger reconciles)
  const handleApproveReceiptPayment = async () => {
    if (!viewingReceiptTarget || !user) return;
    const { order, payment } = viewingReceiptTarget;
    setApprovingReceipt(true);

    let errMsg: string | null = null;
    if (payment) {
      const { error } = await supabase
        .from('order_payments')
        .update({
          status: 'Approved',
          verified_by: user.id,
          verified_at: new Date().toISOString(),
        })
        .eq('id', payment.id);
      if (error) errMsg = error.message;
    } else if (order.total_amount > 0) {
      const { error } = await supabase.from('order_payments').insert({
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
      if (error) errMsg = error.message;
    } else {
      const { error } = await supabase
        .from('orders')
        .update({ payment_status: 'Paid' })
        .eq('id', order.id);
      if (error) errMsg = error.message;
    }

    setApprovingReceipt(false);

    if (errMsg) {
      toast.error(`Approval Failed (${order.tracking_code})`, errMsg);
      return;
    }

    setViewingReceiptTarget(null);
    toast.success(
      'Payment Approved',
      `GCash payment approved for ${order.tracking_code}. Order balance reconciled.`,
    );
    await fetchAllOrders(true);
  };

  const handleRejectReceiptPayment = async () => {
    if (!viewingReceiptTarget?.payment || !user) return;
    const { order, payment } = viewingReceiptTarget;
    setRejectingReceipt(true);

    const { error } = await supabase
      .from('order_payments')
      .update({
        status: 'Rejected',
        verified_by: user.id,
        verified_at: new Date().toISOString(),
      })
      .eq('id', payment.id);

    setRejectingReceipt(false);

    if (error) {
      toast.error(`Rejection Failed (${order.tracking_code})`, error.message);
      return;
    }

    setViewingReceiptTarget(null);
    toast.info(
      'Receipt Rejected',
      `Marked receipt on ${order.tracking_code} as Rejected. Customer can re-upload.`,
    );
    await fetchAllOrders(true);
  };

  // Save Weigh & Verify Load updates
  const handleSaveWeighVerification = async (
    payload: WeighVerifySubmitPayload,
  ) => {
    if (!weighingOrder || !user) return;
    setSavingWeighIn(true);
    setWeighError(null);

    // 1. Update modified order_items quantities (DB generated subtotal recomputes automatically)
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

    // 2. Update parent orders row (BEFORE UPDATE trigger auto-reconciles payment_status & amount_paid)
    const nowIso = new Date().toISOString();
    const { error: orderErr } = await supabase
      .from('orders')
      .update({
        total_amount: payload.newTotal,
        weight_verified: true,
        weight_verified_at: nowIso,
        weight_adjustment_note: payload.note || null,
      })
      .eq('id', payload.orderId);

    if (orderErr) {
      setSavingWeighIn(false);
      setWeighError(`Failed to save weigh-in verification: ${orderErr.message}`);
      toast.error('Weigh-In Failed', orderErr.message);
      return;
    }

    // 3. Insert audit entry into order_status_logs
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
      status: weighingOrder.status,
      updated_by: user.id,
      location_note: 'Shop Weigh-In Scale',
      notes: summaryParts.join(' '),
    });

    const code = weighingOrder.tracking_code;
    setSavingWeighIn(false);
    setWeighingOrder(null);
    toast.success(
      `Weigh-In Verified (${code})`,
      payload.amountPaid > 0 && payload.remainingBalance > 0
        ? `New total ${formatPHP(payload.newTotal)} — Balance due ${formatPHP(payload.remainingBalance)}.`
        : payload.refundDue > 0
          ? `New total ${formatPHP(payload.newTotal)} — Refund due ${formatPHP(payload.refundDue)}.`
          : `Final load verified at ${formatPHP(payload.newTotal)}.`,
    );
    await fetchAllOrders(true);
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
                  {PAYMENT_STATUSES.map((ps) => (
                    <option key={ps} value={ps}>
                      {PAYMENT_STATUS_META[ps].label}
                    </option>
                  ))}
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
                        const paymentMeta = getPaymentDisplayMeta(
                          order,
                          order.payments,
                        );
                        const decodedNotes = decodeSpecialInstructions(
                          order.special_instructions,
                        );
                        const isStatusBusy = updatingStatusId === order.id;
                        const isPaymentBusy = updatingPaymentId === order.id;
                        const releaseBlocked = isOrderReleaseBlocked(
                          order,
                          order.payments,
                        );
                        const pendingCodBalance = hasPendingCodBalanceSettlement(
                          order.payments,
                        );
                        const primaryReceiptPayment =
                          getPrimaryReceiptPayment(order);
                        const hasAnyReceipt = Boolean(
                          primaryReceiptPayment?.receipt_url ||
                            order.payment_receipt_url,
                        );
                        const balanceInfo = getOrderBalanceSummary(order);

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
                              {order.weight_verified && (
                                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                  <Scale className="h-2.5 w-2.5" />
                                  Weight Verified
                                </span>
                              )}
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
                              <div className="flex flex-col items-start gap-1.5">
                                <div
                                  className="relative inline-flex items-center"
                                  title={
                                    releaseBlocked
                                      ? 'Settle Partial Balance or log COD collection before release'
                                      : undefined
                                  }
                                >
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
                                    className={`max-w-[148px] cursor-pointer appearance-none truncate rounded-full py-1.5 pr-7 pl-6 text-xs font-semibold transition focus:ring-2 focus:ring-[#007AFF]/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 xl:max-w-none ${statusMeta.badgeClass}`}
                                  >
                                    {ORDER_STATUSES.map((st) => {
                                      const optBlocked =
                                        releaseBlocked &&
                                        (st === 'out_for_delivery' ||
                                          st === 'completed');
                                      return (
                                        <option
                                          key={st}
                                          value={st}
                                          disabled={optBlocked}
                                          className="bg-white text-[#1D1D1F]"
                                        >
                                          {ORDER_STATUS_META[st].label}
                                          {optBlocked ? ' (Held)' : ''}
                                        </option>
                                      );
                                    })}
                                  </select>
                                  {isStatusBusy ? (
                                    <Loader2 className="pointer-events-none absolute right-2 h-3 w-3 animate-spin" />
                                  ) : (
                                    <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 opacity-70" />
                                  )}
                                </div>

                                {releaseBlocked && (
                                  <span
                                    title="Settle Partial Balance or log COD collection before release"
                                    className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 ring-1 ring-inset ring-rose-600/20"
                                  >
                                    <AlertTriangle className="h-2.5 w-2.5" />
                                    Delivery Held
                                  </span>
                                )}

                                {pendingCodBalance && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-inset ring-amber-600/25 tabular-nums">
                                    <Banknote className="h-2.5 w-2.5" />
                                    Collect {formatPHP(pendingCodBalance.amount)} COD
                                  </span>
                                )}

                                {(order.status === 'out_for_delivery' ||
                                  order.status === 'completed' ||
                                  order.delivery_disputed) && (
                                  order.delivery_disputed ? (
                                    <div className="flex flex-col items-start gap-1">
                                      <span
                                        title={
                                          order.delivery_dispute_note ??
                                          'Customer reported order not received'
                                        }
                                        className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 ring-1 ring-inset ring-rose-600/25"
                                      >
                                        <AlertTriangle className="h-2.5 w-2.5" />
                                        Disputed: Not Received
                                      </span>
                                      {order.delivery_dispute_note?.trim() && (
                                        <span className="max-w-[175px] truncate text-[10px] whitespace-normal text-rose-700/90">
                                          {order.delivery_dispute_note.trim()}
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        disabled={resolvingDisputeId === order.id}
                                        onClick={() =>
                                          void handleResolveDeliveryDispute(
                                            order,
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200/90 bg-white px-2 py-0.5 text-[10px] font-semibold text-rose-700 transition hover:bg-rose-50 active:scale-[0.97] disabled:opacity-60"
                                      >
                                        {resolvingDisputeId === order.id ? (
                                          <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                        ) : (
                                          <ShieldCheck className="h-2.5 w-2.5" />
                                        )}
                                        Resolve &amp; Clear
                                      </button>
                                    </div>
                                  ) : order.delivery_confirmed_by_customer ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                      <CheckCircle2 className="h-2.5 w-2.5" />
                                      Customer Confirmed
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center rounded-full bg-slate-900/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#6E6E73]">
                                      Awaiting Receipt Confirm
                                    </span>
                                  )
                                )}
                              </div>
                            </td>

                            {/* Inline Payment Status Toggle & Receipt Review */}
                            <td className="max-w-[180px] px-3 py-4 xl:max-w-none xl:px-5">
                              <div className="flex flex-col items-start gap-1.5">
                                <button
                                  type="button"
                                  disabled={isPaymentBusy}
                                  onClick={() =>
                                    void handleInlinePaymentToggle(order)
                                  }
                                  title={
                                    order.payment_status === 'Partial'
                                      ? 'Click to record remaining balance collected'
                                      : order.payment_status === 'Refund Due'
                                        ? 'Open order to record refund payout'
                                        : `Click to mark as ${order.payment_status === 'Paid' ? 'Unpaid' : 'Paid'}`
                                  }
                                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap tabular-nums transition-all hover:brightness-95 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 ${paymentMeta.badgeClass}`}
                                >
                                  {isPaymentBusy ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : order.payment_status === 'Paid' ? (
                                    <CheckCircle2 className="h-3 w-3" />
                                  ) : null}
                                  {paymentMeta.label}
                                </button>
                                <p className="truncate text-[11px] text-[#6E6E73]">
                                  {PAYMENT_METHOD_LABELS[order.payment_method]}
                                </p>
                                {hasAnyReceipt && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setViewingReceiptTarget({
                                        order,
                                        payment: primaryReceiptPayment,
                                      })
                                    }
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
                              {balanceInfo.amountPaid > 0 &&
                                order.payment_status !== 'Paid' && (
                                  <span className="mt-0.5 block text-[11px] font-semibold text-emerald-700 tabular-nums">
                                    Paid {formatPHP(balanceInfo.amountPaid)}
                                  </span>
                                )}
                              {order.payment_status === 'Partial' &&
                                balanceInfo.remainingBalance > 0 && (
                                  <span className="mt-0.5 block text-[11px] font-bold text-rose-600 tabular-nums">
                                    Bal {formatPHP(balanceInfo.remainingBalance)}
                                  </span>
                                )}
                              {order.payment_status === 'Refund Due' &&
                                balanceInfo.refundDue > 0 && (
                                  <span className="mt-0.5 block text-[11px] font-bold text-sky-700 tabular-nums">
                                    Refund {formatPHP(balanceInfo.refundDue)}
                                  </span>
                                )}
                            </td>

                            {/* Actions */}
                            <td className="px-3 py-4 text-right whitespace-nowrap xl:px-5">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openWeighModal(order)}
                                  title="Weigh & verify actual shop load"
                                  className="inline-flex items-center gap-1 rounded-xl border border-[#007AFF]/25 bg-[#007AFF]/[0.08] px-2.5 py-1.5 text-xs font-semibold text-[#007AFF] transition-all hover:bg-[#007AFF]/15 active:scale-[0.97]"
                                >
                                  <Scale className="h-3.5 w-3.5" />
                                  <span className="hidden 2xl:inline">
                                    Weigh &amp; Verify
                                  </span>
                                </button>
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
                    const paymentMeta = getPaymentDisplayMeta(
                      order,
                      order.payments,
                    );
                    const decodedNotes = decodeSpecialInstructions(
                      order.special_instructions,
                    );
                    const isStatusBusy = updatingStatusId === order.id;
                    const isPaymentBusy = updatingPaymentId === order.id;
                    const releaseBlocked = isOrderReleaseBlocked(
                      order,
                      order.payments,
                    );
                    const pendingCodBalance = hasPendingCodBalanceSettlement(
                      order.payments,
                    );
                    const primaryReceiptPayment =
                      getPrimaryReceiptPayment(order);
                    const hasAnyReceipt = Boolean(
                      primaryReceiptPayment?.receipt_url ||
                        order.payment_receipt_url,
                    );
                    const balanceInfo = getOrderBalanceSummary(order);

                    return (
                      <article
                        key={order.id}
                        className="glass-panel glass-panel-dense rounded-3xl p-5"
                      >
                        {/* Top Row: Code + Inline Status Select */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/orders/${order.id}`}
                              className="rounded-xl border border-slate-200/85 bg-white px-2.5 py-1 font-mono text-xs font-bold text-[#1D1D1F] shadow-2xs transition hover:border-[#007AFF]/40 hover:text-[#007AFF] active:scale-[0.97]"
                            >
                              {order.tracking_code}
                            </Link>
                            {order.weight_verified && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                <Scale className="h-2.5 w-2.5" />
                                Verified
                              </span>
                            )}
                          </div>

                          <div
                            className="relative inline-flex items-center"
                            title={
                              releaseBlocked
                                ? 'Settle Partial Balance or log COD collection before release'
                                : undefined
                            }
                          >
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
                              {ORDER_STATUSES.map((st) => {
                                const optBlocked =
                                  releaseBlocked &&
                                  (st === 'out_for_delivery' ||
                                    st === 'completed');
                                return (
                                  <option
                                    key={st}
                                    value={st}
                                    disabled={optBlocked}
                                    className="bg-white text-[#1D1D1F]"
                                  >
                                    {ORDER_STATUS_META[st].label}
                                    {optBlocked ? ' (Held)' : ''}
                                  </option>
                                );
                              })}
                            </select>
                            {isStatusBusy ? (
                              <Loader2 className="pointer-events-none absolute right-2 h-3 w-3 animate-spin" />
                            ) : (
                              <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 opacity-70" />
                            )}
                          </div>
                        </div>

                        {releaseBlocked && (
                          <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-rose-200/80 bg-rose-50/85 px-3 py-1.5 text-[11px] font-semibold text-rose-800">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                            <span>
                              Delivery Held — Settle Partial Balance or log COD
                              collection before release
                            </span>
                          </div>
                        )}

                        {pendingCodBalance && (
                          <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/85 px-3 py-1.5 text-[11px] font-bold text-amber-800 tabular-nums">
                            <Banknote className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                            <span>
                              Collect {formatPHP(pendingCodBalance.amount)} COD
                              Balance on Delivery
                            </span>
                          </div>
                        )}

                        {(order.status === 'out_for_delivery' ||
                          order.status === 'completed' ||
                          order.delivery_disputed) && (
                          order.delivery_disputed ? (
                            <div className="mt-2.5 flex flex-col gap-2 rounded-xl border border-rose-300/80 bg-rose-50/85 px-3 py-2 text-[11px] text-rose-800">
                              <div className="flex items-start gap-1.5">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                                <div className="min-w-0">
                                  <span className="block font-bold">
                                    Disputed: Not Received
                                  </span>
                                  {order.delivery_dispute_note?.trim() && (
                                    <span className="block break-words text-[10.5px] opacity-90">
                                      {order.delivery_dispute_note.trim()}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={resolvingDisputeId === order.id}
                                onClick={() =>
                                  void handleResolveDeliveryDispute(order)
                                }
                                className="inline-flex w-fit items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-50 active:scale-[0.97] disabled:opacity-60"
                              >
                                {resolvingDisputeId === order.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <ShieldCheck className="h-3 w-3" />
                                )}
                                Resolve &amp; Clear Dispute
                              </button>
                            </div>
                          ) : order.delivery_confirmed_by_customer ? (
                            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Customer Confirmed Receipt
                            </div>
                          ) : (
                            <div className="mt-2.5 inline-flex items-center rounded-full bg-slate-900/[0.05] px-2.5 py-1 text-[11px] font-medium text-[#6E6E73]">
                              Awaiting Receipt Confirm
                            </div>
                          )
                        )}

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
                              ) : order.payment_status === 'Paid' ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : null}
                              {paymentMeta.label}
                            </button>
                            <span className="text-[#6E6E73]">
                              &middot;{' '}
                              {PAYMENT_METHOD_LABELS[order.payment_method]}
                            </span>
                            {hasAnyReceipt && (
                              <button
                                type="button"
                                onClick={() =>
                                  setViewingReceiptTarget({
                                    order,
                                    payment: primaryReceiptPayment,
                                  })
                                }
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
                                    &times; {formatKg(item.quantity)}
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
                            {balanceInfo.amountPaid > 0 &&
                              order.payment_status !== 'Paid' && (
                                <span className="block text-[11px] font-semibold text-emerald-700 tabular-nums">
                                  Paid {formatPHP(balanceInfo.amountPaid)}
                                </span>
                              )}
                            {order.payment_status === 'Partial' &&
                              balanceInfo.remainingBalance > 0 && (
                                <span className="block text-[11px] font-bold text-rose-600 tabular-nums">
                                  Bal {formatPHP(balanceInfo.remainingBalance)}
                                </span>
                              )}
                            {order.payment_status === 'Refund Due' &&
                              balanceInfo.refundDue > 0 && (
                                <span className="block text-[11px] font-bold text-sky-700 tabular-nums">
                                  Refund {formatPHP(balanceInfo.refundDue)}
                                </span>
                              )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openWeighModal(order)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#007AFF]/25 bg-[#007AFF]/[0.08] px-3 py-1.5 text-xs font-semibold text-[#007AFF] transition-all hover:bg-[#007AFF]/15 active:scale-[0.97]"
                            >
                              <Scale className="h-3.5 w-3.5" />
                              Weigh &amp; Verify
                            </button>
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

      {/* Weigh & Verify Load Modal */}
      <WeighVerifyModal
        open={Boolean(weighingOrder)}
        order={weighingOrder}
        customerName={weighingOrder?.customerName}
        items={weighingOrder?.items ?? []}
        saving={savingWeighIn}
        serverError={weighError}
        onSubmit={handleSaveWeighVerification}
        onClose={() => {
          if (!savingWeighIn) setWeighingOrder(null);
        }}
      />

      {/* GCash Receipt Viewer Modal */}
      <ReceiptViewerModal
        open={Boolean(viewingReceiptTarget)}
        receiptPath={
          viewingReceiptTarget?.payment?.receipt_url ??
          viewingReceiptTarget?.order.payment_receipt_url
        }
        orderCode={viewingReceiptTarget?.order.tracking_code ?? ''}
        amount={
          viewingReceiptTarget?.payment?.amount ??
          viewingReceiptTarget?.order.total_amount ??
          0
        }
        referenceNumber={
          viewingReceiptTarget?.payment?.reference_number ??
          viewingReceiptTarget?.order.payment_reference
        }
        paymentStatus={viewingReceiptTarget?.order.payment_status ?? 'Unpaid'}
        paymentType={viewingReceiptTarget?.payment?.payment_type}
        entryStatus={viewingReceiptTarget?.payment?.status}
        approving={approvingReceipt}
        rejecting={rejectingReceipt}
        onApprovePayment={handleApproveReceiptPayment}
        onRejectPayment={
          viewingReceiptTarget?.payment ? handleRejectReceiptPayment : undefined
        }
        onClose={() => {
          if (!approvingReceipt && !rejectingReceipt) {
            setViewingReceiptTarget(null);
          }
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
