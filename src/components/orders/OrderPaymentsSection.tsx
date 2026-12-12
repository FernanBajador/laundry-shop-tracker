import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Hash,
  Info,
  Loader2,
  Plus,
  QrCode,
  Receipt,
  Scale,
  Smartphone,
  Trash2,
  UploadCloud,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useToast } from '../ui/ToastProvider';
import { supabase } from '../../lib/supabase';
import type {
  LedgerPaymentMethod,
  Order,
  OrderPayment,
} from '../../types/database';
import { APPLE_EASE } from '../../utils/motion';
import {
  GCASH_QR_SRC,
  ORDER_PAYMENT_STATUS_META,
  formatDateTime,
  formatFileSize,
  formatPHP,
  getOrderBalanceSummary,
  hasPendingCodBalanceSettlement,
  isOrderReleaseBlocked,
  normalizePaymentStatus,
  roundCurrency,
  sanitizeReceiptFileName,
  validateReceiptFile,
} from '../../utils/orders';

interface OrderPaymentsSectionProps {
  order: Order;
  payments: OrderPayment[];
  currentUserId: string | null;
  isAdmin: boolean;
  isGuest?: boolean;
  onGuestAction?: (actionLabel: string) => void;
  onViewPaymentReceipt: (payment: OrderPayment) => void;
  onPaymentsChanged: () => Promise<void>;
}

export default function OrderPaymentsSection({
  order,
  payments,
  currentUserId,
  isAdmin,
  isGuest = false,
  onGuestAction,
  onViewPaymentReceipt,
  onPaymentsChanged,
}: OrderPaymentsSectionProps) {
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  const normalizedPayStatus = normalizePaymentStatus(order.payment_status);
  const { total, amountPaid, remainingBalance, refundDue } =
    getOrderBalanceSummary(order);
  const isOwner = Boolean(
    isGuest || (currentUserId && currentUserId === order.customer_id),
  );
  const releaseBlocked = isOrderReleaseBlocked(order, payments);
  const pendingCodBalance = hasPendingCodBalanceSettlement(payments);

  const pendingBalancePayment =
    payments.find(
      (p) => p.status === 'Pending' && p.payment_type === 'Balance Adjustment',
    ) ?? null;

  // Customer settlement state
  const [settleMethod, setSettleMethod] = useState<'GCash' | 'COD'>('GCash');
  const [gcashRef, setGcashRef] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(
    null,
  );
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [qrImageError, setQrImageError] = useState(false);
  const [submittingBalance, setSubmittingBalance] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Admin inline approve/reject state
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);

  // Admin manual cash/COD/refund recorder state
  const [showRecordForm, setShowRecordForm] = useState(false);
  const [recordMode, setRecordMode] = useState<'Balance Adjustment' | 'Refund'>(
    normalizedPayStatus === 'Refund Due' ? 'Refund' : 'Balance Adjustment',
  );
  const [recordMethod, setRecordMethod] = useState<LedgerPaymentMethod>('Cash');
  const [recordAmount, setRecordAmount] = useState('');
  const [recordNote, setRecordNote] = useState('');
  const [savingRecord, setSavingRecord] = useState(false);

  useEffect(() => {
    return () => {
      if (receiptPreviewUrl) {
        URL.revokeObjectURL(receiptPreviewUrl);
      }
    };
  }, [receiptPreviewUrl]);

  const openRecordPanel = (mode: 'Balance Adjustment' | 'Refund') => {
    setRecordMode(mode);
    const defaultAmt =
      mode === 'Refund'
        ? refundDue
        : remainingBalance > 0
          ? remainingBalance
          : total;
    setRecordAmount(defaultAmt > 0 ? String(roundCurrency(defaultAmt)) : '');
    setRecordMethod(
      mode === 'Refund'
        ? 'GCash'
        : order.service_mode === 'walk_in'
          ? 'Cash'
          : 'COD',
    );
    setRecordNote(
      mode === 'Refund'
        ? 'Refund returned for lighter verified shop weight.'
        : 'Collected remaining balance at shop counter / delivery.',
    );
    setShowRecordForm(true);
  };

  // Customer file selection handlers
  const handleSelectFile = (file: File | null) => {
    setReceiptError(null);
    if (!file) return;
    const err = validateReceiptFile(file);
    if (err) {
      setReceiptError(err);
      toast.error('Invalid Receipt Image', err);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setReceiptFile(file);
    setReceiptPreviewUrl(URL.createObjectURL(file));
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleSelectFile(event.target.files?.[0] ?? null);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (submittingBalance) return;
    handleSelectFile(event.dataTransfer.files?.[0] ?? null);
  };

  const handleRemoveFile = () => {
    setReceiptFile(null);
    setReceiptPreviewUrl(null);
    setReceiptError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Customer submits GCash balance receipt
  const handleSubmitGcashBalance = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (isGuest) {
      onGuestAction?.('Upload GCash Receipt');
      return;
    }
    if (!currentUserId || remainingBalance <= 0) return;

    if (!receiptFile) {
      const msg =
        'Please upload a screenshot of your GCash balance payment receipt.';
      setReceiptError(msg);
      toast.error('Receipt Required', msg);
      return;
    }

    setSubmittingBalance(true);
    setReceiptError(null);

    const sanitized = sanitizeReceiptFileName(receiptFile.name);
    const storagePath = `${currentUserId}/${Date.now()}-${sanitized}`;

    const { error: uploadError } = await supabase.storage
      .from('payment-receipts')
      .upload(storagePath, receiptFile, {
        cacheControl: '3600',
        upsert: false,
        contentType: receiptFile.type || undefined,
      });

    if (uploadError) {
      setSubmittingBalance(false);
      setReceiptError(`Upload failed: ${uploadError.message}`);
      toast.error('Receipt Upload Failed', uploadError.message);
      return;
    }

    const { error: insertError } = await supabase
      .from('order_payments')
      .insert({
        order_id: order.id,
        submitted_by: currentUserId,
        payment_method: 'GCash',
        payment_type: 'Balance Adjustment',
        amount: remainingBalance,
        reference_number: gcashRef.trim() || null,
        receipt_url: storagePath,
        status: 'Pending',
        notes: 'Customer submitted GCash receipt for remaining weigh-in balance.',
      });

    setSubmittingBalance(false);

    if (insertError) {
      await supabase.storage.from('payment-receipts').remove([storagePath]);
      setReceiptError(insertError.message);
      toast.error('Submission Failed', insertError.message);
      return;
    }

    handleRemoveFile();
    setGcashRef('');
    toast.success(
      'Balance Receipt Submitted',
      `Your GCash receipt for ${formatPHP(remainingBalance)} is now pending admin verification.`,
    );
    await onPaymentsChanged();
  };

  // Customer chooses COD on Delivery for remaining balance
  const handleScheduleCodBalance = async () => {
    if (isGuest) {
      onGuestAction?.('Schedule COD Balance');
      return;
    }
    if (!currentUserId || remainingBalance <= 0) return;
    setSubmittingBalance(true);

    const { error } = await supabase.from('order_payments').insert({
      order_id: order.id,
      submitted_by: currentUserId,
      payment_method: 'COD',
      payment_type: 'Balance Adjustment',
      amount: remainingBalance,
      status: 'Pending',
      notes: 'Customer opted to settle remaining weigh-in balance via COD on delivery.',
    });

    setSubmittingBalance(false);

    if (error) {
      toast.error('Could Not Schedule COD', error.message);
      return;
    }

    toast.success(
      'COD Balance Scheduled',
      `Our rider will collect ${formatPHP(remainingBalance)} in cash upon delivery.`,
    );
    await onPaymentsChanged();
  };

  // Admin approves or rejects an individual ledger entry
  const handleAdminPaymentDecision = async (
    payment: OrderPayment,
    nextStatus: 'Approved' | 'Rejected',
  ) => {
    if (!isAdmin || !currentUserId) return;
    setBusyPaymentId(payment.id);

    const { error } = await supabase
      .from('order_payments')
      .update({
        status: nextStatus,
        verified_by: currentUserId,
        verified_at: new Date().toISOString(),
      })
      .eq('id', payment.id);

    setBusyPaymentId(null);

    if (error) {
      toast.error('Ledger Update Failed', error.message);
      return;
    }

    toast.success(
      nextStatus === 'Approved' ? 'Payment Approved' : 'Payment Rejected',
      nextStatus === 'Approved'
        ? `Approved ${formatPHP(payment.amount)} (${payment.payment_type}). Order balance reconciled automatically.`
        : `Marked ${formatPHP(payment.amount)} entry as Rejected.`,
    );
    await onPaymentsChanged();
  };

  // Admin directly records Cash/COD collected or Refund issued
  const handleRecordManualPayment = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!isAdmin || !currentUserId) return;

    const parsed = Number(recordAmount.trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error('Invalid Amount', 'Please enter an amount greater than 0.');
      return;
    }

    const cleanAmount = roundCurrency(parsed);
    setSavingRecord(true);

    const { error } = await supabase.from('order_payments').insert({
      order_id: order.id,
      submitted_by: currentUserId,
      payment_method: recordMethod,
      payment_type:
        recordMode === 'Refund'
          ? 'Refund'
          : amountPaid <= 0
            ? 'Initial'
            : 'Balance Adjustment',
      amount: cleanAmount,
      status: 'Approved',
      verified_by: currentUserId,
      verified_at: new Date().toISOString(),
      notes: recordNote.trim() || null,
    });

    setSavingRecord(false);

    if (error) {
      toast.error('Failed to Record Entry', error.message);
      return;
    }

    setShowRecordForm(false);
    toast.success(
      recordMode === 'Refund' ? 'Refund Recorded' : 'Payment Recorded',
      recordMode === 'Refund'
        ? `Recorded ${formatPHP(cleanAmount)} refund via ${recordMethod}.`
        : `Recorded ${formatPHP(cleanAmount)} collected via ${recordMethod}.`,
    );
    await onPaymentsChanged();
  };

  return (
    <div className="space-y-6 print:hidden">
      {/* ====================================================================
          ADMIN SAFEGUARD ALERTS (Delivery Hold / Rider COD Balance Collection)
      ==================================================================== */}
      {isAdmin && releaseBlocked && remainingBalance > 0 && (
        <div
          role="alert"
          className="glass-panel flex items-start gap-3 rounded-3xl border-rose-200/90 bg-rose-50/75 px-5 py-4 text-xs text-rose-800 sm:px-6"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-[#1D1D1F]">
              Delivery &amp; Release Hold Active
            </p>
            <p className="mt-1 leading-relaxed text-[#3A3A3C]">
              Remaining balance of{' '}
              <strong className="font-extrabold text-rose-700 tabular-nums">
                {formatPHP(remainingBalance)}
              </strong>{' '}
              must be settled (or a COD balance collection scheduled) before
              advancing this order to <strong>Out for Delivery</strong> or{' '}
              <strong>Completed</strong>.
            </p>
          </div>
        </div>
      )}

      {isAdmin && pendingCodBalance && (
        <div
          role="status"
          className="glass-panel flex flex-col gap-3 rounded-3xl border-amber-300/80 bg-amber-50/75 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600">
              <Banknote className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#1D1D1F]">
                Collect{' '}
                <span className="tabular-nums text-amber-700">
                  {formatPHP(pendingCodBalance.amount)}
                </span>{' '}
                COD Balance on Delivery
              </p>
              <p className="mt-0.5 text-xs text-[#3A3A3C]">
                Customer scheduled COD settlement for the weigh-in difference.
                Release to Out for Delivery is permitted; approve the entry
                below once the rider collects cash.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          CUSTOMER ACTION CARD: Partial Balance Settlement (when Partial)
      ==================================================================== */}
      {!isAdmin &&
        isOwner &&
        (normalizedPayStatus === 'Partial' ||
          (amountPaid > 0 && total > amountPaid)) &&
        remainingBalance > 0 && (
          <section
            aria-label="Settle Remaining Weigh-In Balance"
            className="glass-panel glass-panel-dense rounded-3xl border-amber-300/75 p-5 sm:p-6 lg:p-7"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/70 pb-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600">
                  <Scale className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                    Weight Verified — Balance Due (Delivery Held Until Settled)
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6E6E73]">
                    Your garments were weighed on our shop scale. Please settle
                    the remaining difference below so we can release delivery.
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-rose-50 px-3 py-1 font-sans text-xs font-extrabold text-rose-700 ring-1 ring-inset ring-rose-600/25 tabular-nums">
                Due: {formatPHP(remainingBalance)}
              </span>
            </div>

            {/* Shop Weigh-In Note */}
            {order.weight_adjustment_note?.trim() && (
              <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/75 px-3.5 py-2.5 text-xs leading-relaxed text-[#3A3A3C]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <span className="font-bold text-[#1D1D1F]">
                    Shop Weigh-In Note:{' '}
                  </span>
                  <span>{order.weight_adjustment_note.trim()}</span>
                </div>
              </div>
            )}

            {/* 3-Column Balance Breakdown */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200/75 bg-white/75 px-4 py-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                  New Actual Total
                </span>
                <span className="mt-0.5 block font-sans text-lg font-extrabold text-[#1D1D1F] tabular-nums">
                  {formatPHP(total)}
                </span>
              </div>
              <div className="rounded-2xl border border-slate-200/75 bg-white/75 px-4 py-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                  Already Paid
                </span>
                <span className="mt-0.5 block font-sans text-lg font-extrabold text-emerald-700 tabular-nums">
                  {formatPHP(amountPaid)}
                </span>
              </div>
              <div className="rounded-2xl border border-rose-200/80 bg-rose-50/75 px-4 py-3">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-rose-700">
                  Remaining Balance
                </span>
                <span className="mt-0.5 block font-sans text-lg font-extrabold text-rose-700 tabular-nums">
                  {formatPHP(remainingBalance)}
                </span>
              </div>
            </div>

            {/* Pending Balance Already Submitted vs Settlement Options */}
            {pendingBalancePayment ? (
              <div className="mt-5 rounded-2xl border border-[#007AFF]/25 bg-[#007AFF]/[0.07] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#007AFF]" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1D1D1F]">
                        {pendingBalancePayment.payment_method === 'COD'
                          ? 'COD Balance Settlement Scheduled'
                          : 'Balance Payment Pending Admin Verification'}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#3A3A3C]">
                        {pendingBalancePayment.payment_method === 'COD' ? (
                          <>
                            Our rider will collect{' '}
                            <strong className="font-bold tabular-nums">
                              {formatPHP(pendingBalancePayment.amount)}
                            </strong>{' '}
                            in cash upon delivery.
                          </>
                        ) : (
                          <>
                            Your GCash receipt for{' '}
                            <strong className="font-bold tabular-nums">
                              {formatPHP(pendingBalancePayment.amount)}
                            </strong>
                            {pendingBalancePayment.reference_number
                              ? ` (Ref: ${pendingBalancePayment.reference_number})`
                              : ''}{' '}
                            is awaiting shop verification.
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {pendingBalancePayment.receipt_url && (
                    <button
                      type="button"
                      onClick={() =>
                        onViewPaymentReceipt(pendingBalancePayment)
                      }
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#007AFF]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#007AFF] shadow-2xs transition-all hover:bg-slate-50 active:scale-[0.97]"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      View Uploaded Receipt
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-5">
                {/* Method Switcher */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={submittingBalance}
                    onClick={() => setSettleMethod('GCash')}
                    aria-pressed={settleMethod === 'GCash'}
                    className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-left transition-all active:scale-[0.97] ${
                      settleMethod === 'GCash'
                        ? 'border-[#007AFF] bg-[#007AFF]/[0.08] ring-2 ring-[#007AFF]/20'
                        : 'border-slate-200/85 bg-white/80 hover:bg-white'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        settleMethod === 'GCash'
                          ? 'bg-[#007AFF] text-white'
                          : 'bg-slate-100 text-[#6E6E73]'
                      }`}
                    >
                      <Smartphone className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-[#1D1D1F]">
                        Pay Balance via GCash
                      </span>
                      <span className="block truncate text-[11px] text-[#6E6E73]">
                        Scan QR &amp; upload receipt
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={submittingBalance}
                    onClick={() => setSettleMethod('COD')}
                    aria-pressed={settleMethod === 'COD'}
                    className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-left transition-all active:scale-[0.97] ${
                      settleMethod === 'COD'
                        ? 'border-[#007AFF] bg-[#007AFF]/[0.08] ring-2 ring-[#007AFF]/20'
                        : 'border-slate-200/85 bg-white/80 hover:bg-white'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        settleMethod === 'COD'
                          ? 'bg-[#007AFF] text-white'
                          : 'bg-slate-100 text-[#6E6E73]'
                      }`}
                    >
                      <Banknote className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-[#1D1D1F]">
                        Settle Balance via COD on Delivery
                      </span>
                      <span className="block truncate text-[11px] text-[#6E6E73]">
                        Pay rider exact cash at doorstep
                      </span>
                    </div>
                  </button>
                </div>

                {/* Settlement Panel */}
                <AnimatePresence mode="wait" initial={false}>
                  {settleMethod === 'GCash' ? (
                    <motion.form
                      key="settle-gcash-form"
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: 6 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: -6 }
                      }
                      transition={{ duration: 0.2, ease: APPLE_EASE }}
                      onSubmit={(e) => void handleSubmitGcashBalance(e)}
                      className="mt-4 space-y-4 rounded-2xl border border-[#007AFF]/20 bg-white/75 p-4 sm:p-5"
                    >
                      {/* Centered QR inside permanent solid pure-white quiet-zone */}
                      <div className="flex flex-col items-center text-center">
                        <div className="qr-safe-white w-full max-w-[190px] rounded-2xl bg-white p-3 shadow-md ring-1 ring-slate-200/70">
                          {qrImageError ? (
                            <div className="qr-safe-white flex aspect-square w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white p-3 text-center">
                              <QrCode className="h-10 w-10 text-[#007AFF]" />
                              <p className="mt-2 text-[11px] font-semibold text-[#1D1D1F]">
                                GCash QR Code
                              </p>
                              <p className="mt-0.5 text-[10px] text-[#6E6E73]">
                                /images/gcash-qr.png
                              </p>
                            </div>
                          ) : (
                            <img
                              src={GCASH_QR_SRC}
                              alt="FreshPress GCash QR Code"
                              onError={() => setQrImageError(true)}
                              className="aspect-square w-full rounded-xl bg-white object-contain"
                            />
                          )}
                        </div>
                        <p className="mt-2.5 text-xs text-[#3A3A3C]">
                          Scan &amp; pay remaining balance:{' '}
                          <span className="font-sans font-extrabold text-[#007AFF] tabular-nums">
                            {formatPHP(remainingBalance)}
                          </span>
                        </p>
                      </div>

                      {/* Reference Number */}
                      <div>
                        <label
                          htmlFor="balance-gcash-ref"
                          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                        >
                          <Hash className="h-3.5 w-3.5 text-[#007AFF]" />
                          GCash Reference Number{' '}
                          <span className="font-normal normal-case">
                            (optional)
                          </span>
                        </label>
                        <input
                          id="balance-gcash-ref"
                          type="text"
                          maxLength={64}
                          disabled={submittingBalance}
                          value={gcashRef}
                          onChange={(e) => setGcashRef(e.target.value)}
                          placeholder="e.g., 1002 9876 5432"
                          className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 font-sans text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] tabular-nums transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                        />
                      </div>

                      {/* Receipt Dropzone */}
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="balance-gcash-receipt"
                            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                          >
                            <UploadCloud className="h-3.5 w-3.5 text-[#007AFF]" />
                            Upload Balance Receipt{' '}
                            <span className="text-rose-500">*</span>
                          </label>
                          <span className="text-[10.5px] text-[#6E6E73]">
                            JPG, PNG, WEBP &middot; max 5MB
                          </span>
                        </div>

                        <input
                          ref={fileInputRef}
                          id="balance-gcash-receipt"
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          disabled={submittingBalance}
                          onChange={handleFileChange}
                          className="sr-only"
                        />

                        {receiptFile && receiptPreviewUrl ? (
                          <div className="mt-2 rounded-2xl border border-[#007AFF]/25 bg-white/90 p-3">
                            <div className="flex items-center gap-3">
                              <img
                                src={receiptPreviewUrl}
                                alt="Selected balance receipt preview"
                                className="h-16 w-16 shrink-0 rounded-xl border border-slate-200/80 bg-slate-50 object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-[#1D1D1F]">
                                  {receiptFile.name}
                                </p>
                                <p className="mt-0.5 text-[11px] text-[#6E6E73] tabular-nums">
                                  {formatFileSize(receiptFile.size)} &middot;
                                  Ready to submit
                                </p>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    disabled={submittingBalance}
                                    onClick={() =>
                                      fileInputRef.current?.click()
                                    }
                                    className="rounded-xl border border-slate-200/90 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F] transition hover:bg-slate-50 active:scale-[0.97]"
                                  >
                                    Change
                                  </button>
                                  <button
                                    type="button"
                                    disabled={submittingBalance}
                                    onClick={handleRemoveFile}
                                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50 active:scale-[0.97]"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    Remove
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (!submittingBalance) setIsDragging(true);
                            }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={handleDrop}
                            onClick={() => {
                              if (!submittingBalance)
                                fileInputRef.current?.click();
                            }}
                            role="button"
                            tabIndex={submittingBalance ? -1 : 0}
                            onKeyDown={(e) => {
                              if (
                                !submittingBalance &&
                                (e.key === 'Enter' || e.key === ' ')
                              ) {
                                e.preventDefault();
                                fileInputRef.current?.click();
                              }
                            }}
                            className={`mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-5 text-center transition-all ${
                              receiptError
                                ? 'border-rose-300 bg-rose-50/50'
                                : isDragging
                                  ? 'border-[#007AFF] bg-[#007AFF]/[0.08]'
                                  : 'border-slate-300/85 bg-white/80 hover:border-[#007AFF]/50 hover:bg-white'
                            }`}
                          >
                            <UploadCloud className="h-6 w-6 text-[#007AFF]" />
                            <p className="mt-2 text-xs font-bold text-[#1D1D1F]">
                              Click to upload or drag &amp; drop balance receipt
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#6E6E73]">
                              JPG, PNG, or WEBP up to 5 MB
                            </p>
                          </div>
                        )}

                        {receiptError && (
                          <p
                            role="alert"
                            className="mt-2 flex items-start gap-1.5 text-[11.5px] font-medium text-rose-600"
                          >
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{receiptError}</span>
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={submittingBalance || !receiptFile}
                        className="btn-apple-blue flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {submittingBalance ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Uploading Balance Receipt...</span>
                          </>
                        ) : (
                          <>
                            <UploadCloud className="h-4 w-4" />
                            <span>
                              Submit GCash Balance ({formatPHP(remainingBalance)}
                              )
                            </span>
                          </>
                        )}
                      </button>
                    </motion.form>
                  ) : (
                    <motion.div
                      key="settle-cod-panel"
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: 6 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: -6 }
                      }
                      transition={{ duration: 0.2, ease: APPLE_EASE }}
                      className="mt-4 rounded-2xl border border-slate-200/80 bg-white/75 p-4 sm:p-5"
                    >
                      <p className="text-xs leading-relaxed text-[#3A3A3C]">
                        Prefer to pay cash at your doorstep? Confirm COD
                        settlement so our shop can release your laundry and
                        instruct the rider to collect the exact remaining{' '}
                        <strong className="font-extrabold text-[#1D1D1F] tabular-nums">
                          {formatPHP(remainingBalance)}
                        </strong>{' '}
                        upon delivery.
                      </p>
                      <button
                        type="button"
                        disabled={submittingBalance}
                        onClick={() => void handleScheduleCodBalance()}
                        className="btn-apple-blue mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {submittingBalance ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Scheduling COD Settlement...</span>
                          </>
                        ) : (
                          <>
                            <Banknote className="h-4 w-4" />
                            <span>
                              Confirm COD Balance ({formatPHP(remainingBalance)}
                              ) on Delivery
                            </span>
                          </>
                        )}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </section>
        )}

      {/* ====================================================================
          REFUND DUE INFO CARD (Lighter Actual Weight)
      ==================================================================== */}
      {normalizedPayStatus === 'Refund Due' && refundDue > 0 && (
        <section
          aria-label="Refund Due Information"
          className="glass-panel rounded-3xl border-sky-200/90 p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-600">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-[#1D1D1F]">
                  Lighter Verified Weight — Refund Due
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#3A3A3C]">
                  Your verified shop weight total is{' '}
                  <strong className="font-bold text-[#1D1D1F] tabular-nums">
                    {formatPHP(total)}
                  </strong>
                  , and you have already paid{' '}
                  <strong className="font-bold text-emerald-700 tabular-nums">
                    {formatPHP(amountPaid)}
                  </strong>
                  . Your excess payment of{' '}
                  <strong className="font-extrabold text-sky-700 tabular-nums">
                    {formatPHP(refundDue)}
                  </strong>{' '}
                  will be refunded upon delivery or via GCash.
                </p>
                {order.weight_adjustment_note?.trim() && (
                  <p className="mt-2 text-xs italic text-[#6E6E73]">
                    Weigh-In Note: {order.weight_adjustment_note.trim()}
                  </p>
                )}
              </div>
            </div>

            <span className="shrink-0 rounded-full bg-sky-50 px-3 py-1 font-sans text-xs font-extrabold text-sky-700 ring-1 ring-inset ring-sky-600/25 tabular-nums">
              Refund: {formatPHP(refundDue)}
            </span>
          </div>
        </section>
      )}

      {/* ====================================================================
          PAYMENT HISTORY & RECEIPTS LEDGER (order_payments)
      ==================================================================== */}
      <section
        aria-label="Payment History and Receipts Ledger"
        className="glass-panel rounded-3xl p-5 sm:p-6 lg:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF] ring-1 ring-[#007AFF]/15">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                Payment History &amp; Receipts Ledger
              </h2>
              <p className="text-xs text-[#6E6E73] tabular-nums">
                Paid {formatPHP(amountPaid)} of {formatPHP(total)}
                {remainingBalance > 0
                  ? ` · Remaining: ${formatPHP(remainingBalance)}`
                  : refundDue > 0
                    ? ` · Refund Due: ${formatPHP(refundDue)}`
                    : ' · Settled'}
              </p>
            </div>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              {normalizedPayStatus === 'Refund Due' && refundDue > 0 && (
                <button
                  type="button"
                  onClick={() => openRecordPanel('Refund')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/90 bg-sky-50/90 px-3 py-2 text-xs font-semibold text-sky-700 transition-all hover:bg-sky-100 active:scale-[0.97]"
                >
                  <Banknote className="h-3.5 w-3.5" />
                  Record Refund Issued
                </button>
              )}
              {normalizedPayStatus !== 'Paid' &&
                normalizedPayStatus !== 'Refund Due' && (
                  <button
                    type="button"
                    onClick={() => openRecordPanel('Balance Adjustment')}
                    className="btn-apple-blue inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold active:scale-[0.97]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Record Cash / COD Collected
                  </button>
                )}
            </div>
          )}
        </div>

        {/* Admin Inline Manual Cash / COD / Refund Recorder */}
        <AnimatePresence>
          {isAdmin && showRecordForm && (
            <motion.form
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, height: 0 }
              }
              animate={{ opacity: 1, height: 'auto' }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, height: 0 }
              }
              transition={{ duration: 0.2, ease: APPLE_EASE }}
              onSubmit={(e) => void handleRecordManualPayment(e)}
              className="mt-4 overflow-hidden rounded-2xl border border-[#007AFF]/20 bg-white/80 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#007AFF]">
                  {recordMode === 'Refund'
                    ? 'Record Approved Refund Payout'
                    : 'Record Counter Cash / COD Collected'}
                </p>
                <button
                  type="button"
                  onClick={() => setShowRecordForm(false)}
                  className="text-xs font-semibold text-[#6E6E73] hover:text-[#1D1D1F]"
                >
                  Cancel
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="admin-record-amount"
                    className="block text-[11px] font-semibold text-[#6E6E73]"
                  >
                    Amount (₱)
                  </label>
                  <input
                    id="admin-record-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    disabled={savingRecord}
                    value={recordAmount}
                    onChange={(e) => setRecordAmount(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2 font-sans text-sm font-bold text-[#1D1D1F] tabular-nums focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-record-method"
                    className="block text-[11px] font-semibold text-[#6E6E73]"
                  >
                    Method
                  </label>
                  <select
                    id="admin-record-method"
                    disabled={savingRecord}
                    value={recordMethod}
                    onChange={(e) =>
                      setRecordMethod(e.target.value as LedgerPaymentMethod)
                    }
                    className="mt-1 block w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2 text-sm font-semibold text-[#1D1D1F] focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                  >
                    <option value="Cash">Cash (Shop Counter)</option>
                    <option value="COD">COD (Rider Collected)</option>
                    <option value="GCash">GCash</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="admin-record-note"
                    className="block text-[11px] font-semibold text-[#6E6E73]"
                  >
                    Note (optional)
                  </label>
                  <input
                    id="admin-record-note"
                    type="text"
                    maxLength={200}
                    disabled={savingRecord}
                    value={recordNote}
                    onChange={(e) => setRecordNote(e.target.value)}
                    placeholder="e.g., Paid at counter"
                    className="mt-1 block w-full rounded-xl border border-slate-200/90 bg-white px-3 py-2 text-sm text-[#1D1D1F] focus:border-[#007AFF] focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-3 flex justify-end">
                <button
                  type="submit"
                  disabled={savingRecord}
                  className="btn-apple-blue inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold active:scale-[0.97] disabled:opacity-60"
                >
                  {savingRecord ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  Save Approved Entry
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Ledger Entries */}
        {payments.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300/80 bg-white/60 px-4 py-8 text-center">
            <p className="text-sm font-semibold text-[#1D1D1F]">
              No payment ledger entries recorded yet
            </p>
            <p className="mt-1 text-xs text-[#6E6E73]">
              Uploaded GCash receipts, COD balance settlements, and shop cash
              collections will appear here automatically.
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {payments.map((entry, idx) => {
              const statusMeta = ORDER_PAYMENT_STATUS_META[entry.status];
              const isBusy = busyPaymentId === entry.id;
              const isRefund = entry.payment_type === 'Refund';

              return (
                <li
                  key={entry.id}
                  className="rounded-2xl border border-slate-200/75 bg-white/80 p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-slate-900/[0.06] px-2 py-0.5 font-sans text-[11px] font-bold text-[#1D1D1F] tabular-nums">
                          #{idx + 1}
                        </span>
                        <span className="text-sm font-bold text-[#1D1D1F]">
                          {entry.payment_type}
                        </span>
                        <span className="text-xs font-medium text-[#6E6E73]">
                          &middot; {entry.payment_method}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6E6E73] tabular-nums">
                        <span>{formatDateTime(entry.created_at)}</span>
                        {entry.reference_number?.trim() && (
                          <span className="font-medium text-[#3A3A3C]">
                            Ref: {entry.reference_number.trim()}
                          </span>
                        )}
                      </div>

                      {entry.notes?.trim() && (
                        <p className="mt-1.5 break-words text-xs text-[#3A3A3C]">
                          {entry.notes.trim()}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end">
                      <span
                        className={`font-sans text-base font-extrabold tracking-tight tabular-nums ${
                          isRefund ? 'text-sky-700' : 'text-[#1D1D1F]'
                        }`}
                      >
                        {isRefund ? '−' : ''}
                        {formatPHP(entry.amount)}
                      </span>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {entry.receipt_url && (
                          <button
                            type="button"
                            onClick={() => onViewPaymentReceipt(entry)}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#007AFF]/25 bg-[#007AFF]/[0.08] px-2.5 py-1.5 text-[11px] font-semibold text-[#007AFF] transition-all hover:bg-[#007AFF]/15 active:scale-[0.97]"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            View Receipt
                          </button>
                        )}

                        {isAdmin && entry.status === 'Pending' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleAdminPaymentDecision(
                                  entry,
                                  'Approved',
                                )
                              }
                              className="btn-apple-blue inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold active:scale-[0.97] disabled:opacity-60"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleAdminPaymentDecision(
                                  entry,
                                  'Rejected',
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 transition-all hover:bg-rose-50 active:scale-[0.97] disabled:opacity-60"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
