import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Hash,
  Loader2,
  Lock,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Scale,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  Truck,
  UploadCloud,
  X,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import GuestBanner from '../components/GuestBanner';
import GuestPromptModal from '../components/GuestPromptModal';
import LocationPickerModal, {
  type PickedLocation,
} from '../components/maps/LocationPickerModal';
import OrderLocationMap from '../components/maps/OrderLocationMap';
import {
  formatCoordinates,
  isValidCoordinatePair,
} from '../components/maps/leafletConfig';
import PageTransition from '../components/ui/PageTransition';
import { CardSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/ToastProvider';
import { useAuth } from '../context/AuthContext';
import {
  GUEST_FALLBACK_CATEGORIES,
  GUEST_FALLBACK_SERVICES,
} from '../data/guestDemoData';
import { supabase } from '../lib/supabase';
import type {
  OrderItemInsert,
  PaymentMethod,
  Service,
  ServiceCategory,
  ServiceMode,
} from '../types/database';
import {
  GCASH_QR_SRC,
  encodeSpecialInstructions,
  formatFileSize,
  formatKg,
  formatPHP,
  getOrderBalanceSummary,
  getTodayLocalISODate,
  roundCurrency,
  sanitizeReceiptFileName,
  validateReceiptFile,
} from '../utils/orders';
import {
  APPLE_EASE,
  FADE_UP_ITEM,
  SPRING_SNAPPY,
  STAGGER_CONTAINER,
} from '../utils/motion';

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

interface UnsettledPartialOrder {
  id: string;
  tracking_code: string;
  total_amount: number;
  amount_paid: number;
  remainingBalance: number;
  weight_adjustment_note: string | null;
}

const WEIGHT_STEP_KG = 0.5;

function validateWeightKg(
  raw: string,
): { valid: boolean; value: number; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, value: 0, error: 'Enter an estimated weight greater than 0 kg.' };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { valid: false, value: 0, error: 'Weight must be greater than 0 kg.' };
  }

  if (parsed > 9999) {
    return { valid: false, value: 0, error: 'Weight exceeds maximum limit.' };
  }

  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return {
      valid: false,
      value: 0,
      error: 'Weight (kg) supports up to 2 decimal places (e.g., 7.5 or 15).',
    };
  }

  return { valid: true, value: roundCurrency(parsed) };
}

export default function CustomerBookingPage() {
  const { user, profile, isGuest } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const prefersReducedMotion = useReducedMotion();

  // Guest Mode auth modal state
  const [guestModalOpen, setGuestModalOpen] = useState(false);

  // Catalog state
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<CatalogService[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Unsettled Weigh-In Balance Account Lock state
  const [unsettledOrder, setUnsettledOrder] =
    useState<UnsettledPartialOrder | null>(null);
  const [checkingBalanceLock, setCheckingBalanceLock] = useState(true);

  // Filter & Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');

  // Multi-Service Booking Cart state
  const [cart, setCart] = useState<CartItem[]>([]);

  // Checkout Form state
  const [serviceMode, setServiceMode] = useState<ServiceMode>('pickup_delivery');
  const [pickupAddress, setPickupAddress] = useState(profile?.default_address ?? '');
  const [pickupLat, setPickupLat] = useState<number | null>(null);
  const [pickupLng, setPickupLng] = useState<number | null>(null);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const hasEditedAddressRef = useRef(false);
  const [pickupDate, setPickupDate] = useState(() => getTodayLocalISODate());
  const [preferredTime, setPreferredTime] = useState('09:00');
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('cod');
  const [gcashReference, setGcashReference] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [isDraggingReceipt, setIsDraggingReceipt] = useState(false);
  const [qrImageError, setQrImageError] = useState(false);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);
  const [careNotes, setCareNotes] = useState('');

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // Clean up object URL when preview changes or component unmounts
  useEffect(() => {
    return () => {
      if (receiptPreviewUrl) {
        URL.revokeObjectURL(receiptPreviewUrl);
      }
    };
  }, [receiptPreviewUrl]);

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

    if (categoriesRes.error || servicesRes.error) {
      if (isGuest) {
        setCategories(GUEST_FALLBACK_CATEGORIES);
        setServices(GUEST_FALLBACK_SERVICES);
        setCatalogError(null);
        setLoadingCatalog(false);
        return;
      }

      const msg = categoriesRes.error
        ? `Failed to load categories: ${categoriesRes.error.message}`
        : `Failed to load active services: ${servicesRes.error?.message}`;
      setCatalogError(msg);
      toast.error('Catalog Unavailable', msg);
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
        unit_type: 'kg',
        price_per_unit: Number(row.price_per_unit),
        is_active: row.is_active,
        created_at: row.created_at,
        categoryName: categoryObj?.name ?? 'General Laundry',
        categoryDescription: categoryObj?.description ?? null,
      };
    });

    if (isGuest && mappedServices.length === 0) {
      setCategories(GUEST_FALLBACK_CATEGORIES);
      setServices(GUEST_FALLBACK_SERVICES);
      setLoadingCatalog(false);
      return;
    }

    setCategories(categoriesRes.data ?? []);
    setServices(mappedServices);
    setLoadingCatalog(false);
  }, [isGuest, toast]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Check if customer has any active order with an unsettled Partial weigh-in balance
  useEffect(() => {
    let active = true;
    const checkPartialOrders = async () => {
      if (!user || isGuest) {
        if (active) {
          setUnsettledOrder(null);
          setCheckingBalanceLock(false);
        }
        return;
      }
      setCheckingBalanceLock(true);
      const { data, error } = await supabase
        .from('orders')
        .select(
          'id, tracking_code, total_amount, amount_paid, payment_status, status, weight_adjustment_note',
        )
        .eq('customer_id', user.id)
        .eq('payment_status', 'Partial')
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false })
        .limit(1);

      if (!active) return;

      if (!error && data && data.length > 0) {
        const row = data[0];
        const summary = getOrderBalanceSummary({
          total_amount: Number(row.total_amount),
          amount_paid: Number(row.amount_paid ?? 0),
          payment_status: row.payment_status,
        });
        if (summary.remainingBalance > 0) {
          setUnsettledOrder({
            id: row.id,
            tracking_code: row.tracking_code,
            total_amount: summary.total,
            amount_paid: summary.amountPaid,
            remainingBalance: summary.remainingBalance,
            weight_adjustment_note: row.weight_adjustment_note ?? null,
          });
        } else {
          setUnsettledOrder(null);
        }
      } else {
        setUnsettledOrder(null);
      }
      setCheckingBalanceLock(false);
    };

    void checkPartialOrders();
    return () => {
      active = false;
    };
  }, [isGuest, user]);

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

  // Cart totals (PHP & Estimated Weight kg)
  const grandTotal = useMemo(() => {
    const sum = cart.reduce(
      (acc, item) => acc + roundCurrency(item.quantity * item.service.price_per_unit),
      0,
    );
    return roundCurrency(sum);
  }, [cart]);

  const totalEstimatedWeightKg = useMemo(() => {
    const sum = cart.reduce((acc, item) => acc + Number(item.quantity || 0), 0);
    return roundCurrency(sum);
  }, [cart]);

  // --------------------------------------------------------------------------
  // Cart Actions
  // --------------------------------------------------------------------------
  const handleAddToCart = (service: CatalogService) => {
    setSubmitError(null);
    const alreadyInCart = cartByServiceId.has(service.id);
    setCart((prev) => {
      const existing = prev.find((item) => item.service.id === service.id);
      if (existing) {
        const nextQty = roundCurrency(existing.quantity + WEIGHT_STEP_KG);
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

    if (!alreadyInCart) {
      toast.info(
        'Added to Booking Cart',
        `${service.name} (${formatPHP(service.price_per_unit)} / kg)`,
      );
    }
  };

  const handleAdjustQuantity = (serviceId: string, deltaMultiplier: -1 | 1) => {
    setSubmitError(null);
    const current = cartByServiceId.get(serviceId);
    let removedServiceName: string | null = null;

    if (current) {
      const nextQty = roundCurrency(
        current.quantity + WEIGHT_STEP_KG * deltaMultiplier,
      );
      if (nextQty <= 0) {
        removedServiceName = current.service.name;
      }
    }

    setCart((prev) =>
      prev.flatMap((item) => {
        if (item.service.id !== serviceId) return [item];
        const nextQty = roundCurrency(
          item.quantity + WEIGHT_STEP_KG * deltaMultiplier,
        );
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

    if (removedServiceName) {
      toast.info('Removed from Cart', `${removedServiceName} was removed.`);
    }
  };

  const handleRawQuantityChange = (serviceId: string, rawValue: string) => {
    setSubmitError(null);
    setCart((prev) =>
      prev.map((item) => {
        if (item.service.id !== serviceId) return item;
        const check = validateWeightKg(rawValue);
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
        const check = validateWeightKg(item.rawInput);
        if (check.valid) {
          return {
            ...item,
            quantity: check.value,
            rawInput: String(check.value),
          };
        }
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
    const target = cartByServiceId.get(serviceId);
    setCart((prev) => prev.filter((item) => item.service.id !== serviceId));
    if (target) {
      toast.info('Removed from Cart', `${target.service.name} was removed.`);
    }
  };

  const handleClearCart = () => {
    setCart([]);
    setSubmitError(null);
    toast.info('Cart Cleared', 'All selected services have been removed.');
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

  const handlePaymentMethodChange = (nextMethod: CheckoutPaymentMethod) => {
    setPaymentMethod(nextMethod);
    setSubmitError(null);
    setReceiptError(null);
  };

  const handleConfirmPickedLocation = (picked: PickedLocation) => {
    setPickupLat(picked.lat);
    setPickupLng(picked.lng);
    hasEditedAddressRef.current = true;
    setPickupAddress(picked.address);
    setMapPickerOpen(false);
    setSubmitError(null);
    toast.success(
      'Location Pinned',
      'Pin saved. You can still edit the address box to add house or gate landmarks.',
    );
  };

  const handleClearPinnedLocation = () => {
    setPickupLat(null);
    setPickupLng(null);
  };

  const handleSelectReceiptFile = (file: File | null) => {
    setSubmitError(null);
    setReceiptError(null);

    if (!file) return;

    const validationMessage = validateReceiptFile(file);
    if (validationMessage) {
      setReceiptError(validationMessage);
      toast.error('Invalid Receipt Image', validationMessage);
      if (receiptInputRef.current) {
        receiptInputRef.current.value = '';
      }
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    setReceiptFile(file);
    setReceiptPreviewUrl(nextUrl);
  };

  const handleReceiptInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    handleSelectReceiptFile(file);
  };

  const handleReceiptDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingReceipt(false);
    if (submitting) return;
    const file = event.dataTransfer.files?.[0] ?? null;
    handleSelectReceiptFile(file);
  };

  const handleRemoveReceipt = () => {
    setReceiptFile(null);
    setReceiptPreviewUrl(null);
    setReceiptError(null);
    if (receiptInputRef.current) {
      receiptInputRef.current.value = '';
    }
  };

  // --------------------------------------------------------------------------
  // Checkout Submission
  // --------------------------------------------------------------------------
  const failValidation = (message: string) => {
    setSubmitError(message);
    toast.error('Check Booking Details', message);
  };

  const handleCheckoutSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setReceiptError(null);

    if (isGuest) {
      setGuestModalOpen(true);
      return;
    }

    if (!user) {
      failValidation('Your session expired. Please sign in again.');
      return;
    }

    if (unsettledOrder) {
      failValidation(
        `Please settle your remaining weigh-in balance (${formatPHP(unsettledOrder.remainingBalance)}) on order ${unsettledOrder.tracking_code} before placing a new booking.`,
      );
      return;
    }

    if (cart.length === 0) {
      failValidation('Please add at least one laundry service to your Booking Cart.');
      return;
    }

    // Validate every cart line estimated weight (kg)
    for (const item of cart) {
      const check = validateWeightKg(item.rawInput);
      if (!check.valid) {
        failValidation(`"${item.service.name}": ${check.error}`);
        return;
      }
    }

    if (serviceMode !== 'pickup_delivery' && serviceMode !== 'walk_in') {
      failValidation('Invalid fulfillment mode selected.');
      return;
    }

    const trimmedAddress = pickupAddress.trim();
    if (serviceMode === 'pickup_delivery' && !trimmedAddress) {
      failValidation('Please enter your pick-up and delivery address.');
      return;
    }

    const todayISO = getTodayLocalISODate();
    if (!pickupDate || !/^\d{4}-\d{2}-\d{2}$/.test(pickupDate)) {
      failValidation('Please choose a valid preferred date.');
      return;
    }
    if (pickupDate < todayISO) {
      failValidation('Preferred pick-up/drop-off date cannot be in the past.');
      return;
    }

    if (paymentMethod !== 'cod' && paymentMethod !== 'gcash') {
      failValidation('Please choose either COD or GCash as your payment method.');
      return;
    }

    if (paymentMethod === 'gcash' && !receiptFile) {
      const msg =
        'Please upload a screenshot of your GCash payment receipt before confirming your booking.';
      setReceiptError(msg);
      setSubmitError(msg);
      toast.error('GCash Receipt Required', msg);
      return;
    }

    setSubmitting(true);

    // 1. If GCash, upload receipt image to private Supabase Storage bucket FIRST
    //    (prevents creating an orphaned order row if upload fails)
    let uploadedReceiptPath: string | null = null;
    if (paymentMethod === 'gcash' && receiptFile) {
      setUploadingReceipt(true);
      const sanitizedFileName = sanitizeReceiptFileName(receiptFile.name);
      const storagePath = `${user.id}/${Date.now()}-${sanitizedFileName}`;

      const { error: uploadError } = await supabase.storage
        .from('payment-receipts')
        .upload(storagePath, receiptFile, {
          cacheControl: '3600',
          upsert: false,
          contentType: receiptFile.type || undefined,
        });

      setUploadingReceipt(false);

      if (uploadError) {
        setSubmitting(false);
        const errMsg = `Failed to upload GCash receipt: ${uploadError.message}`;
        setReceiptError(errMsg);
        setSubmitError(errMsg);
        toast.error('Receipt Upload Failed', uploadError.message);
        return;
      }

      uploadedReceiptPath = storagePath;
    }

    const trimmedReference =
      paymentMethod === 'gcash' ? gcashReference.trim() || null : null;

    // 2. Insert parent row into public.orders (keep payment_status = 'Unpaid' until Admin verifies)
    const { data: createdOrder, error: orderError } = await supabase
      .from('orders')
      .insert({
        customer_id: user.id,
        service_mode: serviceMode,
        pickup_address: serviceMode === 'pickup_delivery' ? trimmedAddress : null,
        pickup_lat:
          serviceMode === 'pickup_delivery' &&
          isValidCoordinatePair(pickupLat, pickupLng)
            ? pickupLat
            : null,
        pickup_lng:
          serviceMode === 'pickup_delivery' &&
          isValidCoordinatePair(pickupLat, pickupLng)
            ? pickupLng
            : null,
        pickup_date: pickupDate,
        status: 'pending',
        payment_method: paymentMethod,
        payment_status: 'Unpaid',
        payment_receipt_url: uploadedReceiptPath,
        payment_reference: trimmedReference,
        amount_paid: 0,
        total_amount: grandTotal,
        special_instructions: encodeSpecialInstructions(preferredTime, careNotes),
      })
      .select('id, tracking_code')
      .single();

    if (orderError || !createdOrder) {
      if (uploadedReceiptPath) {
        await supabase.storage
          .from('payment-receipts')
          .remove([uploadedReceiptPath]);
      }
      setSubmitting(false);
      const errMsg =
        orderError?.message ?? 'Failed to create your laundry order. Please try again.';
      setSubmitError(errMsg);
      toast.error('Booking Failed', errMsg);
      return;
    }

    // 3. Insert all cart lines into public.order_items (with unit_price snapshot; subtotal is GENERATED ALWAYS)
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
      // Clean up orphan parent pending order & uploaded receipt if line item insertion failed
      await supabase.from('orders').delete().eq('id', createdOrder.id);
      if (uploadedReceiptPath) {
        await supabase.storage
          .from('payment-receipts')
          .remove([uploadedReceiptPath]);
      }
      setSubmitting(false);
      const errMsg = `Failed to save order items: ${itemsError.message}`;
      setSubmitError(errMsg);
      toast.error('Booking Failed', errMsg);
      return;
    }

    // 4. For GCash bookings with uploaded receipt, also record initial Pending row in public.order_payments
    if (paymentMethod === 'gcash' && uploadedReceiptPath && grandTotal > 0) {
      const { error: ledgerError } = await supabase
        .from('order_payments')
        .insert({
          order_id: createdOrder.id,
          submitted_by: user.id,
          payment_method: 'GCash',
          payment_type: 'Initial',
          amount: grandTotal,
          reference_number: trimmedReference,
          receipt_url: uploadedReceiptPath,
          status: 'Pending',
          notes: 'Initial GCash payment submitted at booking checkout.',
        });

      if (ledgerError) {
        // Non-fatal fallback: orders.payment_receipt_url still stores the receipt
        console.warn('Could not insert initial order_payments row:', ledgerError.message);
      }
    }

    const successMsg =
      paymentMethod === 'gcash'
        ? `Order ${createdOrder.tracking_code} placed! GCash receipt submitted for verification (${formatPHP(grandTotal)}).`
        : `Order ${createdOrder.tracking_code} placed! Total: ${formatPHP(grandTotal)}.`;
    setSubmitSuccess(successMsg);
    toast.success('Booking Confirmed!', successMsg);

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
    <div className="min-h-screen overflow-x-clip bg-transparent text-[#1D1D1F] pb-24 lg:pb-14">
      <Navbar />

      <PageTransition>
        <main className="mx-auto w-[calc(100%-32px)] max-w-[1600px] pt-8 sm:pt-10 lg:w-[92%]">
          <GuestBanner />

          {/* Page Header */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Link
                to="/customer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#007AFF] transition hover:text-[#0066D6] active:scale-[0.97]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to My Orders
              </Link>

              <div className="mt-3">
                <span className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F]">
                  <Sparkles className="h-3.5 w-3.5 text-[#007AFF]" />
                  New Laundry Booking
                </span>
              </div>

              <h1 className="font-display mt-3 text-3xl font-extrabold tracking-[-0.03em] text-[#1D1D1F] sm:text-4xl">
                Build Your Laundry Order
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#3A3A3C] sm:text-[15px]">
                Combine multiple wash, dry-clean, and bulky garment services in one cart with live
                PHP (₱) totals.
              </p>
            </div>
          </div>

          {/* Unsettled Weigh-In Balance Account Lock Banner */}
          <AnimatePresence>
            {unsettledOrder && (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease: APPLE_EASE }}
                role="alert"
                className="glass-panel mt-6 flex flex-col gap-4 rounded-3xl border-amber-300/80 bg-amber-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-sm font-bold text-[#1D1D1F]">
                        New Bookings Paused — Unsettled Weigh-In Balance
                      </p>
                      <span className="rounded-lg border border-amber-300/70 bg-white/90 px-2 py-0.5 font-mono text-[11px] font-bold text-[#1D1D1F]">
                        {unsettledOrder.tracking_code}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#3A3A3C]">
                      Your active order has an unsettled weigh-in balance of{' '}
                      <strong className="font-bold text-rose-700 tabular-nums">
                        {formatPHP(unsettledOrder.remainingBalance)}
                      </strong>{' '}
                      (Paid{' '}
                      <span className="font-semibold tabular-nums">
                        {formatPHP(unsettledOrder.amount_paid)}
                      </span>{' '}
                      of{' '}
                      <span className="font-semibold tabular-nums">
                        {formatPHP(unsettledOrder.total_amount)}
                      </span>
                      ). Please settle this balance via GCash or schedule COD
                      settlement before creating a new booking.
                    </p>
                  </div>
                </div>

                <Link
                  to={`/orders/${unsettledOrder.id}`}
                  className="btn-apple-blue inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold active:scale-[0.97]"
                >
                  <span>Settle Balance</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Success Feedback Banner */}
          <AnimatePresence>
            {submitSuccess && (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease: APPLE_EASE }}
                role="status"
                className="glass-panel mt-6 flex items-center gap-3 rounded-3xl border-emerald-200/80 px-5 py-3.5 text-sm font-medium text-emerald-800"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <span>{submitSuccess} Redirecting to My Orders...</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Catalog Error Banner */}
          {catalogError && (
            <div
              role="alert"
              className="glass-panel mt-6 flex items-start justify-between gap-3 rounded-3xl border-rose-200/80 px-5 py-3.5 text-sm text-rose-800"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{catalogError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadCatalog()}
                className="shrink-0 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 active:scale-[0.97]"
              >
                Retry
              </button>
            </div>
          )}

          {/* Main 2-Column Layout */}
          <div className="mt-7 grid grid-cols-1 items-start gap-6 lg:grid-cols-12 xl:gap-8">
            {/* ================================================================
                LEFT COLUMN: Search, Scrollable Category Pills & Service Cards
            ================================================================ */}
            <section
              aria-label="Laundry Services Catalog"
              className="min-w-0 lg:col-span-7 xl:col-span-8"
            >
              {/* Frosted Search & Category Filter Bar */}
              <div className="glass-panel rounded-3xl p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6E6E73]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search wash, dry-clean, or bulky services..."
                      aria-label="Search services by name"
                      className="block w-full rounded-xl border border-slate-200/80 bg-white/85 py-2.5 pr-4 pl-10 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                    />
                  </div>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategoryId('');
                      }}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/90 px-3.5 py-2.5 text-xs font-semibold text-[#3A3A3C] transition-all hover:bg-white hover:text-[#1D1D1F] active:scale-[0.97]"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reset Filters
                    </button>
                  )}
                </div>

                {/* Horizontal Scrollable Category Filter Pills */}
                {categories.length > 0 && (
                  <div
                    role="group"
                    aria-label="Category filter pills"
                    className="mt-3.5 flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId('')}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-[0.97] ${
                        selectedCategoryId === ''
                          ? 'bg-[#007AFF] text-white shadow-[0_6px_16px_rgba(0,122,255,0.28)]'
                          : 'glass-pill text-[#3A3A3C] hover:bg-white hover:text-[#1D1D1F]'
                      }`}
                    >
                      <span>All Services</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-sans text-[11px] leading-none tabular-nums ${
                          selectedCategoryId === ''
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200/70 text-[#3A3A3C]'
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
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-[0.97] ${
                            active
                              ? 'bg-[#007AFF] text-white shadow-[0_6px_16px_rgba(0,122,255,0.28)]'
                              : 'glass-pill text-[#3A3A3C] hover:bg-white hover:text-[#1D1D1F]'
                          }`}
                        >
                          <span className="whitespace-nowrap">{cat.name}</span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 font-sans text-[11px] leading-none tabular-nums ${
                              active
                                ? 'bg-white/20 text-white'
                                : 'bg-slate-200/70 text-[#3A3A3C]'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Catalog Service Cards */}
              {loadingCatalog ? (
                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <CardSkeleton key={idx} className="rounded-3xl" />
                  ))}
                </div>
              ) : filteredServices.length === 0 ? (
                <div className="glass-panel mt-5 rounded-3xl px-6 py-14 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF]">
                    <Search className="h-5 w-5" />
                  </div>
                  <p className="font-display mt-3.5 text-base font-bold text-[#1D1D1F]">
                    {hasActiveFilters
                      ? 'No services match your filters'
                      : 'No active laundry services available'}
                  </p>
                  <p className="mt-1 text-xs text-[#3A3A3C]">
                    {hasActiveFilters
                      ? 'Try another search term or switch back to all categories.'
                      : 'Please check back soon or contact the shop front desk.'}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategoryId('');
                      }}
                      className="btn-apple-blue mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold active:scale-[0.97]"
                    >
                      Show All Services
                    </button>
                  )}
                </div>
              ) : (
                <motion.div
                  key={selectedCategoryId || 'all'}
                  variants={STAGGER_CONTAINER}
                  initial="hidden"
                  animate="visible"
                  className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:gap-5"
                >
                  {filteredServices.map((service) => {
                    const inCartItem = cartByServiceId.get(service.id);

                    return (
                      <motion.article
                        key={service.id}
                        variants={FADE_UP_ITEM}
                        whileHover={
                          prefersReducedMotion ? undefined : { y: -3, transition: SPRING_SNAPPY }
                        }
                        className={`glass-panel flex flex-col justify-between rounded-3xl p-5 transition-all sm:p-6 ${
                          inCartItem
                            ? 'ring-2 ring-[#007AFF]/45 shadow-[0_16px_40px_rgba(0,122,255,0.10)]'
                            : 'hover:shadow-[0_18px_44px_rgba(15,23,42,0.09)]'
                        }`}
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center rounded-full bg-slate-900/[0.05] px-2.5 py-1 text-[11px] font-semibold text-[#3A3A3C]">
                              {service.categoryName}
                            </span>

                            {inCartItem && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#007AFF]/12 px-2.5 py-1 text-[11px] font-semibold text-[#007AFF]">
                                <Check className="h-3 w-3" />
                                In Cart
                              </span>
                            )}
                          </div>

                          <h3 className="font-display mt-3 break-words text-base font-bold tracking-tight text-[#1D1D1F] sm:text-[17px]">
                            {service.name}
                          </h3>

                          {service.categoryDescription && (
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#3A3A3C]">
                              {service.categoryDescription}
                            </p>
                          )}
                        </div>

                        <div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-slate-200/70 pt-4">
                          <div>
                            <p className="font-sans text-lg font-bold tracking-tight text-[#1D1D1F] tabular-nums">
                              {formatPHP(service.price_per_unit)}{' '}
                              <span className="text-xs font-semibold text-[#6E6E73]">
                                / kg
                              </span>
                            </p>
                            <p className="text-xs font-medium text-[#6E6E73]">
                              Est. weight (kg) &middot; 0.5 kg steps
                            </p>
                          </div>

                          {inCartItem ? (
                            <div className="inline-flex items-center gap-1 rounded-xl border border-[#007AFF]/25 bg-white/95 p-1 shadow-[0_4px_12px_rgba(0,122,255,0.08)]">
                              <button
                                type="button"
                                onClick={() => handleAdjustQuantity(service.id, -1)}
                                disabled={submitting}
                                aria-label={`Decrease ${service.name} estimated weight by 0.5 kg`}
                                className="flex h-8 w-8 items-center justify-center rounded-xl text-[#1D1D1F] transition hover:bg-slate-100 active:scale-[0.97] disabled:opacity-50"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-[3.75rem] text-center font-sans text-xs font-bold text-[#1D1D1F] tabular-nums">
                                {formatKg(inCartItem.quantity)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAdjustQuantity(service.id, 1)}
                                disabled={submitting}
                                aria-label={`Increase ${service.name} estimated weight by 0.5 kg`}
                                className="btn-apple-blue flex h-8 w-8 items-center justify-center rounded-xl active:scale-[0.97] disabled:opacity-50"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddToCart(service)}
                              disabled={submitting}
                              className="btn-apple-blue inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold active:scale-[0.97] disabled:opacity-50"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add to Cart
                            </button>
                          )}
                        </div>
                      </motion.article>
                    );
                  })}
                </motion.div>
              )}
            </section>

            {/* ================================================================
                RIGHT STICKY COLUMN: Frosted Booking Summary & Checkout
            ================================================================ */}
            <aside
              id="booking-cart"
              aria-label="Booking Summary and Checkout"
              className="glass-panel min-w-0 rounded-3xl p-5 sm:p-6 lg:sticky lg:top-24 lg:col-span-5 xl:col-span-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF]">
                    <ShoppingBag className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold tracking-tight text-[#1D1D1F]">
                      Booking Summary
                    </h2>
                    <p className="text-xs text-[#6E6E73] tabular-nums">
                      {cart.length === 0
                        ? 'No services selected yet'
                        : `${cart.length} ${cart.length === 1 ? 'service' : 'services'} in cart`}
                    </p>
                  </div>
                </div>

                {cart.length > 0 && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleClearCart}
                    className="rounded-xl px-2.5 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 active:scale-[0.97] disabled:opacity-50"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {/* Animated Cart Items List */}
              {cart.length === 0 ? (
                <div className="my-5 rounded-2xl border border-dashed border-slate-300/80 bg-white/55 px-4 py-8 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-200/60 text-[#6E6E73]">
                    <ShoppingBag className="h-5 w-5" />
                  </div>
                  <p className="font-display mt-3 text-sm font-bold text-[#1D1D1F]">
                    Your booking cart is empty
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#3A3A3C]">
                    Tap &ldquo;Add to Cart&rdquo; on any service to start building your laundry
                    order.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-2.5">
                  <AnimatePresence initial={false}>
                    {cart.map((item) => {
                      const lineSubtotal = roundCurrency(
                        item.quantity * item.service.price_per_unit,
                      );
                      const qtyValidation = validateWeightKg(item.rawInput);

                      return (
                        <motion.div
                          key={item.service.id}
                          layout
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, y: 8, scale: 0.98 }
                          }
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, x: -16, scale: 0.96 }
                          }
                          transition={SPRING_SNAPPY}
                          className="rounded-2xl border border-white/70 bg-white/75 p-3.5 shadow-[0_4px_14px_rgba(15,23,42,0.04)]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold text-[#1D1D1F]">
                                {item.service.name}
                              </p>
                              <p className="mt-0.5 font-sans text-xs text-[#6E6E73] tabular-nums">
                                {formatPHP(item.service.price_per_unit)} / kg
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleRemoveFromCart(item.service.id)}
                              aria-label={`Remove ${item.service.name} from cart`}
                              className="shrink-0 rounded-xl p-1.5 text-[#6E6E73] transition hover:bg-rose-50 hover:text-rose-600 active:scale-[0.97] disabled:opacity-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                                Estimated Weight (kg)
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => handleAdjustQuantity(item.service.id, -1)}
                                  aria-label={`Decrease ${item.service.name} weight by 0.5 kg`}
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-[#1D1D1F] shadow-2xs transition hover:bg-slate-50 active:scale-[0.97] disabled:opacity-50"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>

                                <div className="relative">
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="0.5"
                                    min="0.5"
                                    disabled={submitting}
                                    value={item.rawInput}
                                    onChange={(e) =>
                                      handleRawQuantityChange(item.service.id, e.target.value)
                                    }
                                    onBlur={() => handleQuantityBlur(item.service.id)}
                                    aria-label={`${item.service.name} estimated weight in kg`}
                                    className={`w-24 rounded-xl border bg-white py-1.5 pr-8 pl-2.5 font-sans text-xs font-semibold text-[#1D1D1F] tabular-nums transition focus:ring-2 focus:outline-none ${
                                      qtyValidation.valid
                                        ? 'border-slate-200/90 focus:border-[#007AFF] focus:ring-[#007AFF]/25'
                                        : 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                                    }`}
                                  />
                                  <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[11px] font-medium text-[#6E6E73]">
                                    kg
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => handleAdjustQuantity(item.service.id, 1)}
                                  aria-label={`Increase ${item.service.name} weight by 0.5 kg`}
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-[#1D1D1F] shadow-2xs transition hover:bg-slate-50 active:scale-[0.97] disabled:opacity-50"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            <p className="self-end pb-1 font-sans text-sm font-bold tracking-tight text-[#1D1D1F] tabular-nums">
                              {formatPHP(lineSubtotal)}
                            </p>
                          </div>

                          {!qtyValidation.valid && qtyValidation.error && (
                            <p className="mt-1.5 text-[11px] font-medium text-rose-600">
                              {qtyValidation.error}
                            </p>
                          )}
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}

              {/* Checkout Form */}
              <form
                onSubmit={(e) => void handleCheckoutSubmit(e)}
                noValidate
                className="mt-5 space-y-4 border-t border-slate-200/70 pt-5"
              >
                <h3 className="font-display text-sm font-bold tracking-tight text-[#1D1D1F]">
                  Fulfillment &amp; Checkout
                </h3>

                {submitError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-2xl border border-rose-200/90 bg-rose-50/90 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* Segmented Toggle: Pick-Up & Delivery vs Walk-In Drop-Off */}
                <fieldset>
                  <legend className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Fulfillment Type <span className="text-rose-500">*</span>
                  </legend>
                  <div className="mt-2 grid grid-cols-2 gap-1 rounded-2xl border border-slate-200/70 bg-slate-200/55 p-1">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleServiceModeChange('pickup_delivery')}
                      aria-pressed={serviceMode === 'pickup_delivery'}
                      className={`flex min-w-0 items-center justify-center gap-1 rounded-xl px-1.5 py-2.5 text-[11px] font-semibold transition-all active:scale-[0.97] sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                        serviceMode === 'pickup_delivery'
                          ? 'bg-white text-[#007AFF] shadow-[0_4px_12px_rgba(15,23,42,0.08)]'
                          : 'text-[#3A3A3C] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <Truck className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Pick-Up &amp; Delivery</span>
                    </button>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleServiceModeChange('walk_in')}
                      aria-pressed={serviceMode === 'walk_in'}
                      className={`flex min-w-0 items-center justify-center gap-1 rounded-xl px-1.5 py-2.5 text-[11px] font-semibold transition-all active:scale-[0.97] sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                        serviceMode === 'walk_in'
                          ? 'bg-white text-[#007AFF] shadow-[0_4px_12px_rgba(15,23,42,0.08)]'
                          : 'text-[#3A3A3C] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <Store className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Walk-In Drop-Off</span>
                    </button>
                  </div>
                </fieldset>

                {/* Smoothly Animated Address & Schedule Details */}
                <AnimatePresence mode="wait" initial={false}>
                  {serviceMode === 'pickup_delivery' ? (
                    <motion.div
                      key="pickup-fields"
                      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: APPLE_EASE }}
                      className="space-y-3.5"
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor="booking-pickup-address"
                            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                          >
                            <MapPin className="h-3.5 w-3.5 text-[#007AFF]" />
                            Pick-Up Address &amp; Landmark{' '}
                            <span className="text-rose-500">*</span>
                          </label>

                          <div className="flex flex-wrap items-center gap-2">
                            {!isGuest &&
                              (profile?.default_address?.trim() ? (
                                pickupAddress.trim() !==
                                  profile.default_address.trim() && (
                                  <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={() => {
                                      setPickupAddress(
                                        profile.default_address ?? '',
                                      );
                                      hasEditedAddressRef.current = false;
                                    }}
                                    className="text-xs font-semibold text-[#007AFF] transition hover:text-[#0066D6] active:scale-[0.97]"
                                  >
                                    Use saved default
                                  </button>
                                )
                              ) : (
                                <Link
                                  to="/profile"
                                  state={{ from: '/customer/book' }}
                                  className="text-xs font-semibold text-[#007AFF] transition hover:text-[#0066D6]"
                                >
                                  Set Default &rarr;
                                </Link>
                              ))}

                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => setMapPickerOpen(true)}
                              className="glass-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#007AFF] transition hover:bg-white active:scale-[0.97] disabled:opacity-50"
                            >
                              <MapPin className="h-3.5 w-3.5" />
                              <span>
                                {isValidCoordinatePair(pickupLat, pickupLng)
                                  ? 'Adjust Pin'
                                  : 'Pin on Map'}
                              </span>
                            </button>
                          </div>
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
                          placeholder="House/Unit No., Gate Color, Street, Barangay, Mati City"
                          className="block w-full rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                        />

                        <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E73]">
                          <MapPin className="h-3 w-3 shrink-0 text-[#007AFF]" />
                          <span>
                            Door-to-door service area: Mati City, Davao Oriental
                          </span>
                        </p>

                        {isValidCoordinatePair(pickupLat, pickupLng) && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/85 bg-emerald-50/80 px-3 py-2 text-xs">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                  Location Pinned
                                </span>
                                <span className="font-sans text-[11px] font-medium text-[#3A3A3C] tabular-nums">
                                  ({formatCoordinates(pickupLat, pickupLng as number)})
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => setMapPickerOpen(true)}
                                  className="text-[11px] font-semibold text-[#007AFF] transition hover:text-[#0066D6]"
                                >
                                  Adjust Pin
                                </button>
                                <span aria-hidden="true" className="text-slate-300">
                                  &middot;
                                </span>
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={handleClearPinnedLocation}
                                  className="text-[11px] font-semibold text-rose-600 transition hover:text-rose-700"
                                >
                                  Clear Pin
                                </button>
                              </div>
                            </div>

                            <OrderLocationMap
                              lat={pickupLat}
                              lng={pickupLng}
                              address={pickupAddress}
                              title="Pinned House Preview"
                              compact
                            />
                          </div>
                        )}
                      </div>

                      {/* Pick-Up Date & Preferred Time */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="booking-pickup-date"
                            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                          >
                            <Calendar className="h-3.5 w-3.5 text-[#007AFF]" />
                            Pick-Up Date <span className="text-rose-500">*</span>
                          </label>
                          <input
                            id="booking-pickup-date"
                            type="date"
                            required
                            min={todayISO}
                            disabled={submitting}
                            value={pickupDate}
                            onChange={(e) => setPickupDate(e.target.value)}
                            className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/90 px-3 py-2.5 text-sm text-[#1D1D1F] tabular-nums transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="booking-preferred-time"
                            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                          >
                            <Clock className="h-3.5 w-3.5 text-[#007AFF]" />
                            Preferred Time
                          </label>
                          <input
                            id="booking-preferred-time"
                            type="time"
                            disabled={submitting}
                            value={preferredTime}
                            onChange={(e) => setPreferredTime(e.target.value)}
                            className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/90 px-3 py-2.5 text-sm text-[#1D1D1F] tabular-nums transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                          />
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="walkin-fields"
                      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: APPLE_EASE }}
                      className="space-y-3.5"
                    >
                      <div className="flex items-start gap-2.5 rounded-2xl border border-[#007AFF]/15 bg-[#007AFF]/[0.06] px-3.5 py-3 text-xs leading-relaxed text-[#3A3A3C]">
                        <Store className="mt-0.5 h-4 w-4 shrink-0 text-[#007AFF]" />
                        <span>
                          Drop off your garments directly at the{' '}
                          <strong className="font-semibold text-[#1D1D1F]">
                            FreshPress Shop Front Desk
                          </strong>{' '}
                          on your scheduled date. No pick-up address needed.
                        </span>
                      </div>

                      {/* Drop-Off Date & Preferred Time */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="booking-pickup-date"
                            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                          >
                            <Calendar className="h-3.5 w-3.5 text-[#007AFF]" />
                            Drop-Off Date <span className="text-rose-500">*</span>
                          </label>
                          <input
                            id="booking-pickup-date"
                            type="date"
                            required
                            min={todayISO}
                            disabled={submitting}
                            value={pickupDate}
                            onChange={(e) => setPickupDate(e.target.value)}
                            className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/90 px-3 py-2.5 text-sm text-[#1D1D1F] tabular-nums transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="booking-preferred-time"
                            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                          >
                            <Clock className="h-3.5 w-3.5 text-[#007AFF]" />
                            Preferred Time
                          </label>
                          <input
                            id="booking-preferred-time"
                            type="time"
                            disabled={submitting}
                            value={preferredTime}
                            onChange={(e) => setPreferredTime(e.target.value)}
                            className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/90 px-3 py-2.5 text-sm text-[#1D1D1F] tabular-nums transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Payment Method Pill Selector: ONLY COD & GCash */}
                <fieldset>
                  <legend className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                    Payment Method <span className="text-rose-500">*</span>
                  </legend>
                  <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handlePaymentMethodChange('cod')}
                      aria-pressed={paymentMethod === 'cod'}
                      className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-left transition-all active:scale-[0.97] ${
                        paymentMethod === 'cod'
                          ? 'border-[#007AFF] bg-[#007AFF]/[0.08] ring-2 ring-[#007AFF]/20'
                          : 'border-slate-200/85 bg-white/80 hover:bg-white'
                      }`}
                    >
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          paymentMethod === 'cod'
                            ? 'bg-[#007AFF] text-white'
                            : 'bg-slate-100 text-[#6E6E73]'
                        }`}
                      >
                        <Banknote className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#1D1D1F]">
                          Cash on Delivery
                        </span>
                        <span className="block truncate text-[11px] text-[#6E6E73]">
                          COD settlement
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handlePaymentMethodChange('gcash')}
                      aria-pressed={paymentMethod === 'gcash'}
                      className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-left transition-all active:scale-[0.97] ${
                        paymentMethod === 'gcash'
                          ? 'border-[#007AFF] bg-[#007AFF]/[0.08] ring-2 ring-[#007AFF]/20'
                          : 'border-slate-200/85 bg-white/80 hover:bg-white'
                      }`}
                    >
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          paymentMethod === 'gcash'
                            ? 'bg-[#007AFF] text-white'
                            : 'bg-slate-100 text-[#6E6E73]'
                        }`}
                      >
                        <Smartphone className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#1D1D1F]">GCash</span>
                        <span className="block truncate text-[11px] text-[#6E6E73]">
                          QR &amp; receipt upload
                        </span>
                      </div>
                    </button>
                  </div>
                </fieldset>

                {/* Animated Nested GCash Payment Panel (QR + Reference + Receipt Upload) */}
                <AnimatePresence initial={false}>
                  {paymentMethod === 'gcash' && (
                    <motion.div
                      key="gcash-payment-panel"
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, height: 0, y: -6 }
                      }
                      animate={{ opacity: 1, height: 'auto', y: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, height: 0, y: -6 }
                      }
                      transition={{ duration: 0.24, ease: APPLE_EASE }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-4 rounded-2xl border border-[#007AFF]/20 bg-white/75 p-4 shadow-[0_8px_24px_rgba(0,122,255,0.07),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-xl backdrop-saturate-150">
                        {/* Header */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#007AFF]/12 text-[#007AFF]">
                              <QrCode className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#1D1D1F]">
                                Scan &amp; Pay via GCash
                              </p>
                              <p className="text-[11px] text-[#6E6E73]">
                                Upload your receipt screenshot to verify
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-[#007AFF]/10 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#007AFF]">
                            Required
                          </span>
                        </div>

                        {/* Centered Solid Pure-White QR Quiet Zone (Always Pure White Across All Themes) */}
                        <div className="flex flex-col items-center text-center">
                          <div className="qr-safe-white w-full max-w-[200px] rounded-2xl bg-white p-3 shadow-md ring-1 ring-slate-200/70">
                            {qrImageError ? (
                              <div className="qr-safe-white flex aspect-square w-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white p-3 text-center">
                                <QrCode className="h-10 w-10 text-[#007AFF]" />
                                <p className="mt-2 text-[11px] font-semibold text-[#1D1D1F]">
                                  GCash QR Code
                                </p>
                                <p className="mt-0.5 text-[10px] leading-snug text-[#6E6E73]">
                                  Place QR image at /images/gcash-qr.png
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
                            Scan &amp; pay exact total:{' '}
                            <span className="font-sans font-extrabold tracking-tight text-[#007AFF] tabular-nums">
                              {formatPHP(grandTotal)}
                            </span>
                          </p>
                        </div>

                        {/* Optional GCash Reference Number */}
                        <div>
                          <label
                            htmlFor="booking-gcash-reference"
                            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                          >
                            <Hash className="h-3.5 w-3.5 text-[#007AFF]" />
                            GCash Reference Number{' '}
                            <span className="font-normal normal-case text-[#6E6E73]">
                              (optional)
                            </span>
                          </label>
                          <input
                            id="booking-gcash-reference"
                            type="text"
                            maxLength={64}
                            disabled={submitting}
                            value={gcashReference}
                            onChange={(e) => setGcashReference(e.target.value)}
                            placeholder="e.g., 1002 3456 7890"
                            className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 font-sans text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] tabular-nums transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                          />
                        </div>

                        {/* Upload Payment Receipt Dropzone / Preview */}
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="booking-gcash-receipt"
                              className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                            >
                              <UploadCloud className="h-3.5 w-3.5 text-[#007AFF]" />
                              Upload Payment Receipt{' '}
                              <span className="text-rose-500">*</span>
                            </label>
                            <span className="text-[10.5px] font-medium text-[#6E6E73]">
                              JPG, PNG, WEBP &middot; max 5MB
                            </span>
                          </div>

                          <input
                            ref={receiptInputRef}
                            id="booking-gcash-receipt"
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                            disabled={submitting}
                            onChange={handleReceiptInputChange}
                            className="sr-only"
                          />

                          {receiptFile && receiptPreviewUrl ? (
                            <div className="mt-2 rounded-2xl border border-[#007AFF]/25 bg-white/90 p-3 shadow-2xs">
                              <div className="flex items-center gap-3">
                                <img
                                  src={receiptPreviewUrl}
                                  alt="Selected GCash receipt preview"
                                  className="h-16 w-16 shrink-0 rounded-xl border border-slate-200/80 bg-slate-50 object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-bold text-[#1D1D1F]">
                                    {receiptFile.name}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-[#6E6E73] tabular-nums">
                                    {formatFileSize(receiptFile.size)} &middot; Ready to
                                    upload
                                  </p>
                                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={submitting}
                                      onClick={() => receiptInputRef.current?.click()}
                                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F] transition-all hover:bg-slate-50 active:scale-[0.97] disabled:opacity-50"
                                    >
                                      Change
                                    </button>
                                    <button
                                      type="button"
                                      disabled={submitting}
                                      onClick={handleRemoveReceipt}
                                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition-all hover:bg-rose-50 active:scale-[0.97] disabled:opacity-50"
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
                                if (!submitting) setIsDraggingReceipt(true);
                              }}
                              onDragLeave={() => setIsDraggingReceipt(false)}
                              onDrop={handleReceiptDrop}
                              onClick={() => {
                                if (!submitting) receiptInputRef.current?.click();
                              }}
                              role="button"
                              tabIndex={submitting ? -1 : 0}
                              onKeyDown={(e) => {
                                if (
                                  !submitting &&
                                  (e.key === 'Enter' || e.key === ' ')
                                ) {
                                  e.preventDefault();
                                  receiptInputRef.current?.click();
                                }
                              }}
                              className={`mt-2 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-5 text-center transition-all active:scale-[0.99] ${
                                receiptError
                                  ? 'border-rose-300 bg-rose-50/50'
                                  : isDraggingReceipt
                                    ? 'border-[#007AFF] bg-[#007AFF]/[0.08]'
                                    : 'border-slate-300/85 bg-white/80 hover:border-[#007AFF]/50 hover:bg-white'
                              }`}
                            >
                              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#007AFF]/10 text-[#007AFF]">
                                <UploadCloud className="h-5 w-5" />
                              </div>
                              <p className="mt-2.5 text-xs font-bold text-[#1D1D1F]">
                                Click to upload or drag &amp; drop
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#6E6E73]">
                                GCash receipt screenshot (.jpg, .png, .webp &middot; max 5MB)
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

                        {/* Shop Scale Weigh-In Weight Estimate Notice */}
                        <div className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/75 px-3 py-2.5 text-[11.5px] leading-relaxed text-[#3A3A3C]">
                          <Scale className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span>
                            Weight entered at booking is an estimate. Final weight
                            is verified on our shop scale before washing—if actual
                            weight differs, any remaining balance or refund will
                            update automatically on your live tracker (unpaid
                            excess weight may be returned unwashed upon request).
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Special Garment Care Notes (Optional) */}
                <div>
                  <label
                    htmlFor="booking-care-notes"
                    className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#007AFF]" />
                    Care Notes{' '}
                    <span className="font-normal normal-case text-[#6E6E73]">(optional)</span>
                  </label>
                  <textarea
                    id="booking-care-notes"
                    rows={2}
                    maxLength={500}
                    disabled={submitting}
                    value={careNotes}
                    onChange={(e) => setCareNotes(e.target.value)}
                    placeholder="e.g., Separate white shirts, low-heat dry, delicate fabric..."
                    className="mt-1.5 block w-full rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#6E6E73] transition focus:border-[#007AFF] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/25 focus:outline-none"
                  />
                </div>

                {/* Live Grand Total & Estimated Weight Row */}
                <div className="space-y-2 rounded-2xl border border-white/70 bg-white/80 px-4 py-3.5 shadow-[0_4px_14px_rgba(15,23,42,0.04)]">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200/65 pb-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#3A3A3C]">
                      <Scale className="h-3.5 w-3.5 text-[#007AFF]" />
                      Total Est. Weight
                    </span>
                    <span className="font-sans font-bold text-[#1D1D1F] tabular-nums">
                      {formatKg(totalEstimatedWeightKg, 1)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="block text-xs font-semibold text-[#3A3A3C]">
                        Estimated Grand Total
                      </span>
                      <span className="text-[11px] text-[#6E6E73] tabular-nums">
                        {cart.length} {cart.length === 1 ? 'service' : 'services'}
                      </span>
                    </div>
                    <span className="font-sans text-xl font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
                      {formatPHP(grandTotal)}
                    </span>
                  </div>
                </div>

                {/* Confirm Booking CTA */}
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    checkingBalanceLock ||
                    Boolean(unsettledOrder) ||
                    Boolean(submitSuccess) ||
                    cart.length === 0
                  }
                  className="btn-apple-blue flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-semibold active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {unsettledOrder ? (
                    <span>Settle Unpaid Balance to Book Again</span>
                  ) : submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>
                        {uploadingReceipt
                          ? 'Uploading GCash Receipt...'
                          : 'Confirming Booking...'}
                      </span>
                    </>
                  ) : isGuest ? (
                    <>
                      <Lock className="h-4 w-4" />
                      <span>Place Laundry Order</span>
                      {cart.length > 0 && (
                        <span className="font-sans text-xs tabular-nums opacity-95">
                          &middot; {formatPHP(grandTotal)}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <span>Confirm Booking</span>
                      {cart.length > 0 && (
                        <span className="font-sans text-xs tabular-nums opacity-95">
                          &middot; {formatPHP(grandTotal)}
                        </span>
                      )}
                    </>
                  )}
                </button>

                {isGuest && (
                  <p className="flex items-center justify-center gap-1.5 text-center text-[11.5px] font-medium text-[#6E6E73]">
                    <Lock className="h-3 w-3 shrink-0 text-[#007AFF]" />
                    <span>
                      {cart.length === 0
                        ? 'Select a service above to preview checkout · Account required to submit'
                        : 'Account required to submit real laundry orders'}
                    </span>
                  </p>
                )}
              </form>
            </aside>
          </div>
        </main>
      </PageTransition>

      {/* Mobile Sticky Bottom Cart Jump Bar (375px convenience, hidden on lg+) */}
      <AnimatePresence>
        {cart.length > 0 && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
            transition={SPRING_SNAPPY}
            className="fixed inset-x-3 bottom-3 z-30 lg:hidden"
          >
            <div className="glass-panel flex items-center justify-between gap-3 rounded-3xl px-4 py-3 shadow-[0_14px_36px_rgba(15,23,42,0.14)]">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#6E6E73] tabular-nums">
                  {cart.length} {cart.length === 1 ? 'service' : 'services'} &middot;{' '}
                  {formatKg(totalEstimatedWeightKg, 1)}
                </p>
                <p className="truncate font-sans text-base font-extrabold tracking-tight text-[#1D1D1F] tabular-nums">
                  {formatPHP(grandTotal)}
                </p>
              </div>
              <a
                href="#booking-cart"
                className="btn-apple-blue inline-flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold active:scale-[0.97]"
              >
                <ShoppingBag className="h-4 w-4" />
                Review &amp; Checkout
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Door-to-Door Location Map Picker Modal */}
      <LocationPickerModal
        open={mapPickerOpen}
        initialAddress={pickupAddress}
        initialLat={pickupLat}
        initialLng={pickupLng}
        onConfirm={handleConfirmPickedLocation}
        onClose={() => setMapPickerOpen(false)}
      />

      {/* Guest Mode Auth Prompt Modal */}
      <GuestPromptModal
        open={guestModalOpen}
        actionLabel="Place Laundry Order"
        onClose={() => setGuestModalOpen(false)}
      />
    </div>
  );
}
