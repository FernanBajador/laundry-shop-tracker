import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Calendar,
  Clock,
  FileText,
  Loader2,
  MapPin,
  Pencil,
  Store,
  X,
} from 'lucide-react';
import type { Order } from '../../types/database';
import {
  SERVICE_MODE_LABELS,
  decodeSpecialInstructions,
  encodeSpecialInstructions,
  getTodayLocalISODate,
} from '../../utils/orders';
import { SPRING_SNAPPY } from '../../utils/motion';

export interface EditOrderValues {
  pickup_address: string | null;
  pickup_date: string;
  special_instructions: string | null;
}

interface EditOrderModalProps {
  open: boolean;
  order: Order | null;
  defaultAddress?: string | null;
  saving: boolean;
  serverError: string | null;
  onSubmit: (values: EditOrderValues) => Promise<void>;
  onClose: () => void;
}

export default function EditOrderModal({
  open,
  order,
  defaultAddress,
  saving,
  serverError,
  onSubmit,
  onClose,
}: EditOrderModalProps) {
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupDate, setPickupDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [careNotes, setCareNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open || !order) return;
    const decoded = decodeSpecialInstructions(order.special_instructions);
    setPickupAddress(order.pickup_address ?? '');
    setPickupDate(order.pickup_date || getTodayLocalISODate());
    setPreferredTime(decoded.preferredTime);
    setCareNotes(decoded.careNotes);
    setValidationError(null);
  }, [open, order]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  const isVisible = open && Boolean(order);
  const isPickupDelivery = order?.service_mode === 'pickup_delivery';
  const displayError = validationError ?? serverError;
  const minDate = getTodayLocalISODate();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    const trimmedAddress = pickupAddress.trim();
    if (isPickupDelivery && !trimmedAddress) {
      setValidationError('Pick-up address is required for Pick-Up & Delivery orders.');
      return;
    }

    if (!pickupDate || !/^\d{4}-\d{2}-\d{2}$/.test(pickupDate)) {
      setValidationError('Please select a valid preferred date.');
      return;
    }

    await onSubmit({
      pickup_address: isPickupDelivery ? trimmedAddress : null,
      pickup_date: pickupDate,
      special_instructions: encodeSpecialInstructions(preferredTime, careNotes),
    });
  };

  return (
    <AnimatePresence>
      {isVisible && order && (
        <motion.div
          key="edit-order-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/35 p-4 backdrop-blur-sm dark:bg-black/65"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-order-modal-title"
          onClick={() => {
            if (!saving) onClose();
          }}
        >
          <motion.div
            key="edit-order-panel"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={SPRING_SNAPPY}
            className="glass-panel glass-panel-dense w-full max-w-lg rounded-3xl p-6 sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF]">
                  <Pencil className="h-4 w-4" />
                </div>
                <div>
                  <h3
                    id="edit-order-modal-title"
                    className="font-display text-base font-bold tracking-tight text-[#1D1D1F]"
                  >
                    Edit Pending Order
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6E6E73]">
                    <span className="font-mono font-semibold text-[#1D1D1F]">
                      {order.tracking_code}
                    </span>{' '}
                    &middot; {SERVICE_MODE_LABELS[order.service_mode]}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                aria-label="Close edit order modal"
                className="rounded-xl p-1.5 text-[#6E6E73] transition hover:bg-slate-200/60 hover:text-[#1D1D1F] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {displayError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200/90 bg-rose-50/90 px-3.5 py-2.5 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{displayError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
              className="mt-5 space-y-4"
            >
              {isPickupDelivery ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="edit-pickup-address"
                      className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#6E6E73]"
                    >
                      <MapPin className="h-3.5 w-3.5 text-[#0071E3]" />
                      Pick-up &amp; delivery address <span className="text-rose-500">*</span>
                    </label>
                    {defaultAddress &&
                      pickupAddress.trim() !== defaultAddress.trim() && (
                        <button
                          type="button"
                          onClick={() => setPickupAddress(defaultAddress)}
                          className="text-xs font-semibold text-[#0071E3] transition hover:text-[#005BB5]"
                        >
                          Use default address
                        </button>
                      )}
                  </div>
                  <textarea
                    id="edit-pickup-address"
                    rows={2}
                    required
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    placeholder="House/Unit No., Street, Barangay, City"
                    className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-2xl border border-[#0071E3]/15 bg-[#0071E3]/[0.06] px-3.5 py-3 text-xs leading-relaxed text-[#3A3A3C]">
                  <Store className="mt-0.5 h-4 w-4 shrink-0 text-[#0071E3]" />
                  <span>
                    This is a{' '}
                    <strong className="font-semibold text-[#1D1D1F]">
                      Walk-In Drop-Off
                    </strong>{' '}
                    order. Bring your garments directly to the FreshPress Laundry Shop Front Desk
                    on your scheduled date.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-pickup-date"
                    className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#6E6E73]"
                  >
                    <Calendar className="h-3.5 w-3.5 text-[#0071E3]" />
                    {isPickupDelivery ? 'Preferred pick-up date' : 'Preferred drop-off date'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="edit-pickup-date"
                    type="date"
                    required
                    min={order.pickup_date < minDate ? order.pickup_date : minDate}
                    value={pickupDate}
                    onChange={(e) => setPickupDate(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2.5 text-sm text-[#1D1D1F] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-preferred-time"
                    className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#6E6E73]"
                  >
                    <Clock className="h-3.5 w-3.5 text-[#0071E3]" />
                    Preferred time
                  </label>
                  <input
                    id="edit-preferred-time"
                    type="time"
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2.5 text-sm text-[#1D1D1F] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-care-notes"
                  className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#6E6E73]"
                >
                  <FileText className="h-3.5 w-3.5 text-[#0071E3]" />
                  Special garment care notes
                </label>
                <textarea
                  id="edit-care-notes"
                  rows={3}
                  maxLength={500}
                  value={careNotes}
                  onChange={(e) => setCareNotes(e.target.value)}
                  placeholder="Optional: separate whites, hypoallergenic detergent, gentle dry..."
                  className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                />
              </div>

              <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200/90 bg-white/90 px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Changes
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
