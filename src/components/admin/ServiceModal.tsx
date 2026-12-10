import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, Loader2, Pencil, PlusCircle, X } from 'lucide-react';
import type { Service, ServiceCategory, UnitType } from '../../types/database';
import { SPRING_SNAPPY } from '../../utils/motion';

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
  const prefersReducedMotion = useReducedMotion();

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
    if (
      !priceInput.trim() ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice <= 0
    ) {
      setValidationError('Price per unit must be a positive number greater than 0.');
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
    <AnimatePresence>
      {open && (
        <motion.div
          key="service-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="service-modal-title"
          onClick={() => {
            if (!saving) onClose();
          }}
        >
          <motion.div
            key="service-modal-panel"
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
            className="glass-panel w-full max-w-lg rounded-[24px] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0071E3]/12 text-[#0071E3]">
                  {isEdit ? (
                    <Pencil className="h-4 w-4" />
                  ) : (
                    <PlusCircle className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <h3
                    id="service-modal-title"
                    className="font-display text-base font-bold tracking-tight text-[#1D1D1F]"
                  >
                    {isEdit ? 'Edit Laundry Service' : 'Add Laundry Service'}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6E6E73]">
                    Configure pricing, billing unit, and availability in the
                    catalog.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                aria-label="Close modal"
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
              <div>
                <label
                  htmlFor="service-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#6E6E73]"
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
                  className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="service-category"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#6E6E73]"
                >
                  Category <span className="text-rose-500">*</span>
                </label>
                <select
                  id="service-category"
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-sm font-medium text-[#1D1D1F] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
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
                    className="block text-xs font-semibold uppercase tracking-wider text-[#6E6E73]"
                  >
                    Unit type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="service-unit-type"
                    required
                    value={unitType}
                    onChange={(e) => setUnitType(e.target.value as UnitType)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-sm font-medium text-[#1D1D1F] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                  >
                    <option value="kg">Per Kilogram (kg)</option>
                    <option value="piece">Per Piece (piece)</option>
                    <option value="load">Per Load (load)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="service-price"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#6E6E73]"
                  >
                    Price per unit (₱) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm font-bold text-[#6E6E73]">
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
                      className="block w-full rounded-xl border border-slate-200/90 bg-white/95 py-2.5 pr-3.5 pl-8 font-mono text-sm font-semibold text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/75 px-4 py-3">
                <div>
                  <span className="block text-sm font-semibold text-[#1D1D1F]">
                    Active in customer catalog
                  </span>
                  <span className="mt-0.5 block text-xs text-[#6E6E73]">
                    Inactive services stay preserved for past orders but hidden
                    from new bookings.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 shrink-0 rounded border-slate-300 text-[#0071E3] focus:ring-[#0071E3]"
                />
              </label>

              <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 px-4 py-2.5 text-sm font-semibold text-[#1D1D1F] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || categories.length === 0}
                  className="btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isEdit ? 'Save Changes' : 'Create Service'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
