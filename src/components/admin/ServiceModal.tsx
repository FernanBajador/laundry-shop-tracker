import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, Pencil, PlusCircle, X } from 'lucide-react';
import type { Service, ServiceCategory, UnitType } from '../../types/database';

const UNIT_TYPES: readonly UnitType[] = ['kg', 'piece', 'load'];

export interface ServiceFormValues {
  name: string;
  category_id: string;
  unit_type: UnitType;
  price_per_unit: number;
  is_active: boolean;
}

interface ServiceModalProps {
  open: boolean;
  editingService: Service | null;
  categories: ServiceCategory[];
  saving: boolean;
  serverError: string | null;
  onSubmit: (values: ServiceFormValues) => Promise<void>;
  onClose: () => void;
}

export default function ServiceModal({
  open,
  editingService,
  categories,
  saving,
  serverError,
  onSubmit,
  onClose,
}: ServiceModalProps) {
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [unitType, setUnitType] = useState<UnitType>('kg');
  const [priceInput, setPriceInput] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(editingService?.name ?? '');
    setCategoryId(editingService?.category_id ?? categories[0]?.id ?? '');
    setUnitType(editingService?.unit_type ?? 'kg');
    setPriceInput(
      editingService ? String(Number(editingService.price_per_unit)) : '',
    );
    setIsActive(editingService?.is_active ?? true);
    setValidationError(null);
  }, [open, editingService, categories]);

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

  if (!open) return null;

  const isEdit = Boolean(editingService);
  const displayError = validationError ?? serverError;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError('Service name is required.');
      return;
    }

    if (!categoryId) {
      setValidationError('Please select a service category.');
      return;
    }

    if (!UNIT_TYPES.includes(unitType)) {
      setValidationError('Unit type must be kg, piece, or load.');
      return;
    }

    const parsedPrice = Number(priceInput);
    if (!priceInput.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setValidationError('Price per unit must be a number greater than 0.');
      return;
    }

    await onSubmit({
      name: trimmedName,
      category_id: categoryId,
      unit_type: unitType,
      price_per_unit: Math.round(parsedPrice * 100) / 100,
      is_active: isActive,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-modal-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              {isEdit ? <Pencil className="h-4 w-4" /> : <PlusCircle className="h-4 w-4" />}
            </div>
            <div>
              <h3
                id="service-modal-title"
                className="text-base font-semibold text-slate-900"
              >
                {isEdit ? 'Edit Laundry Service' : 'Add Laundry Service'}
              </h3>
              <p className="text-xs text-slate-500">
                Configure pricing, billing unit, and availability in the catalog.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close modal"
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
          <div>
            <label
              htmlFor="service-name"
              className="block text-sm font-medium text-slate-700"
            >
              Service name <span className="text-rose-500">*</span>
            </label>
            <input
              id="service-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Wash, Dry & Fold"
              className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="service-category"
              className="block text-sm font-medium text-slate-700"
            >
              Category <span className="text-rose-500">*</span>
            </label>
            <select
              id="service-category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
            >
              <option value="" disabled>
                Select a category
              </option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="service-unit-type"
                className="block text-sm font-medium text-slate-700"
              >
                Unit type <span className="text-rose-500">*</span>
              </label>
              <select
                id="service-unit-type"
                required
                value={unitType}
                onChange={(e) => setUnitType(e.target.value as UnitType)}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
              >
                <option value="kg">Per Kilogram (kg)</option>
                <option value="piece">Per Piece (piece)</option>
                <option value="load">Per Load (load)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="service-price"
                className="block text-sm font-medium text-slate-700"
              >
                Price per unit (₱) <span className="text-rose-500">*</span>
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-semibold text-slate-500">
                  ₱
                </span>
                <input
                  id="service-price"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  placeholder="0.00"
                  className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <div>
              <span className="block text-sm font-medium text-slate-800">
                Active in customer catalog
              </span>
              <span className="block text-xs text-slate-500">
                Inactive services remain preserved for past orders but hidden from new bookings.
              </span>
            </div>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="ml-3 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
          </label>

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
              disabled={saving || categories.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? 'Save Changes' : 'Create Service'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
