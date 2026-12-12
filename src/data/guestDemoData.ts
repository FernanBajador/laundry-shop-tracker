import type {
  Order,
  OrderPayment,
  OrderReview,
  OrderStatusLog,
  Service,
  ServiceCategory,
  UnitType,
} from '../types/database';
import type {
  ClaimStubCustomer,
  ClaimStubLineItem,
} from '../components/orders/ClaimStubModal';
import { getTodayLocalISODate } from '../utils/orders';

export interface GuestPreviewCatalogService extends Service {
  categoryName: string;
  categoryDescription: string | null;
}

export const GUEST_FALLBACK_CATEGORIES: ServiceCategory[] = [
  {
    id: 'guest-cat-regular',
    name: 'Regular Laundry',
    description:
      'Everyday garments gently washed, tumble dried, and neatly folded.',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'guest-cat-express',
    name: 'Express Service',
    description:
      'Priority wash, dry, and fold cycle returned fresh the same day.',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'guest-cat-bulky',
    name: 'Bulky Items',
    description:
      'High-capacity deep wash for comforters, duvets, blankets, and bedsheets.',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'guest-cat-specialty',
    name: 'Specialty Care',
    description:
      'Delicate fabric treatment and crisp pressing for office wear and linens.',
    created_at: '2026-01-01T00:00:00.000Z',
  },
];

export const GUEST_FALLBACK_SERVICES: GuestPreviewCatalogService[] = [
  {
    id: 'guest-svc-wash-fold',
    category_id: 'guest-cat-regular',
    name: 'Wash, Dry & Fold',
    unit_type: 'kg',
    price_per_unit: 35,
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
    categoryName: 'Regular Laundry',
    categoryDescription:
      'Everyday garments sorted by color, washed with premium detergent, dried, and neatly folded.',
  },
  {
    id: 'guest-svc-express',
    category_id: 'guest-cat-express',
    name: 'Express Same-Day Wash & Fold',
    unit_type: 'kg',
    price_per_unit: 85,
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
    categoryName: 'Express Service',
    categoryDescription:
      'Priority bay allocation for urgent loads returned fresh on the same day.',
  },
  {
    id: 'guest-svc-comforter',
    category_id: 'guest-cat-bulky',
    name: 'Comforter / Duvet Wash',
    unit_type: 'kg',
    price_per_unit: 75,
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
    categoryName: 'Bulky Items',
    categoryDescription:
      'Deep-sanitize heavy-duty wash and multi-cycle drying for comforters and duvets.',
  },
  {
    id: 'guest-svc-bedsheets',
    category_id: 'guest-cat-bulky',
    name: 'Bedsheets, Towels & Linens',
    unit_type: 'kg',
    price_per_unit: 55,
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
    categoryName: 'Bulky Items',
    categoryDescription:
      'Hygienic warm wash and crisp folding for household sheets, pillowcases, and towels.',
  },
  {
    id: 'guest-svc-press',
    category_id: 'guest-cat-specialty',
    name: 'Wash, Dry & Steam Press',
    unit_type: 'kg',
    price_per_unit: 65,
    is_active: true,
    created_at: '2026-01-01T00:00:00.000Z',
    categoryName: 'Specialty Care',
    categoryDescription:
      'Gentle wash and crisp steam pressing for workwear, uniforms, and collared shirts.',
  },
];

export const GUEST_DEMO_CUSTOMER_ID = 'guest-demo-customer';

export interface GuestDashboardOrderItem {
  id: string;
  service_id: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  serviceName: string;
  unitType: UnitType | null;
}

export interface GuestDashboardOrder extends Order {
  items: GuestDashboardOrderItem[];
}

export interface GuestDemoOrderDetail {
  order: Order;
  customer: ClaimStubCustomer;
  items: ClaimStubLineItem[];
  payments: OrderPayment[];
  statusLogs: OrderStatusLog[];
  review: OrderReview | null;
}

function getOffsetLocalISODate(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getOffsetISOString(offsetHours: number): string {
  return new Date(Date.now() + offsetHours * 60 * 60 * 1000).toISOString();
}

export function buildGuestDemoOrders(): GuestDashboardOrder[] {
  const todayISO = getTodayLocalISODate();
  const yesterdayISO = getOffsetLocalISODate(-1);

  return [
    {
      id: 'demo-1',
      tracking_code: 'LND-DEMO01',
      customer_id: GUEST_DEMO_CUSTOMER_ID,
      service_mode: 'pickup_delivery',
      pickup_address:
        'Rizal St., Brgy. Central, Mati City, Davao Oriental',
      pickup_lat: 6.9551,
      pickup_lng: 126.2166,
      pickup_date: todayISO,
      status: 'washing',
      payment_method: 'gcash',
      payment_status: 'Paid',
      payment_receipt_url: null,
      payment_reference: '1002 8473 9921',
      weight_verified: true,
      weight_verified_at: getOffsetISOString(-2),
      weight_adjustment_note:
        'Shop scale confirmed 8.0 kg (matches booking estimate). GCash payment verified.',
      amount_paid: 280,
      total_amount: 280,
      estimated_delivery_at: getOffsetISOString(22),
      assigned_rider: 'Mark Santos (0917-555-0142)',
      special_instructions:
        '[Preferred Time: 09:00] Separate white shirts and use gentle fabric softener.',
      delivery_confirmed_by_customer: false,
      delivery_confirmed_at: null,
      delivery_disputed: false,
      delivery_dispute_note: null,
      delivery_disputed_at: null,
      created_at: getOffsetISOString(-5),
      items: [
        {
          id: 'demo-1-item-1',
          service_id: 'demo-svc-wash-fold',
          quantity: 8.0,
          unit_price: 35,
          subtotal: 280,
          serviceName: 'Wash, Dry & Fold',
          unitType: 'kg',
        },
      ],
    },
    {
      id: 'demo-2',
      tracking_code: 'LND-DEMO02',
      customer_id: GUEST_DEMO_CUSTOMER_ID,
      service_mode: 'pickup_delivery',
      pickup_address:
        'Purok Mabuhay, Brgy. Matiao, Mati City, Davao Oriental',
      pickup_lat: 6.9604,
      pickup_lng: 126.2405,
      pickup_date: yesterdayISO,
      status: 'out_for_delivery',
      payment_method: 'cod',
      payment_status: 'Unpaid',
      payment_receipt_url: null,
      payment_reference: null,
      weight_verified: true,
      weight_verified_at: getOffsetISOString(-7),
      weight_adjustment_note:
        'Shop scale verified at 6.5 kg (estimated 6.0 kg). COD total reconciled to ₱552.50.',
      amount_paid: 0,
      total_amount: 552.5,
      estimated_delivery_at: getOffsetISOString(1),
      assigned_rider: 'Carlo Reyes (0918-555-0198)',
      special_instructions:
        '[Preferred Time: 13:30] Please call lobby reception upon arrival.',
      delivery_confirmed_by_customer: false,
      delivery_confirmed_at: null,
      delivery_disputed: false,
      delivery_dispute_note: null,
      delivery_disputed_at: null,
      created_at: getOffsetISOString(-10),
      items: [
        {
          id: 'demo-2-item-1',
          service_id: 'demo-svc-express',
          quantity: 6.5,
          unit_price: 85,
          subtotal: 552.5,
          serviceName: 'Express Same-Day',
          unitType: 'kg',
        },
      ],
    },
  ];
}

export function getGuestDemoOrderDetail(
  id: string | undefined,
): GuestDemoOrderDetail | null {
  if (id !== 'demo-1' && id !== 'demo-2') {
    return null;
  }

  const demoOrders = buildGuestDemoOrders();
  const matched = demoOrders.find((o) => o.id === id);
  if (!matched) return null;

  const { items: rawItems, ...order } = matched;

  const items: ClaimStubLineItem[] = rawItems.map((item) => ({
    id: item.id,
    serviceName: item.serviceName,
    unitType: item.unitType,
    quantity: item.quantity,
    unit_price: item.unit_price,
    subtotal: item.subtotal,
  }));

  const customer: ClaimStubCustomer = {
    full_name: 'Guest Preview Customer',
    phone: '0917 555 0100',
  };

  if (id === 'demo-1') {
    return {
      order,
      customer,
      items,
      payments: [
        {
          id: 'demo-pay-1',
          order_id: 'demo-1',
          submitted_by: GUEST_DEMO_CUSTOMER_ID,
          payment_method: 'GCash',
          payment_type: 'Initial',
          amount: 280,
          reference_number: '1002 8473 9921',
          receipt_url: null,
          status: 'Approved',
          verified_by: 'demo-admin',
          verified_at: getOffsetISOString(-2),
          notes: 'Initial GCash payment verified by shop cashier.',
          created_at: getOffsetISOString(-5),
        },
      ],
      statusLogs: [
        {
          id: 'demo-1-log-4',
          order_id: 'demo-1',
          status: 'washing',
          updated_by: 'demo-admin',
          location_note: 'Wash Bay #3 — Main Facility',
          notes:
            '8.0 kg load currently in gentle wash & rinse cycle with mild fabric softener.',
          changed_at: getOffsetISOString(-1),
        },
        {
          id: 'demo-1-log-3',
          order_id: 'demo-1',
          status: 'picked_up',
          updated_by: 'demo-admin',
          location_note: 'Shop Weigh-In Scale',
          notes:
            'Shop weigh-in verified: 8.0 kg confirmed on calibrated digital scale. Total ₱280.00 settled via GCash.',
          changed_at: getOffsetISOString(-2),
        },
        {
          id: 'demo-1-log-2',
          order_id: 'demo-1',
          status: 'picked_up',
          updated_by: 'demo-admin',
          location_note: 'Brgy. Central, Mati City',
          notes: 'Picked up by Rider Mark Santos (0917-555-0142).',
          changed_at: getOffsetISOString(-3.5),
        },
        {
          id: 'demo-1-log-1',
          order_id: 'demo-1',
          status: 'pending',
          updated_by: GUEST_DEMO_CUSTOMER_ID,
          location_note: 'Online Booking Portal',
          notes: 'Order booked online for doorstep pick-up.',
          changed_at: getOffsetISOString(-5),
        },
      ],
      review: null,
    };
  }

  return {
    order,
    customer,
    items,
    payments: [],
    statusLogs: [
      {
        id: 'demo-2-log-6',
        order_id: 'demo-2',
        status: 'out_for_delivery',
        updated_by: 'demo-admin',
        location_note: 'En Route to Brgy. Matiao, Mati City',
        notes:
          'Rider Carlo Reyes (0918-555-0198) is out for delivery. COD amount to collect: ₱552.50.',
        changed_at: getOffsetISOString(-0.5),
      },
      {
        id: 'demo-2-log-5',
        order_id: 'demo-2',
        status: 'folding',
        updated_by: 'demo-admin',
        location_note: 'Quality Control & Packing Table',
        notes:
          'Garments neatly folded, inspected, and sealed in moisture-safe bags.',
        changed_at: getOffsetISOString(-2),
      },
      {
        id: 'demo-2-log-4',
        order_id: 'demo-2',
        status: 'drying',
        updated_by: 'demo-admin',
        location_note: 'Express Dryer Bay #1',
        notes: 'Priority low-heat tumble drying completed.',
        changed_at: getOffsetISOString(-4),
      },
      {
        id: 'demo-2-log-3',
        order_id: 'demo-2',
        status: 'washing',
        updated_by: 'demo-admin',
        location_note: 'Express Wash Bay #1',
        notes: 'Express Same-Day wash cycle started.',
        changed_at: getOffsetISOString(-6),
      },
      {
        id: 'demo-2-log-2',
        order_id: 'demo-2',
        status: 'picked_up',
        updated_by: 'demo-admin',
        location_note: 'Shop Weigh-In Scale',
        notes:
          'Shop weigh-in verified: 6.5 kg confirmed on calibrated scale. COD total updated to ₱552.50.',
        changed_at: getOffsetISOString(-7),
      },
      {
        id: 'demo-2-log-1',
        order_id: 'demo-2',
        status: 'pending',
        updated_by: GUEST_DEMO_CUSTOMER_ID,
        location_note: 'Online Booking Portal',
        notes: 'Express Same-Day pick-up scheduled online.',
        changed_at: getOffsetISOString(-10),
      },
    ],
    review: null,
  };
}
