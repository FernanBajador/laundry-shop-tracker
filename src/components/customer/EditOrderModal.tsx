import { useEffect, useState, type FormEvent } from 'react';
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

  if (!open || !order) return null;

  const isPickupDelivery = order.service_mode === 'pickup_delivery';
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-order-modal-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Pencil className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="edit-order-modal-title"
                className="text-base font-semibold text-slate-900"
              >
                Edit Pending Order
              </h3>
              <p className="text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-700">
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
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {displayError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{displayError}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-4 space-y-4">
          {isPickupDelivery ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="edit-pickup-address"
                  className="flex items-center gap-1.5 text-sm font-medium text-slate-700"
                >
                  <MapPin className="h-4 w-4 text-sky-600" />
                  Pick-up &amp; delivery address <span className="text-rose-500">*</span>
                </label>
                {defaultAddress && pickupAddress.trim() !== defaultAddress.trim() && (
                  <button
                    type="button"
                    onClick={() => setPickupAddress(defaultAddress)}
                    className="text-xs font-semibold text-sky-600 transition hover:text-sky-700"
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
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
              />
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
              <Store className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              <span>
                This is a <strong className="font-semibold text-slate-800">Walk-In Drop-Off</strong>{' '}
                order. Bring your garments directly to the FreshPress Laundry Shop Front Desk on
                your scheduled date.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-pickup-date"
                className="flex items-center gap-1.5 text-sm font-medium text-slate-700"
              >
                <Calendar className="h-4 w-4 text-sky-600" />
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
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="edit-preferred-time"
                className="flex items-center gap-1.5 text-sm font-medium text-slate-700"
              >
                <Clock className="h-4 w-4 text-sky-600" />
                Preferred time
              </label>
              <input
                id="edit-preferred-time"
                type="time"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-care-notes"
              className="flex items-center gap-1.5 text-sm font-medium text-slate-700"
            >
              <FileText className="h-4 w-4 text-sky-600" />
              Special garment care notes
            </label>
            <textarea
              id="edit-care-notes"
              rows={3}
              maxLength={500}
              value={careNotes}
              onChange={(e) => setCareNotes(e.target.value)}
              placeholder="Optional: separate whites, hypoallergenic detergent, gentle dry..."
              className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
