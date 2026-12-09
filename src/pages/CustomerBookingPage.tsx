import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Filter,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import type {
  OrderItemInsert,
  PaymentMethod,
  Service,
  ServiceCategory,
  ServiceMode,
  UnitType,
} from '../types/database';
import {
  UNIT_TYPE_LABELS,
  encodeSpecialInstructions,
  formatPHP,
  getTodayLocalISODate,
  roundCurrency,
} from '../utils/orders';

interface CatalogService extends Service {
  categoryName: string;
  categoryDescription: string | null;
}

interface CartItem {
  service: CatalogService;
  quantity: number;
  rawInput: string;
}

type CheckoutPaymentMethod = Extract<PaymentMethod, 'cod' | 'gcash'>;

function getStepForUnit(unitType: UnitType): number {
  return unitType === 'kg' ? 0.5 : 1;
}

function validateQuantityForUnit(
  raw: string,
  unitType: UnitType,
): { valid: boolean; value: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, value: 0, error: 'Enter a quantity greater than 0.' };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { valid: false, value: 0, error: 'Quantity must be greater than 0.' };
  }

  if (parsed > 9999) {
    return { valid: false, value: 0, error: 'Quantity exceeds maximum limit.' };
  }

  if (unitType === 'kg') {
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
      return {
        valid: false,
        value: 0,
        error: 'Weight (kg) supports up to 2 decimal places (e.g., 2.5).',
      };
    }
    return { valid: true, value: roundCurrency(parsed) };
  }

  if (!Number.isInteger(parsed) || !/^\d+$/.test(trimmed)) {
    return {
      valid: false,
      value: 0,
      error: `Services billed per ${unitType} require whole numbers (1, 2, 3...).`,
    };
  }

  return { valid: true, value: parsed };
}

export default function CustomerBookingPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  // Catalog state
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<CatalogService[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Filter & Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');

  // Multi-Service Booking Cart state
  const [cart, setCart] = useState<CartItem[]>([]);

  // Checkout Form state
  const [serviceMode, setServiceMode] = useState<ServiceMode>('pickup_delivery');
  const [pickupAddress, setPickupAddress] = useState(profile?.default_address ?? '');
  const hasEditedAddressRef = useRef(false);
  const [pickupDate, setPickupDate] = useState(() => getTodayLocalISODate());
  const [preferredTime, setPreferredTime] = useState('09:00');
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('cod');
  const [careNotes, setCareNotes] = useState('');

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // Auto-fill pick-up address from profiles.default_address when profile finishes loading
  useEffect(() => {
    if (
      !hasEditedAddressRef.current &&
      !pickupAddress.trim() &&
      profile?.default_address
    ) {
      setPickupAddress(profile.default_address);
    }
  }, [profile?.default_address, pickupAddress]);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);

    const [categoriesRes, servicesRes] = await Promise.all([
      supabase
        .from('service_categories')
        .select('id, name, description, created_at')
        .order('name', { ascending: true }),
      supabase
        .from('services')
        .select(
          'id, category_id, name, unit_type, price_per_unit, is_active, created_at, service_categories(id, name, description)',
        )
        .eq('is_active', true)
        .order('name', { ascending: true }),
    ]);

    if (categoriesRes.error) {
      setCatalogError(`Failed to load categories: ${categoriesRes.error.message}`);
      setLoadingCatalog(false);
      return;
    }

    if (servicesRes.error) {
      setCatalogError(`Failed to load active services: ${servicesRes.error.message}`);
      setLoadingCatalog(false);
      return;
    }

    const mappedServices: CatalogService[] = (servicesRes.data ?? []).map((row) => {
      const relation = row.service_categories as unknown as
        | { id: string; name: string; description: string | null }
        | Array<{ id: string; name: string; description: string | null }>
        | null;
      const categoryObj = Array.isArray(relation) ? relation[0] : relation;

      return {
        id: row.id,
        category_id: row.category_id,
        name: row.name,
        unit_type: row.unit_type,
        price_per_unit: Number(row.price_per_unit),
        is_active: row.is_active,
        created_at: row.created_at,
        categoryName: categoryObj?.name ?? 'General Laundry',
        categoryDescription: categoryObj?.description ?? null,
      };
    });

    setCategories(categoriesRes.data ?? []);
    setServices(mappedServices);
    setLoadingCatalog(false);
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Filtered catalog services (instant live search + category filter)
  const filteredServices = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    return services.filter((service) => {
      const matchesCategory =
        !selectedCategoryId || service.category_id === selectedCategoryId;
      const matchesSearch =
        !normalizedSearch ||
        service.name.toLowerCase().includes(normalizedSearch) ||
        service.categoryName.toLowerCase().includes(normalizedSearch);
      return matchesCategory && matchesSearch;
    });
  }, [services, searchQuery, selectedCategoryId]);

  // Lookup map of cart items by service.id for O(1) catalog card sync
  const cartByServiceId = useMemo(() => {
    const map = new Map<string, CartItem>();
    for (const item of cart) {
      map.set(item.service.id, item);
    }
    return map;
  }, [cart]);

  // Categories with active service counts
  const categoryServiceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const svc of services) {
      counts.set(svc.category_id, (counts.get(svc.category_id) ?? 0) + 1);
    }
    return counts;
  }, [services]);

  // Cart totals
  const grandTotal = useMemo(() => {
    const sum = cart.reduce(
      (acc, item) => acc + roundCurrency(item.quantity * item.service.price_per_unit),
      0,
    );
    return roundCurrency(sum);
  }, [cart]);

  // --------------------------------------------------------------------------
  // Cart Actions
  // --------------------------------------------------------------------------
  const handleAddToCart = (service: CatalogService) => {
    setSubmitError(null);
    setCart((prev) => {
      const existing = prev.find((item) => item.service.id === service.id);
      if (existing) {
        const step = getStepForUnit(service.unit_type);
        const nextQty = roundCurrency(existing.quantity + step);
        return prev.map((item) =>
          item.service.id === service.id
            ? { ...item, quantity: nextQty, rawInput: String(nextQty) }
            : item,
        );
      }
      const initialQty = 1;
      return [
        ...prev,
        {
          service,
          quantity: initialQty,
          rawInput: String(initialQty),
        },
      ];
    });
  };

  const handleAdjustQuantity = (serviceId: string, deltaMultiplier: -1 | 1) => {
    setSubmitError(null);
    setCart((prev) =>
      prev.flatMap((item) => {
        if (item.service.id !== serviceId) return [item];
        const step = getStepForUnit(item.service.unit_type);
        const nextQty = roundCurrency(item.quantity + step * deltaMultiplier);
        if (nextQty <= 0) {
          return [];
        }
        return [
          {
            ...item,
            quantity: nextQty,
            rawInput: String(nextQty),
          },
        ];
      }),
    );
  };

  const handleRawQuantityChange = (serviceId: string, rawValue: string) => {
    setSubmitError(null);
    setCart((prev) =>
      prev.map((item) => {
        if (item.service.id !== serviceId) return item;
        const check = validateQuantityForUnit(rawValue, item.service.unit_type);
        return {
          ...item,
          rawInput: rawValue,
          quantity: check.valid ? check.value : item.quantity,
        };
      }),
    );
  };

  const handleQuantityBlur = (serviceId: string) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.service.id !== serviceId) return item;
        const check = validateQuantityForUnit(item.rawInput, item.service.unit_type);
        if (check.valid) {
          return {
            ...item,
            quantity: check.value,
            rawInput: String(check.value),
          };
        }
        // Keep rawInput if invalid so validation highlights it, or restore fallback if empty
        if (!item.rawInput.trim()) {
          return {
            ...item,
            rawInput: String(item.quantity),
          };
        }
        return item;
      }),
    );
  };

  const handleRemoveFromCart = (serviceId: string) => {
    setSubmitError(null);
    setCart((prev) => prev.filter((item) => item.service.id !== serviceId));
  };

  const handleServiceModeChange = (nextMode: ServiceMode) => {
    setServiceMode(nextMode);
    setSubmitError(null);
    if (
      nextMode === 'pickup_delivery' &&
      !pickupAddress.trim() &&
      profile?.default_address
    ) {
      setPickupAddress(profile.default_address);
    }
  };

  // --------------------------------------------------------------------------
  // Checkout Submission
  // --------------------------------------------------------------------------
  const handleCheckoutSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);

    if (!user) {
      setSubmitError('Your session expired. Please sign in again.');
      return;
    }

    if (cart.length === 0) {
      setSubmitError('Please add at least one laundry service to your Booking Cart.');
      return;
    }

    // Validate every cart line quantity against its unit_type
    for (const item of cart) {
      const check = validateQuantityForUnit(item.rawInput, item.service.unit_type);
      if (!check.valid) {
        setSubmitError(`"${item.service.name}": ${check.error}`);
        return;
      }
    }

    if (serviceMode !== 'pickup_delivery' && serviceMode !== 'walk_in') {
      setSubmitError('Invalid fulfillment mode selected.');
      return;
    }

    const trimmedAddress = pickupAddress.trim();
    if (serviceMode === 'pickup_delivery' && !trimmedAddress) {
      setSubmitError('Please enter your pick-up and delivery address.');
      return;
    }

    const todayISO = getTodayLocalISODate();
    if (!pickupDate || !/^\d{4}-\d{2}-\d{2}$/.test(pickupDate)) {
      setSubmitError('Please choose a valid preferred date.');
      return;
    }
    if (pickupDate < todayISO) {
      setSubmitError('Preferred pick-up/drop-off date cannot be in the past.');
      return;
    }

    if (paymentMethod !== 'cod' && paymentMethod !== 'gcash') {
      setSubmitError('Please choose either COD or GCash as your payment method.');
      return;
    }

    setSubmitting(true);

    // 1. Insert parent row into public.orders
    const { data: createdOrder, error: orderError } = await supabase
      .from('orders')
      .insert({
        customer_id: user.id,
        service_mode: serviceMode,
        pickup_address: serviceMode === 'pickup_delivery' ? trimmedAddress : null,
        pickup_date: pickupDate,
        status: 'pending',
        payment_method: paymentMethod,
        payment_status: 'unpaid',
        total_amount: grandTotal,
        special_instructions: encodeSpecialInstructions(preferredTime, careNotes),
      })
      .select('id, tracking_code')
      .single();

    if (orderError || !createdOrder) {
      setSubmitting(false);
      setSubmitError(
        orderError?.message ?? 'Failed to create your laundry order. Please try again.',
      );
      return;
    }

    // 2. Insert all cart lines into public.order_items (with unit_price snapshot; subtotal is GENERATED ALWAYS)
    const orderItemsPayload: OrderItemInsert[] = cart.map((item) => ({
      order_id: createdOrder.id,
      service_id: item.service.id,
      quantity: item.quantity,
      unit_price: roundCurrency(item.service.price_per_unit),
    }));

    const { error: itemsError } = await supabase
      .from('order_items')
      .insert(orderItemsPayload);

    if (itemsError) {
      // Clean up orphan parent pending order if line item insertion failed
      await supabase.from('orders').delete().eq('id', createdOrder.id);
      setSubmitting(false);
      setSubmitError(`Failed to save order items: ${itemsError.message}`);
      return;
    }

    const successMsg = `Order ${createdOrder.tracking_code} placed! Total: ${formatPHP(grandTotal)}.`;
    setSubmitSuccess(successMsg);

    window.setTimeout(() => {
      navigate('/customer', {
        replace: true,
        state: { orderBookedMessage: successMsg },
      });
    }, 650);
  };

  const hasActiveFilters = Boolean(searchQuery.trim() || selectedCategoryId);
  const todayISO = getTodayLocalISODate();

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50 pb-24 lg:pb-12">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Top Breadcrumb & Page Heading */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              to="/customer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 transition hover:text-sky-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to My Orders
            </Link>
            <div className="mt-2 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-700">
                <Sparkles className="h-3.5 w-3.5" />
                Laundry Service Catalog
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Book Laundry Service
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Combine multiple services in one order, adjust weights or piece counts, and choose
              door-to-door pick-up or walk-in drop-off.
            </p>
          </div>
        </div>

        {/* Success Feedback Banner */}
        {submitSuccess && (
          <div
            role="status"
            className="mt-5 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm font-medium text-emerald-800 shadow-xs"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{submitSuccess} Redirecting to My Orders...</span>
          </div>
        )}

        {/* Catalog Error Banner */}
        {catalogError && (
          <div
            role="alert"
            className="mt-5 flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{catalogError}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="shrink-0 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-rose-700 shadow-2xs transition hover:bg-rose-100"
            >
              Retry
            </button>
          </div>
        )}

        {/* Main 2-Column Layout: Left = Service Catalog (7 cols), Right = Booking Cart & Checkout (5 cols) */}
        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* ================================================================
              LEFT COLUMN: Service Catalog, Search & Category Filters
          ================================================================ */}
          <section
            aria-label="Laundry Services Catalog"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6 lg:col-span-7"
          >
            {/* Search & Category Dropdown */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search services by name..."
                  aria-label="Search services by name"
                  className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
                />
              </div>

              <div className="relative sm:w-56">
                <Filter className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  value={selectedCategoryId}
                  onChange={(e) => setSelectedCategoryId(e.target.value)}
                  aria-label="Filter by category"
                  className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-8 pl-10 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
                >
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategoryId('');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                  Reset
                </button>
              )}
            </div>

            {/* Category Quick-Filter Pills (wraps cleanly on 375px with zero overflow) */}
            {categories.length > 0 && (
              <div
                className="mt-3.5 flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Category filter pills"
              >
                <button
                  type="button"
                  onClick={() => setSelectedCategoryId('')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    selectedCategoryId === ''
                      ? 'bg-sky-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[11px] ${
                      selectedCategoryId === ''
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-slate-600'
                    }`}
                  >
                    {services.length}
                  </span>
                </button>

                {categories.map((cat) => {
                  const count = categoryServiceCounts.get(cat.id) ?? 0;
                  const active = selectedCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setSelectedCategoryId((prev) => (prev === cat.id ? '' : cat.id))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-sky-600 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <span className="truncate">{cat.name}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[11px] ${
                          active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Catalog Service Cards */}
            {loadingCatalog ? (
              <div className="flex flex-col items-center justify-center py-16">
                <Loader2 className="h-7 w-7 animate-spin text-sky-600" />
                <p className="mt-2.5 text-sm text-slate-500">
                  Loading active laundry services...
                </p>
              </div>
            ) : filteredServices.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-12 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  {hasActiveFilters
                    ? 'No active services match your search or category filter.'
                    : 'No active laundry services are currently available.'}
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategoryId('');
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-700"
                  >
                    Show All Services
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {filteredServices.map((service) => {
                  const inCartItem = cartByServiceId.get(service.id);
                  const unitMeta = UNIT_TYPE_LABELS[service.unit_type];

                  return (
                    <article
                      key={service.id}
                      className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                        inCartItem
                          ? 'border-sky-300 bg-sky-50/40 ring-1 ring-sky-500/15'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                            {service.categoryName}
                          </span>
                          {inCartItem && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                              <Check className="h-3 w-3" />
                              In Cart
                            </span>
                          )}
                        </div>

                        <h3 className="mt-2.5 break-words text-sm font-bold text-slate-900 sm:text-base">
                          {service.name}
                        </h3>

                        {service.categoryDescription && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                            {service.categoryDescription}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3.5">
                        <div>
                          <p className="font-mono text-base font-bold text-slate-900">
                            {formatPHP(service.price_per_unit)}
                          </p>
                          <p className="text-xs font-medium text-slate-500">
                            {unitMeta.perUnit}
                            {service.unit_type === 'kg' ? ' (decimals ok)' : ''}
                          </p>
                        </div>

                        {inCartItem ? (
                          <div className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white p-1 shadow-2xs">
                            <button
                              type="button"
                              onClick={() => handleAdjustQuantity(service.id, -1)}
                              disabled={submitting}
                              aria-label={`Decrease ${service.name} quantity`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[3.25rem] text-center font-mono text-xs font-bold text-slate-900">
                              {inCartItem.quantity} {unitMeta.short}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAdjustQuantity(service.id, 1)}
                              disabled={submitting}
                              aria-label={`Increase ${service.name} quantity`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-600 text-white transition hover:bg-sky-700 disabled:opacity-50"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAddToCart(service)}
                            disabled={submitting}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-sky-700 disabled:opacity-50"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add to Cart
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* ================================================================
              RIGHT COLUMN: Live Booking Cart & Checkout Form
          ================================================================ */}
          <aside
            id="booking-cart"
            aria-label="Booking Cart and Checkout"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6 lg:sticky lg:top-20 lg:col-span-5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Booking Cart</h2>
                  <p className="text-xs text-slate-500">
                    {cart.length === 0
                      ? 'No services selected yet'
                      : `${cart.length} ${cart.length === 1 ? 'service' : 'services'} in order`}
                  </p>
                </div>
              </div>

              {cart.length > 0 && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setCart([]);
                    setSubmitError(null);
                  }}
                  className="text-xs font-semibold text-rose-600 transition hover:text-rose-700 disabled:opacity-50"
                >
                  Clear all
                </button>
              )}
            </div>

            {/* Cart Items List */}
            {cart.length === 0 ? (
              <div className="my-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
                <ShoppingBag className="mx-auto h-7 w-7 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-700">
                  Your laundry cart is empty
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Tap &ldquo;Add to Cart&rdquo; on one or more services from the catalog to start
                  estimating your order.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {cart.map((item) => {
                  const unitMeta = UNIT_TYPE_LABELS[item.service.unit_type];
                  const lineSubtotal = roundCurrency(
                    item.quantity * item.service.price_per_unit,
                  );
                  const qtyValidation = validateQuantityForUnit(
                    item.rawInput,
                    item.service.unit_type,
                  );
                  const isKg = item.service.unit_type === 'kg';

                  return (
                    <div
                      key={item.service.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold text-slate-900">
                            {item.service.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatPHP(item.service.price_per_unit)} {unitMeta.perUnit}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleRemoveFromCart(item.service.id)}
                          aria-label={`Remove ${item.service.name} from cart`}
                          className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleAdjustQuantity(item.service.id, -1)}
                            aria-label={`Decrease ${item.service.name}`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>

                          <div className="relative">
                            <input
                              type="number"
                              inputMode={isKg ? 'decimal' : 'numeric'}
                              step={isKg ? '0.1' : '1'}
                              min={isKg ? '0.1' : '1'}
                              disabled={submitting}
                              value={item.rawInput}
                              onChange={(e) =>
                                handleRawQuantityChange(item.service.id, e.target.value)
                              }
                              onBlur={() => handleQuantityBlur(item.service.id)}
                              aria-label={`${item.service.name} quantity in ${unitMeta.short}`}
                              className={`w-24 rounded-lg border bg-white py-1.5 pr-8 pl-2.5 font-mono text-xs font-semibold text-slate-900 focus:ring-2 focus:outline-none ${
                                qtyValidation.valid
                                  ? 'border-slate-300 focus:border-sky-500 focus:ring-sky-500/20'
                                  : 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                              }`}
                            />
                            <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[11px] font-medium text-slate-500">
                              {unitMeta.short}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleAdjustQuantity(item.service.id, 1)}
                            aria-label={`Increase ${item.service.name}`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <p className="font-mono text-sm font-bold text-slate-900">
                          {formatPHP(lineSubtotal)}
                        </p>
                      </div>

                      {!qtyValidation.valid && qtyValidation.error && (
                        <p className="mt-1.5 text-[11px] font-medium text-rose-600">
                          {qtyValidation.error}
                        </p>
                      )}
                    </div>
                  );
                })}

                {/* Live Grand Total Summary */}
                <div className="flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
                  <div>
                    <span className="block text-xs font-medium text-slate-300">
                      Estimated Grand Total
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {cart.length} {cart.length === 1 ? 'line item' : 'line items'}
                    </span>
                  </div>
                  <span className="font-mono text-lg font-bold text-white">
                    {formatPHP(grandTotal)}
                  </span>
                </div>
              </div>
            )}

            {/* Checkout Form */}
            <form
              onSubmit={(e) => void handleCheckoutSubmit(e)}
              noValidate
              className="mt-5 space-y-4 border-t border-slate-200 pt-5"
            >
              <h3 className="text-sm font-bold tracking-tight text-slate-900">
                Fulfillment &amp; Checkout Details
              </h3>

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Fulfillment Type: pickup_delivery vs walk_in */}
              <fieldset>
                <legend className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Fulfillment Type <span className="text-rose-500">*</span>
                </legend>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleServiceModeChange('pickup_delivery')}
                    aria-pressed={serviceMode === 'pickup_delivery'}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                      serviceMode === 'pickup_delivery'
                        ? 'border-sky-500 bg-sky-50/70 ring-2 ring-sky-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <Truck
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        serviceMode === 'pickup_delivery' ? 'text-sky-600' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900">
                        Pick-Up &amp; Delivery
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                        Rider collects &amp; delivers to you
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleServiceModeChange('walk_in')}
                    aria-pressed={serviceMode === 'walk_in'}
                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                      serviceMode === 'walk_in'
                        ? 'border-sky-500 bg-sky-50/70 ring-2 ring-sky-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <Store
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        serviceMode === 'walk_in' ? 'text-sky-600' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900">
                        Walk-In Drop-Off
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                        Drop off at shop front desk
                      </span>
                    </div>
                  </button>
                </div>
              </fieldset>

              {/* Pick-Up Address (when service_mode === 'pickup_delivery') */}
              {serviceMode === 'pickup_delivery' ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="booking-pickup-address"
                      className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600"
                    >
                      <MapPin className="h-3.5 w-3.5 text-sky-600" />
                      Pick-Up Address <span className="text-rose-500">*</span>
                    </label>
                    {profile?.default_address?.trim() ? (
                      pickupAddress.trim() !== profile.default_address.trim() && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => {
                            setPickupAddress(profile.default_address ?? '');
                            hasEditedAddressRef.current = false;
                          }}
                          className="text-xs font-semibold text-sky-600 transition hover:text-sky-700"
                        >
                          Use saved default
                        </button>
                      )
                    ) : (
                      <Link
                        to="/profile"
                        state={{ from: '/customer/book' }}
                        className="text-xs font-semibold text-sky-600 transition hover:text-sky-700"
                      >
                        Edit Default Address &rarr;
                      </Link>
                    )}
                  </div>
                  <textarea
                    id="booking-pickup-address"
                    rows={2}
                    required
                    disabled={submitting}
                    value={pickupAddress}
                    onChange={(e) => {
                      hasEditedAddressRef.current = true;
                      setPickupAddress(e.target.value);
                    }}
                    placeholder="House/Unit No., Street, Barangay, City, Landmark"
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
                  <Store className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  <span>
                    Bring your laundry to the{' '}
                    <strong className="font-semibold text-slate-800">
                      FreshPress Shop Front Desk
                    </strong>{' '}
                    on your selected date. No rider pick-up address needed.
                  </span>
                </div>
              )}

              {/* Preferred Date & Time */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="booking-pickup-date"
                    className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    <Calendar className="h-3.5 w-3.5 text-sky-600" />
                    {serviceMode === 'pickup_delivery' ? 'Pick-Up Date' : 'Drop-Off Date'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="booking-pickup-date"
                    type="date"
                    required
                    min={todayISO}
                    disabled={submitting}
                    value={pickupDate}
                    onChange={(e) => setPickupDate(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="booking-preferred-time"
                    className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    <Clock className="h-3.5 w-3.5 text-sky-600" />
                    Preferred Time
                  </label>
                  <input
                    id="booking-preferred-time"
                    type="time"
                    disabled={submitting}
                    value={preferredTime}
                    onChange={(e) => setPreferredTime(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
                  />
                </div>
              </div>

              {/* Payment Method: cod vs gcash */}
              <fieldset>
                <legend className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Payment Method <span className="text-rose-500">*</span>
                </legend>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setPaymentMethod('cod')}
                    aria-pressed={paymentMethod === 'cod'}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                      paymentMethod === 'cod'
                        ? 'border-sky-500 bg-sky-50/70 ring-2 ring-sky-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <Banknote
                      className={`h-4 w-4 shrink-0 ${
                        paymentMethod === 'cod' ? 'text-sky-600' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900">COD</span>
                      <span className="block text-[11px] text-slate-500">
                        Pay cash upon settlement
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setPaymentMethod('gcash')}
                    aria-pressed={paymentMethod === 'gcash'}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                      paymentMethod === 'gcash'
                        ? 'border-sky-500 bg-sky-50/70 ring-2 ring-sky-500/20'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <Smartphone
                      className={`h-4 w-4 shrink-0 ${
                        paymentMethod === 'gcash' ? 'text-sky-600' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-slate-900">GCash</span>
                      <span className="block text-[11px] text-slate-500">
                        E-wallet digital payment
                      </span>
                    </div>
                  </button>
                </div>
              </fieldset>

              {/* Special Garment Care Notes (Optional) */}
              <div>
                <label
                  htmlFor="booking-care-notes"
                  className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  <FileText className="h-3.5 w-3.5 text-sky-600" />
                  Special Garment Care Notes{' '}
                  <span className="font-normal normal-case text-slate-400">(optional)</span>
                </label>
                <textarea
                  id="booking-care-notes"
                  rows={2}
                  maxLength={500}
                  disabled={submitting}
                  value={careNotes}
                  onChange={(e) => setCareNotes(e.target.value)}
                  placeholder="e.g., Separate white shirts, low-heat dry, delicate silk blouse..."
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || Boolean(submitSuccess) || cart.length === 0}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting Laundry Order...
                  </>
                ) : (
                  <>
                    Confirm &amp; Place Order &middot; {formatPHP(grandTotal)}
                  </>
                )}
              </button>
            </form>
          </aside>
        </div>
      </main>

      {/* Mobile Sticky Bottom Cart Jump Bar (375px convenience, hidden on lg+) */}
      {cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                {cart.length} {cart.length === 1 ? 'service' : 'services'} selected
              </p>
              <p className="truncate font-mono text-base font-bold text-slate-900">
                {formatPHP(grandTotal)}
              </p>
            </div>
            <a
              href="#booking-cart"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-sky-700"
            >
              <ShoppingBag className="h-4 w-4" />
              Review &amp; Checkout
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
