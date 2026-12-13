// ============================================================================
// Database Types — 100% synced with supabase/schema.sql
// Uses `type` aliases so every table/view satisfies PostgREST's
// `Record<string, unknown>` constraint in @supabase/supabase-js v2.
// ============================================================================

export type UserRole = 'admin' | 'customer';

export type UnitType = 'kg';

export type ServiceMode = 'pickup_delivery' | 'walk_in';

export const ORDER_STATUSES = [
  'pending',
  'picked_up',
  'washing',
  'drying',
  'folding',
  'out_for_delivery',
  'completed',
  'cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type PaymentMethod = 'cod' | 'gcash' | 'cash_walkin';

export const PAYMENT_STATUSES = [
  'Unpaid',
  'Partial',
  'Paid',
  'Refund Due',
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type LedgerPaymentMethod = 'GCash' | 'COD' | 'Cash';

export type OrderPaymentType = 'Initial' | 'Balance Adjustment' | 'Refund';

export type OrderPaymentStatus = 'Pending' | 'Approved' | 'Rejected';

// ----------------------------------------------------------------------------
// 7 Normalized 3NF Table Types
// ----------------------------------------------------------------------------

export type Profile = {
  id: string;
  full_name: string;
  phone: string | null;
  default_address: string | null;
  role: UserRole;
  is_blocked: boolean;
  blocked_at: string | null;
  blocked_reason: string | null;
  created_at: string;
};

export type ProfileInsert = {
  id: string;
  full_name: string;
  phone?: string | null;
  default_address?: string | null;
  role?: UserRole;
  is_blocked?: boolean;
  blocked_at?: string | null;
  blocked_reason?: string | null;
  created_at?: string;
};

export type ProfileUpdate = {
  id?: string;
  full_name?: string;
  phone?: string | null;
  default_address?: string | null;
  role?: UserRole;
  is_blocked?: boolean;
  blocked_at?: string | null;
  blocked_reason?: string | null;
  created_at?: string;
};

export type ServiceCategory = {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
};

export type ServiceCategoryInsert = {
  id?: string;
  name: string;
  description?: string | null;
  created_at?: string;
};

export type ServiceCategoryUpdate = {
  id?: string;
  name?: string;
  description?: string | null;
  created_at?: string;
};

export type Service = {
  id: string;
  category_id: string;
  name: string;
  unit_type: UnitType;
  price_per_unit: number;
  is_active: boolean;
  created_at: string;
};

export type ServiceInsert = {
  id?: string;
  category_id: string;
  name: string;
  unit_type?: UnitType;
  price_per_unit: number;
  is_active?: boolean;
  created_at?: string;
};

export type ServiceUpdate = {
  id?: string;
  category_id?: string;
  name?: string;
  unit_type?: UnitType;
  price_per_unit?: number;
  is_active?: boolean;
  created_at?: string;
};

export type Order = {
  id: string;
  tracking_code: string;
  customer_id: string;
  service_mode: ServiceMode;
  pickup_address: string | null;
  pickup_lat?: number | null;
  pickup_lng?: number | null;
  pickup_date: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_receipt_url?: string | null;
  payment_reference?: string | null;
  weight_verified?: boolean;
  weight_verified_at?: string | null;
  weight_adjustment_note?: string | null;
  amount_paid?: number;
  total_amount: number;
  estimated_delivery_at: string | null;
  assigned_rider: string | null;
  special_instructions: string | null;
  delivery_confirmed_by_customer?: boolean;
  delivery_confirmed_at?: string | null;
  delivery_disputed?: boolean;
  delivery_dispute_note?: string | null;
  delivery_disputed_at?: string | null;
  created_at: string;
};

export type OrderInsert = {
  id?: string;
  tracking_code?: string;
  customer_id: string;
  service_mode?: ServiceMode;
  pickup_address?: string | null;
  pickup_lat?: number | null;
  pickup_lng?: number | null;
  pickup_date?: string;
  status?: OrderStatus;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  payment_receipt_url?: string | null;
  payment_reference?: string | null;
  weight_verified?: boolean;
  weight_verified_at?: string | null;
  weight_adjustment_note?: string | null;
  amount_paid?: number;
  total_amount?: number;
  estimated_delivery_at?: string | null;
  assigned_rider?: string | null;
  special_instructions?: string | null;
  delivery_confirmed_by_customer?: boolean;
  delivery_confirmed_at?: string | null;
  delivery_disputed?: boolean;
  delivery_dispute_note?: string | null;
  delivery_disputed_at?: string | null;
  created_at?: string;
};

export type OrderUpdate = {
  id?: string;
  tracking_code?: string;
  customer_id?: string;
  service_mode?: ServiceMode;
  pickup_address?: string | null;
  pickup_lat?: number | null;
  pickup_lng?: number | null;
  pickup_date?: string;
  status?: OrderStatus;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  payment_receipt_url?: string | null;
  payment_reference?: string | null;
  weight_verified?: boolean;
  weight_verified_at?: string | null;
  weight_adjustment_note?: string | null;
  amount_paid?: number;
  total_amount?: number;
  estimated_delivery_at?: string | null;
  assigned_rider?: string | null;
  special_instructions?: string | null;
  delivery_confirmed_by_customer?: boolean;
  delivery_confirmed_at?: string | null;
  delivery_disputed?: boolean;
  delivery_dispute_note?: string | null;
  delivery_disputed_at?: string | null;
  created_at?: string;
};

export type OrderItem = {
  id: string;
  order_id: string;
  service_id: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
};

export type OrderItemInsert = {
  id?: string;
  order_id: string;
  service_id: string;
  quantity: number;
  unit_price: number;
};

export type OrderItemUpdate = {
  id?: string;
  order_id?: string;
  service_id?: string;
  quantity?: number;
  unit_price?: number;
};

export type OrderStatusLog = {
  id: string;
  order_id: string;
  status: OrderStatus;
  updated_by: string;
  location_note: string;
  notes: string | null;
  changed_at: string;
};

export type OrderStatusLogInsert = {
  id?: string;
  order_id: string;
  status: OrderStatus;
  updated_by: string;
  location_note: string;
  notes?: string | null;
  changed_at?: string;
};

export type OrderStatusLogUpdate = {
  id?: string;
  order_id?: string;
  status?: OrderStatus;
  updated_by?: string;
  location_note?: string;
  notes?: string | null;
  changed_at?: string;
};

export type OrderReview = {
  id: string;
  order_id: string;
  customer_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
};

export type OrderReviewInsert = {
  id?: string;
  order_id: string;
  customer_id: string;
  rating: number;
  comment?: string | null;
  created_at?: string;
};

export type OrderReviewUpdate = {
  id?: string;
  order_id?: string;
  customer_id?: string;
  rating?: number;
  comment?: string | null;
  created_at?: string;
};

export type OrderPayment = {
  id: string;
  order_id: string;
  submitted_by: string;
  payment_method: LedgerPaymentMethod;
  payment_type: OrderPaymentType;
  amount: number;
  reference_number: string | null;
  receipt_url: string | null;
  status: OrderPaymentStatus;
  verified_by: string | null;
  verified_at: string | null;
  notes: string | null;
  created_at: string;
};

export type OrderPaymentInsert = {
  id?: string;
  order_id: string;
  submitted_by: string;
  payment_method: LedgerPaymentMethod;
  payment_type?: OrderPaymentType;
  amount: number;
  reference_number?: string | null;
  receipt_url?: string | null;
  status?: OrderPaymentStatus;
  verified_by?: string | null;
  verified_at?: string | null;
  notes?: string | null;
  created_at?: string;
};

export type OrderPaymentUpdate = {
  id?: string;
  order_id?: string;
  submitted_by?: string;
  payment_method?: LedgerPaymentMethod;
  payment_type?: OrderPaymentType;
  amount?: number;
  reference_number?: string | null;
  receipt_url?: string | null;
  status?: OrderPaymentStatus;
  verified_by?: string | null;
  verified_at?: string | null;
  notes?: string | null;
  created_at?: string;
};

// ----------------------------------------------------------------------------
// SQL View Type: public.laundry_dashboard_summary
// ----------------------------------------------------------------------------

export type LaundryDashboardSummary = {
  pending_pickups: number;
  active_loads: number;
  out_for_delivery: number;
  completed_orders: number;
  unpaid_orders: number;
  total_orders: number;
  total_completed_revenue: number;
  average_rating: number;
};

// ----------------------------------------------------------------------------
// Supabase Client Database Schema Definition
// ----------------------------------------------------------------------------

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '12';
  };
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      service_categories: {
        Row: ServiceCategory;
        Insert: ServiceCategoryInsert;
        Update: ServiceCategoryUpdate;
        Relationships: [];
      };
      services: {
        Row: Service;
        Insert: ServiceInsert;
        Update: ServiceUpdate;
        Relationships: [
          {
            foreignKeyName: 'services_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'service_categories';
            referencedColumns: ['id'];
          },
        ];
      };
      orders: {
        Row: Order;
        Insert: OrderInsert;
        Update: OrderUpdate;
        Relationships: [
          {
            foreignKeyName: 'orders_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      order_items: {
        Row: OrderItem;
        Insert: OrderItemInsert;
        Update: OrderItemUpdate;
        Relationships: [
          {
            foreignKeyName: 'order_items_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_items_service_id_fkey';
            columns: ['service_id'];
            isOneToOne: false;
            referencedRelation: 'services';
            referencedColumns: ['id'];
          },
        ];
      };
      order_status_logs: {
        Row: OrderStatusLog;
        Insert: OrderStatusLogInsert;
        Update: OrderStatusLogUpdate;
        Relationships: [
          {
            foreignKeyName: 'order_status_logs_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_status_logs_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      order_reviews: {
        Row: OrderReview;
        Insert: OrderReviewInsert;
        Update: OrderReviewUpdate;
        Relationships: [
          {
            foreignKeyName: 'order_reviews_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: true;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_reviews_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      order_payments: {
        Row: OrderPayment;
        Insert: OrderPaymentInsert;
        Update: OrderPaymentUpdate;
        Relationships: [
          {
            foreignKeyName: 'order_payments_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_payments_submitted_by_fkey';
            columns: ['submitted_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'order_payments_verified_by_fkey';
            columns: ['verified_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      laundry_dashboard_summary: {
        Row: LaundryDashboardSummary;
        Relationships: [];
      };
    };
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_blocked_user: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      admin_set_user_blocked: {
        Args: {
          p_target_user_id: string;
          p_blocked: boolean;
          p_reason?: string | null;
        };
        Returns: Record<string, unknown>;
      };
      admin_delete_user: {
        Args: {
          p_target_user_id: string;
        };
        Returns: Record<string, unknown>;
      };
      customer_confirm_or_dispute_delivery: {
        Args: {
          p_order_id: string;
          p_received: boolean;
          p_note?: string | null;
        };
        Returns: Record<string, unknown>;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
