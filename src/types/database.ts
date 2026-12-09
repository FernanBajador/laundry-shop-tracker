// ============================================================================
// Database Types — 100% synced with supabase/schema.sql
// ============================================================================

export type UserRole = 'admin' | 'customer';

export type UnitType = 'kg' | 'piece' | 'load';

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

export type PaymentStatus = 'unpaid' | 'paid';

// ----------------------------------------------------------------------------
// 7 Normalized 3NF Table Interfaces
// ----------------------------------------------------------------------------

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  default_address: string | null;
  role: UserRole;
  created_at: string;
}

export interface ProfileInsert {
  id: string;
  full_name: string;
  phone?: string | null;
  default_address?: string | null;
  role?: UserRole;
  created_at?: string;
}

export interface ProfileUpdate {
  id?: string;
  full_name?: string;
  phone?: string | null;
  default_address?: string | null;
  role?: UserRole;
  created_at?: string;
}

export interface ServiceCategory {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
}

export interface ServiceCategoryInsert {
  id?: string;
  name: string;
  description?: string | null;
  created_at?: string;
}

export interface ServiceCategoryUpdate {
  id?: string;
  name?: string;
  description?: string | null;
  created_at?: string;
}

export interface Service {
  id: string;
  category_id: string;
  name: string;
  unit_type: UnitType;
  price_per_unit: number;
  is_active: boolean;
  created_at: string;
}

export interface ServiceInsert {
  id?: string;
  category_id: string;
  name: string;
  unit_type: UnitType;
  price_per_unit: number;
  is_active?: boolean;
  created_at?: string;
}

export interface ServiceUpdate {
  id?: string;
  category_id?: string;
  name?: string;
  unit_type?: UnitType;
  price_per_unit?: number;
  is_active?: boolean;
  created_at?: string;
}

export interface Order {
  id: string;
  tracking_code: string;
  customer_id: string;
  service_mode: ServiceMode;
  pickup_address: string | null;
  pickup_date: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  total_amount: number;
  estimated_delivery_at: string | null;
  assigned_rider: string | null;
  special_instructions: string | null;
  created_at: string;
}

export interface OrderInsert {
  id?: string;
  tracking_code?: string;
  customer_id: string;
  service_mode?: ServiceMode;
  pickup_address?: string | null;
  pickup_date?: string;
  status?: OrderStatus;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  total_amount?: number;
  estimated_delivery_at?: string | null;
  assigned_rider?: string | null;
  special_instructions?: string | null;
  created_at?: string;
}

export interface OrderUpdate {
  id?: string;
  tracking_code?: string;
  customer_id?: string;
  service_mode?: ServiceMode;
  pickup_address?: string | null;
  pickup_date?: string;
  status?: OrderStatus;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  total_amount?: number;
  estimated_delivery_at?: string | null;
  assigned_rider?: string | null;
  special_instructions?: string | null;
  created_at?: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  service_id: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface OrderItemInsert {
  id?: string;
  order_id: string;
  service_id: string;
  quantity: number;
  unit_price: number;
}

export interface OrderItemUpdate {
  id?: string;
  order_id?: string;
  service_id?: string;
  quantity?: number;
  unit_price?: number;
}

export interface OrderStatusLog {
  id: string;
  order_id: string;
  status: OrderStatus;
  updated_by: string;
  location_note: string;
  notes: string | null;
  changed_at: string;
}

export interface OrderStatusLogInsert {
  id?: string;
  order_id: string;
  status: OrderStatus;
  updated_by: string;
  location_note: string;
  notes?: string | null;
  changed_at?: string;
}

export interface OrderStatusLogUpdate {
  id?: string;
  order_id?: string;
  status?: OrderStatus;
  updated_by?: string;
  location_note?: string;
  notes?: string | null;
  changed_at?: string;
}

export interface OrderReview {
  id: string;
  order_id: string;
  customer_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
}

export interface OrderReviewInsert {
  id?: string;
  order_id: string;
  customer_id: string;
  rating: number;
  comment?: string | null;
  created_at?: string;
}

export interface OrderReviewUpdate {
  id?: string;
  order_id?: string;
  customer_id?: string;
  rating?: number;
  comment?: string | null;
  created_at?: string;
}

// ----------------------------------------------------------------------------
// SQL View Interface: public.laundry_dashboard_summary
// ----------------------------------------------------------------------------

export interface LaundryDashboardSummary {
  pending_pickups: number;
  active_loads: number;
  out_for_delivery: number;
  completed_orders: number;
  unpaid_orders: number;
  total_orders: number;
  total_completed_revenue: number;
  average_rating: number;
}

// ----------------------------------------------------------------------------
// Supabase Client Database Schema Definition
// ----------------------------------------------------------------------------

export interface Database {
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
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
