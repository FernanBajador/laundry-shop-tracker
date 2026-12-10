import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, FolderPlus, Loader2, Pencil, X } from 'lucide-react';
import type { ServiceCategory } from '../../types/database';
import { SPRING_SNAPPY } from '../../utils/motion';

export interface CategoryFormValues {
  name: string;
  description: string | null;
}

interface CategoryModalProps {
  open: boolean;
  editingCategory: ServiceCategory | null;
  existingNames: string[];
  saving: boolean;
  serverError: string | null;
  onSubmit: (values: CategoryFormValues) => Promise<void>;
  onClose: () => void;
}

export default function CategoryModal({
  open,
  editingCategory,
  existingNames,
  saving,
  serverError,
  onSubmit,
  onClose,
}: CategoryModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    setName(editingCategory?.name ?? '');
    setDescription(editingCategory?.description ?? '');
    setValidationError(null);
  }, [open, editingCategory]);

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

  const isEdit = Boolean(editingCategory);
  const displayError = validationError ?? serverError;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidationError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError('Category name is required.');
      return;
    }

    const normalizedCurrent = editingCategory?.name.trim().toLowerCase();
    const isDuplicate = existingNames.some(
      (existing) =>
        existing.trim().toLowerCase() === trimmedName.toLowerCase() &&
        existing.trim().toLowerCase() !== normalizedCurrent,
    );

    if (isDuplicate) {
      setValidationError(
        'A category with this name already exists. Please use a unique name.',
      );
      return;
    }

    await onSubmit({
      name: trimmedName,
      description: description.trim() || null,
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="category-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="category-modal-title"
          onClick={() => {
            if (!saving) onClose();
          }}
        >
          <motion.div
            key="category-modal-panel"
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
            className="glass-panel w-full max-w-md rounded-[24px] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200/70 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0071E3]/12 text-[#0071E3]">
                  {isEdit ? (
                    <Pencil className="h-4 w-4" />
                  ) : (
                    <FolderPlus className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <h3
                    id="category-modal-title"
                    className="font-display text-base font-bold tracking-tight text-[#1D1D1F]"
                  >
                    {isEdit ? 'Edit Service Category' : 'New Service Category'}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6E6E73]">
                    Group related laundry offerings under a clear category.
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
                  htmlFor="category-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#6E6E73]"
                >
                  Category name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="category-name"
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Stain Treatment"
                  className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="category-description"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#6E6E73]"
                >
                  Description
                </label>
                <textarea
                  id="category-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Briefly describe the services in this category..."
                  className="mt-1.5 block w-full resize-none rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#0071E3] focus:bg-white focus:ring-2 focus:ring-[#0071E3]/30 focus:outline-none"
                />
              </div>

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
                  disabled={saving}
                  className="btn-apple-blue inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isEdit ? 'Save Changes' : 'Create Category'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
