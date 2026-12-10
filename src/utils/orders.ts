import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ServiceMode,
  UnitType,
} from '../types/database';

export function formatPHP(value: number): string {
  return `₱${Number(value || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Returns today's date in YYYY-MM-DD using the user's local timezone
 * (avoids UTC offset rollover issues in GMT+8).
 */
export function getTodayLocalISODate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatShortDate(dateValue: string): string {
  if (!dateValue) return '—';
  // Handle YYYY-MM-DD DATE columns without timezone shift
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    const [y, m, d] = dateValue.split('-').map(Number);
    const localDate = new Date(y, m - 1, d);
    return localDate.toLocaleDateString('en-PH', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return dateValue;
  return parsed.toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(dateValue: string | null | undefined): string {
  if (!dateValue) return '—';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return dateValue;
  return parsed.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export const ACTIVE_ORDER_STAGES: readonly Exclude<OrderStatus, 'cancelled'>[] = [
  'pending',
  'picked_up',
  'washing',
  'drying',
  'folding',
  'out_for_delivery',
  'completed',
] as const;

export function getNextOrderStage(
  currentStatus: OrderStatus,
): Exclude<OrderStatus, 'cancelled'> | null {
  if (currentStatus === 'cancelled' || currentStatus === 'completed') {
    return null;
  }
  const idx = ACTIVE_ORDER_STAGES.indexOf(currentStatus);
  if (idx === -1 || idx >= ACTIVE_ORDER_STAGES.length - 1) {
    return null;
  }
  return ACTIVE_ORDER_STAGES[idx + 1];
}

/**
 * Formats a PostgreSQL TIMESTAMPTZ ISO string into a local `YYYY-MM-DDTHH:mm`
 * string suitable for `<input type="datetime-local" />`.
 */
export function toDateTimeLocalInputValue(isoValue: string | null | undefined): string {
  if (!isoValue) return '';
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function fromDateTimeLocalInputValue(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * Encodes Rider Name + optional Rider Contact into `public.orders.assigned_rider`
 * (`TEXT` column) so the DB trigger prints natural messages like:
 * "Rider Juan Dela Cruz (0917-123-4567) is out for delivery..."
 */
export function encodeAssignedRider(
  riderName: string,
  riderContact: string,
): string | null {
  const name = riderName.trim();
  const contact = riderContact.trim();
  if (name && contact) return `${name} (${contact})`;
  if (name) return name;
  if (contact) return contact;
  return null;
}

export function decodeAssignedRider(raw: string | null | undefined): {
  riderName: string;
  riderContact: string;
} {
  const value = (raw ?? '').trim();
  if (!value) return { riderName: '', riderContact: '' };
  const match = value.match(/^(.+?)\s*\(([^()]+)\)$/);
  if (match) {
    return {
      riderName: match[1].trim(),
      riderContact: match[2].trim(),
    };
  }
  return { riderName: value, riderContact: '' };
}

export function formatTime24To12(time24: string): string {
  const trimmed = time24.trim();
  if (!/^\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  const [hourStr, minuteStr] = trimmed.split(':');
  const hour = Number(hourStr);
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${minuteStr} ${period}`;
}

const PREFERRED_TIME_PREFIX = /^\[Preferred Time:\s*(\d{2}:\d{2})\]\s*/i;

/**
 * Stores an optional preferred pick-up/drop-off HH:MM time cleanly alongside
 * optional garment care notes inside `orders.special_instructions`, keeping
 * `orders.pickup_date` strictly a valid PostgreSQL DATE (YYYY-MM-DD).
 */
export function encodeSpecialInstructions(
  preferredTime: string,
  careNotes: string,
): string | null {
  const cleanTime = preferredTime.trim();
  const cleanNotes = careNotes.trim();

  if (cleanTime && cleanNotes) {
    return `[Preferred Time: ${cleanTime}] ${cleanNotes}`;
  }
  if (cleanTime) {
    return `[Preferred Time: ${cleanTime}]`;
  }
  if (cleanNotes) {
    return cleanNotes;
  }
  return null;
}

export function decodeSpecialInstructions(raw: string | null | undefined): {
  preferredTime: string;
  careNotes: string;
} {
  if (!raw) {
    return { preferredTime: '', careNotes: '' };
  }
  const match = raw.match(PREFERRED_TIME_PREFIX);
  if (!match) {
    return { preferredTime: '', careNotes: raw };
  }
  return {
    preferredTime: match[1],
    careNotes: raw.slice(match[0].length).trim(),
  };
}

export const UNIT_TYPE_LABELS: Record<
  UnitType,
  { short: string; perUnit: string; plural: string }
> = {
  kg: { short: 'kg', perUnit: 'per kg', plural: 'kg' },
  piece: { short: 'pc', perUnit: 'per piece', plural: 'pcs' },
  load: { short: 'load', perUnit: 'per load', plural: 'loads' },
};

export const SERVICE_MODE_LABELS: Record<ServiceMode, string> = {
  pickup_delivery: 'Pick-Up & Delivery',
  walk_in: 'Walk-In Drop-Off',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cod: 'Cash on Delivery (COD)',
  gcash: 'GCash',
  cash_walkin: 'Walk-In Cash',
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; badgeClass: string }
> = {
  unpaid: {
    label: 'Unpaid',
    badgeClass: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  },
  paid: {
    label: 'Paid',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  },
};

export function isPendingGcashVerification(order: {
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_receipt_url?: string | null;
}): boolean {
  return (
    order.payment_method === 'gcash' &&
    order.payment_status === 'unpaid' &&
    Boolean(order.payment_receipt_url?.trim())
  );
}

export function getPaymentDisplayMeta(order: {
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_receipt_url?: string | null;
}): { label: string; badgeClass: string; pendingVerification: boolean } {
  if (isPendingGcashVerification(order)) {
    return {
      label: 'Pending Verification',
      badgeClass:
        'bg-[#007AFF]/10 text-[#007AFF] ring-1 ring-inset ring-[#007AFF]/25',
      pendingVerification: true,
    };
  }
  const base = PAYMENT_STATUS_META[order.payment_status];
  return {
    label: base.label,
    badgeClass: base.badgeClass,
    pendingVerification: false,
  };
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  pending: {
    label: 'Pending',
    badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20',
    dotClass: 'bg-amber-500',
  },
  picked_up: {
    label: 'Picked Up',
    badgeClass: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
    dotClass: 'bg-sky-500',
  },
  washing: {
    label: 'Washing',
    badgeClass: 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20',
    dotClass: 'bg-blue-500',
  },
  drying: {
    label: 'Drying',
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20',
    dotClass: 'bg-indigo-500',
  },
  folding: {
    label: 'Folding',
    badgeClass: 'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/20',
    dotClass: 'bg-violet-500',
  },
  out_for_delivery: {
    label: 'Out for Delivery',
    badgeClass: 'bg-cyan-50 text-cyan-700 ring-1 ring-inset ring-cyan-600/20',
    dotClass: 'bg-cyan-500',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
    dotClass: 'bg-emerald-500',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
    dotClass: 'bg-rose-500',
  },
};
