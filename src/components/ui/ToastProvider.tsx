import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { SPRING_SNAPPY } from '../../utils/motion';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastInput {
  type?: ToastVariant;
  title: string;
  description?: string;
  durationMs?: number;
}

interface ToastRecord extends Required<Pick<ToastInput, 'title'>> {
  id: string;
  type: ToastVariant;
  description?: string;
}

interface ToastContextValue {
  showToast: (input: ToastInput) => string;
  dismissToast: (id: string) => void;
  toast: {
    success: (title: string, description?: string) => string;
    error: (title: string, description?: string) => string;
    info: (title: string, description?: string) => string;
  };
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const DEFAULT_DURATION_MS = 4200;

const VARIANT_META: Record<
  ToastVariant,
  {
    icon: typeof CheckCircle2;
    iconWrapClass: string;
    ringClass: string;
  }
> = {
  success: {
    icon: CheckCircle2,
    iconWrapClass: 'bg-emerald-500/12 text-emerald-600',
    ringClass: 'border-emerald-200/80',
  },
  error: {
    icon: AlertCircle,
    iconWrapClass: 'bg-rose-500/12 text-rose-600',
    ringClass: 'border-rose-200/80',
  },
  info: {
    icon: Info,
    iconWrapClass: 'bg-[#007AFF]/12 text-[#007AFF]',
    ringClass: 'border-sky-200/80 dark:border-sky-400/25',
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());
  const prefersReducedMotion = useReducedMotion();

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    ({
      type = 'info',
      title,
      description,
      durationMs = DEFAULT_DURATION_MS,
    }: ToastInput): string => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { id, type, title, description }]);

      if (durationMs > 0) {
        const timerId = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timerId);
      }

      return id;
    },
    [dismissToast],
  );

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      for (const timerId of activeTimers.values()) {
        window.clearTimeout(timerId);
      }
      activeTimers.clear();
    };
  }, []);

  const toastHelpers = useMemo(
    () => ({
      success: (title: string, description?: string) =>
        showToast({ type: 'success', title, description }),
      error: (title: string, description?: string) =>
        showToast({ type: 'error', title, description }),
      info: (title: string, description?: string) =>
        showToast({ type: 'info', title, description }),
    }),
    [showToast],
  );

  const contextValue = useMemo(
    () => ({ showToast, dismissToast, toast: toastHelpers }),
    [dismissToast, showToast, toastHelpers],
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}

      {/* Floating Top-Right Frosted-Glass Toast Viewport */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed top-4 right-4 left-4 z-50 flex flex-col gap-2.5 sm:left-auto sm:w-96 print:hidden"
      >
        <AnimatePresence initial={false}>
          {toasts.map((item) => {
            const meta = VARIANT_META[item.type];
            const Icon = meta.icon;

            return (
              <motion.div
                key={item.id}
                layout
                role={item.type === 'error' ? 'alert' : 'status'}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -12, scale: 0.96 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -8, scale: 0.96 }
                }
                transition={SPRING_SNAPPY}
                className={`glass-panel glass-panel-dense pointer-events-auto flex items-start gap-3 rounded-2xl p-3.5 ${meta.ringClass}`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${meta.iconWrapClass}`}
                >
                  <Icon className="h-4 w-4" />
                </div>

                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="break-words text-sm font-semibold text-[#1D1D1F]">
                    {item.title}
                  </p>
                  {item.description && (
                    <p className="mt-0.5 break-words text-xs leading-relaxed text-[#3A3A3C]">
                      {item.description}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Dismiss notification"
                  className="shrink-0 rounded-lg p-1 text-[#6E6E73] transition hover:bg-slate-200/60 hover:text-[#1D1D1F] active:scale-[0.97]"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider.');
  }
  return context;
}
