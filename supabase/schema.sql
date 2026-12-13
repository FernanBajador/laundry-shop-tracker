-- ============================================================================
-- Laundry Shop Pick-Up & Order Tracker — Supabase (PostgreSQL) Backend Schema
-- Normalized 3NF Schema, Indexes, Functions, Triggers, Dashboard View,
-- Granular Row Level Security (RLS) Policies, and Starter Seed Data
-- ============================================================================

-- Ensure pgcrypto is available for gen_random_uuid() on older setups
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABLES (8 Normalized 3NF Tables)
-- ============================================================================

-- 1) User Profiles (1:1 extension of auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name       TEXT NOT NULL CHECK (char_length(trim(full_name)) > 0),
    phone           TEXT,
    default_address TEXT,
    role            TEXT NOT NULL DEFAULT 'customer'
                    CHECK (role IN ('admin', 'customer')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2) Service Categories
CREATE TABLE IF NOT EXISTS public.service_categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT NOT NULL UNIQUE CHECK (char_length(trim(name)) > 0),
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3) Laundry Services (Standardized strictly per kilogram)
CREATE TABLE IF NOT EXISTS public.services (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id    UUID NOT NULL REFERENCES public.service_categories(id) ON DELETE RESTRICT,
    name           TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    unit_type      TEXT NOT NULL DEFAULT 'kg' CHECK (unit_type = 'kg'),
    price_per_unit NUMERIC(10, 2) NOT NULL CHECK (price_per_unit > 0),
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (category_id, name)
);

-- 4) Laundry Orders
CREATE TABLE IF NOT EXISTS public.orders (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tracking_code         TEXT NOT NULL UNIQUE DEFAULT (
                              'LND-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 8))
                          ),
    customer_id           UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    service_mode          TEXT NOT NULL DEFAULT 'pickup_delivery'
                          CHECK (service_mode IN ('pickup_delivery', 'walk_in')),
    pickup_address        TEXT,
    pickup_lat            DOUBLE PRECISION
                          CHECK (pickup_lat >= -90 AND pickup_lat <= 90),
    pickup_lng            DOUBLE PRECISION
                          CHECK (pickup_lng >= -180 AND pickup_lng <= 180),
    pickup_date           DATE NOT NULL DEFAULT CURRENT_DATE,
    status                TEXT NOT NULL DEFAULT 'pending'
                          CHECK (status IN (
                              'pending',
                              'picked_up',
                              'washing',
                              'drying',
                              'folding',
                              'out_for_delivery',
                              'completed',
                              'cancelled'
                          )),
    payment_method         TEXT NOT NULL DEFAULT 'cod'
                           CHECK (payment_method IN ('cod', 'gcash', 'cash_walkin')),
    payment_status         TEXT NOT NULL DEFAULT 'Unpaid'
                           CHECK (payment_status IN ('Unpaid', 'Partial', 'Paid', 'Refund Due')),
    payment_receipt_url    TEXT,
    payment_reference      TEXT,
    weight_verified        BOOLEAN NOT NULL DEFAULT false,
    weight_verified_at     TIMESTAMPTZ,
    weight_adjustment_note TEXT,
    amount_paid            NUMERIC(10, 2) NOT NULL DEFAULT 0.00
                           CHECK (amount_paid >= 0),
    total_amount           NUMERIC(10, 2) NOT NULL DEFAULT 0.00
                           CHECK (total_amount >= 0),
    estimated_delivery_at TIMESTAMPTZ,
    assigned_rider                 TEXT,
    special_instructions           TEXT,
    delivery_confirmed_by_customer BOOLEAN NOT NULL DEFAULT false,
    delivery_confirmed_at          TIMESTAMPTZ,
    delivery_disputed              BOOLEAN NOT NULL DEFAULT false,
    delivery_dispute_note          TEXT,
    delivery_disputed_at           TIMESTAMPTZ,
    created_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure pick-up coordinates, GCash receipt, weigh-in verification, amount_paid & delivery confirmation columns exist on pre-existing databases
ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS pickup_lat                     DOUBLE PRECISION
                                                            CHECK (pickup_lat >= -90 AND pickup_lat <= 90),
    ADD COLUMN IF NOT EXISTS pickup_lng                     DOUBLE PRECISION
                                                            CHECK (pickup_lng >= -180 AND pickup_lng <= 180),
    ADD COLUMN IF NOT EXISTS payment_receipt_url            TEXT,
    ADD COLUMN IF NOT EXISTS payment_reference              TEXT,
    ADD COLUMN IF NOT EXISTS weight_verified                BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS weight_verified_at             TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS weight_adjustment_note         TEXT,
    ADD COLUMN IF NOT EXISTS amount_paid                    NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS delivery_confirmed_by_customer BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS delivery_confirmed_at          TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS delivery_disputed              BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS delivery_dispute_note          TEXT,
    ADD COLUMN IF NOT EXISTS delivery_disputed_at           TIMESTAMPTZ;

-- 5) Order Items (M:N Junction between Orders and Services)
CREATE TABLE IF NOT EXISTS public.order_items (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id   UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
    quantity   NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price > 0),
    subtotal   NUMERIC(12, 2) GENERATED ALWAYS AS (ROUND(quantity * unit_price, 2)) STORED,
    UNIQUE (order_id, service_id)
);

-- 6) Order Status Logs (Shopee-style Tracking Timeline)
CREATE TABLE IF NOT EXISTS public.order_status_logs (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id      UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    status        TEXT NOT NULL
                  CHECK (status IN (
                      'pending',
                      'picked_up',
                      'washing',
                      'drying',
                      'folding',
                      'out_for_delivery',
                      'completed',
                      'cancelled'
                  )),
    updated_by    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    location_note TEXT NOT NULL,
    notes         TEXT,
    changed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7) Order Reviews (1:1 per completed order)
CREATE TABLE IF NOT EXISTS public.order_reviews (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id    UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    rating      INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8) Order Payments Ledger (3NF multi-payment & balance settlement ledger)
CREATE TABLE IF NOT EXISTS public.order_payments (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id         UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    submitted_by     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    payment_method   TEXT NOT NULL CHECK (payment_method IN ('GCash', 'COD', 'Cash')),
    payment_type     TEXT NOT NULL DEFAULT 'Initial'
                     CHECK (payment_type IN ('Initial', 'Balance Adjustment', 'Refund')),
    amount           NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    reference_number TEXT,
    receipt_url      TEXT,
    status           TEXT NOT NULL DEFAULT 'Pending'
                     CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    verified_by      UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    verified_at      TIMESTAMPTZ,
    notes            TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. INDEXES (Foreign Keys & Search / Filter Columns)
-- ============================================================================

-- services
CREATE INDEX IF NOT EXISTS idx_services_category_id
    ON public.services (category_id);

CREATE INDEX IF NOT EXISTS idx_services_is_active
    ON public.services (is_active);

-- orders
CREATE INDEX IF NOT EXISTS idx_orders_customer_id
    ON public.orders (customer_id);

CREATE INDEX IF NOT EXISTS idx_orders_status
    ON public.orders (status);

CREATE INDEX IF NOT EXISTS idx_orders_pickup_date
    ON public.orders (pickup_date);

CREATE INDEX IF NOT EXISTS idx_orders_payment_status
    ON public.orders (payment_status);

CREATE INDEX IF NOT EXISTS idx_orders_created_at
    ON public.orders (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_delivery_disputed
    ON public.orders (delivery_disputed)
    WHERE delivery_disputed = true;

-- order_items
CREATE INDEX IF NOT EXISTS idx_order_items_order_id
    ON public.order_items (order_id);

CREATE INDEX IF NOT EXISTS idx_order_items_service_id
    ON public.order_items (service_id);

-- order_status_logs
CREATE INDEX IF NOT EXISTS idx_order_status_logs_order_id
    ON public.order_status_logs (order_id);

CREATE INDEX IF NOT EXISTS idx_order_status_logs_updated_by
    ON public.order_status_logs (updated_by);

CREATE INDEX IF NOT EXISTS idx_order_status_logs_order_changed
    ON public.order_status_logs (order_id, changed_at DESC);

-- order_reviews
CREATE INDEX IF NOT EXISTS idx_order_reviews_customer_id
    ON public.order_reviews (customer_id);

-- order_payments
CREATE INDEX IF NOT EXISTS idx_order_payments_order_id
    ON public.order_payments (order_id);

CREATE INDEX IF NOT EXISTS idx_order_payments_order_created
    ON public.order_payments (order_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_order_payments_status
    ON public.order_payments (status);

CREATE INDEX IF NOT EXISTS idx_order_payments_submitted_by
    ON public.order_payments (submitted_by);

-- ============================================================================
-- 3. HELPER FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
    );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- Customer Delivery Confirmation & Non-Receipt Dispute RPC
CREATE OR REPLACE FUNCTION public.customer_confirm_or_dispute_delivery(
    p_order_id UUID,
    p_received BOOLEAN,
    p_note     TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid         UUID := auth.uid();
    v_order       public.orders%ROWTYPE;
    v_next_status TEXT;
    v_clean_note  TEXT;
    v_now         TIMESTAMPTZ := NOW();
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    SELECT *
    INTO v_order
    FROM public.orders
    WHERE id = p_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found';
    END IF;

    IF v_order.customer_id IS DISTINCT FROM v_uid THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    IF v_order.status NOT IN ('out_for_delivery', 'completed') THEN
        RAISE EXCEPTION 'Delivery confirmation is only available once the order is Out for Delivery or Completed.';
    END IF;

    IF p_received THEN
        v_next_status := CASE
            WHEN v_order.status = 'out_for_delivery' THEN 'completed'
            ELSE v_order.status
        END;

        UPDATE public.orders
        SET delivery_confirmed_by_customer = true,
            delivery_confirmed_at          = v_now,
            delivery_disputed              = false,
            delivery_dispute_note          = NULL,
            status                         = v_next_status
        WHERE id = p_order_id;

        INSERT INTO public.order_status_logs (
            order_id,
            status,
            updated_by,
            location_note,
            notes
        )
        VALUES (
            p_order_id,
            'completed',
            v_uid,
            'Customer Delivery Confirmation',
            'Customer confirmed laundry delivery received.'
        );

        RETURN jsonb_build_object(
            'order_id', p_order_id,
            'status', v_next_status,
            'delivery_confirmed_by_customer', true,
            'delivery_confirmed_at', v_now,
            'delivery_disputed', false,
            'delivery_dispute_note', NULL
        );
    ELSE
        v_clean_note := COALESCE(
            NULLIF(TRIM(COALESCE(p_note, '')), ''),
            'Customer reported order not received'
        );

        UPDATE public.orders
        SET delivery_disputed              = true,
            delivery_disputed_at           = v_now,
            delivery_dispute_note          = v_clean_note,
            delivery_confirmed_by_customer = false
        WHERE id = p_order_id;

        INSERT INTO public.order_status_logs (
            order_id,
            status,
            updated_by,
            location_note,
            notes
        )
        VALUES (
            p_order_id,
            v_order.status,
            v_uid,
            'Customer Delivery Dispute',
            'DISPUTE: Customer reported laundry not received - ' || COALESCE(
                NULLIF(TRIM(COALESCE(p_note, '')), ''),
                'No details provided'
            )
        );

        RETURN jsonb_build_object(
            'order_id', p_order_id,
            'status', v_order.status,
            'delivery_confirmed_by_customer', false,
            'delivery_disputed', true,
            'delivery_disputed_at', v_now,
            'delivery_dispute_note', v_clean_note
        );
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.customer_confirm_or_dispute_delivery(UUID, BOOLEAN, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.customer_confirm_or_dispute_delivery(UUID, BOOLEAN, TEXT) TO authenticated;

-- ============================================================================
-- 4. TRIGGERS
-- ============================================================================

-- Trigger 1: Auto-create public.profiles row on auth.users signup (role = 'customer')
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, phone, default_address, role)
    VALUES (
        NEW.id,
        COALESCE(
            NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
            NULLIF(SPLIT_PART(COALESCE(NEW.email, ''), '@', 1), ''),
            'Customer'
        ),
        NULLIF(TRIM(NEW.raw_user_meta_data ->> 'phone'), ''),
        NULLIF(TRIM(NEW.raw_user_meta_data ->> 'default_address'), ''),
        'customer'
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- Trigger 2: Auto-insert Shopee-style tracking updates into order_status_logs
CREATE OR REPLACE FUNCTION public.log_order_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_location_note TEXT;
    v_notes         TEXT;
    v_actor_id      UUID;
    v_rider         TEXT;
BEGIN
    -- Skip duplicate log if status did not change on UPDATE
    IF TG_OP = 'UPDATE' AND OLD.status IS NOT DISTINCT FROM NEW.status THEN
        RETURN NEW;
    END IF;

    v_actor_id := COALESCE(auth.uid(), NEW.customer_id);
    v_rider    := NULLIF(TRIM(COALESCE(NEW.assigned_rider, '')), '');

    CASE NEW.status
        WHEN 'pending' THEN
            IF NEW.service_mode = 'walk_in' THEN
                v_location_note := 'Laundry Shop Front Desk';
                v_notes         := 'Walk-in order received and queued for garment inspection and weighing.';
            ELSE
                v_location_note := COALESCE(NULLIF(TRIM(NEW.pickup_address), ''), 'Dispatch Hub');
                v_notes         := 'Order placed! Waiting for our rider to pick up your laundry at your scheduled pickup address.';
            END IF;

        WHEN 'picked_up' THEN
            IF NEW.service_mode = 'walk_in' THEN
                v_location_note := 'Laundry Shop Sorting Counter';
                v_notes         := 'Garments have been checked in, tagged, and logged for processing.';
            ELSE
                v_location_note := 'In Transit to Laundry Hub';
                v_notes         := CASE
                    WHEN v_rider IS NOT NULL THEN
                        'Rider ' || v_rider || ' has picked up your laundry and is on the way to the shop.'
                    ELSE
                        'Your laundry has been picked up and is on its way to the shop.'
                END;
            END IF;

        WHEN 'washing' THEN
            v_location_note := 'Wash Bay — Main Laundry Facility';
            v_notes         := 'Garments have been sorted by fabric and color and are currently in the wash cycle.';

        WHEN 'drying' THEN
            v_location_note := 'Drying Station — Main Laundry Facility';
            v_notes         := 'Wash cycle complete! Your garments are now gently tumbling in the dryer.';

        WHEN 'folding' THEN
            v_location_note := 'Folding & Quality Check Area';
            v_notes         := 'Your laundry is freshly dried and is now being neatly folded, inspected, and packed.';

        WHEN 'out_for_delivery' THEN
            IF NEW.service_mode = 'walk_in' THEN
                v_location_note := 'Laundry Shop Pickup Counter';
                v_notes         := 'Your fresh, neatly packed laundry is ready for pickup at the shop counter.';
            ELSE
                v_location_note := 'Out for Delivery — Local Hub';
                v_notes         := CASE
                    WHEN v_rider IS NOT NULL THEN
                        'Rider ' || v_rider || ' is out for delivery with your fresh laundry!'
                    ELSE
                        'Your fresh laundry is out for delivery to your address.'
                END;
            END IF;

        WHEN 'completed' THEN
            IF NEW.service_mode = 'walk_in' THEN
                v_location_note := 'Laundry Shop Pickup Counter';
                v_notes         := 'Order claimed at the shop. Thank you for trusting us with your laundry!';
            ELSE
                v_location_note := COALESCE(NULLIF(TRIM(NEW.pickup_address), ''), 'Customer Delivery Address');
                v_notes         := 'Order delivered and completed. Thank you for trusting us with your laundry!';
            END IF;

        WHEN 'cancelled' THEN
            v_location_note := 'Order Management System';
            v_notes         := 'This laundry order has been cancelled. Please contact the shop if you need assistance.';
    END CASE;

    INSERT INTO public.order_status_logs (
        order_id,
        status,
        updated_by,
        location_note,
        notes
    )
    VALUES (
        NEW.id,
        NEW.status,
        v_actor_id,
        v_location_note,
        v_notes
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_order_status_change ON public.orders;
CREATE TRIGGER trg_log_order_status_change
    AFTER INSERT OR UPDATE OF status ON public.orders
    FOR EACH ROW
    EXECUTE FUNCTION public.log_order_status_change();

-- Trigger 3: Reconcile orders.amount_paid & orders.payment_status on ledger/weigh-in changes
CREATE OR REPLACE FUNCTION public.reconcile_order_payment_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_target_order_id UUID;
    v_total_amount    NUMERIC(10, 2);
    v_net_paid        NUMERIC(10, 2);
    v_next_status     TEXT;
BEGIN
    IF TG_TABLE_NAME = 'orders' THEN
        IF OLD.total_amount IS NOT DISTINCT FROM NEW.total_amount THEN
            RETURN NEW;
        END IF;

        SELECT COALESCE(
            SUM(
                CASE
                    WHEN op.payment_type = 'Refund' THEN -op.amount
                    ELSE op.amount
                END
            ),
            0.00
        )
        INTO v_net_paid
        FROM public.order_payments op
        WHERE op.order_id = NEW.id
          AND op.status = 'Approved';

        v_net_paid := GREATEST(ROUND(v_net_paid, 2), 0.00);
        v_total_amount := GREATEST(ROUND(COALESCE(NEW.total_amount, 0.00), 2), 0.00);

        IF v_net_paid <= 0 THEN
            v_next_status := 'Unpaid';
        ELSIF v_net_paid < v_total_amount THEN
            v_next_status := 'Partial';
        ELSIF v_net_paid > v_total_amount THEN
            v_next_status := 'Refund Due';
        ELSE
            v_next_status := 'Paid';
        END IF;

        NEW.amount_paid := v_net_paid;
        NEW.payment_status := v_next_status;
        RETURN NEW;
    END IF;

    v_target_order_id := COALESCE(NEW.order_id, OLD.order_id);

    SELECT o.total_amount
    INTO v_total_amount
    FROM public.orders o
    WHERE o.id = v_target_order_id;

    IF FOUND THEN
        SELECT COALESCE(
            SUM(
                CASE
                    WHEN op.payment_type = 'Refund' THEN -op.amount
                    ELSE op.amount
                END
            ),
            0.00
        )
        INTO v_net_paid
        FROM public.order_payments op
        WHERE op.order_id = v_target_order_id
          AND op.status = 'Approved';

        v_net_paid := GREATEST(ROUND(v_net_paid, 2), 0.00);
        v_total_amount := GREATEST(ROUND(COALESCE(v_total_amount, 0.00), 2), 0.00);

        IF v_net_paid <= 0 THEN
            v_next_status := 'Unpaid';
        ELSIF v_net_paid < v_total_amount THEN
            v_next_status := 'Partial';
        ELSIF v_net_paid > v_total_amount THEN
            v_next_status := 'Refund Due';
        ELSE
            v_next_status := 'Paid';
        END IF;

        UPDATE public.orders
        SET amount_paid    = v_net_paid,
            payment_status = v_next_status
        WHERE id = v_target_order_id
          AND (
              amount_paid IS DISTINCT FROM v_net_paid
              OR payment_status IS DISTINCT FROM v_next_status
          );
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_reconcile_order_payments ON public.order_payments;
CREATE TRIGGER trg_reconcile_order_payments
    AFTER INSERT OR UPDATE OR DELETE ON public.order_payments
    FOR EACH ROW
    EXECUTE FUNCTION public.reconcile_order_payment_status();

DROP TRIGGER IF EXISTS trg_reconcile_order_total_change ON public.orders;
CREATE TRIGGER trg_reconcile_order_total_change
    BEFORE UPDATE OF total_amount ON public.orders
    FOR EACH ROW
    EXECUTE FUNCTION public.reconcile_order_payment_status();

-- ============================================================================
-- 5. SQL VIEW: Dashboard Summary
-- ============================================================================

CREATE OR REPLACE VIEW public.laundry_dashboard_summary
WITH (security_invoker = true)
AS
SELECT
    COUNT(*) FILTER (WHERE o.status = 'pending')::BIGINT
        AS pending_pickups,
    COUNT(*) FILTER (WHERE o.status IN ('picked_up', 'washing', 'drying', 'folding'))::BIGINT
        AS active_loads,
    COUNT(*) FILTER (WHERE o.status = 'out_for_delivery')::BIGINT
        AS out_for_delivery,
    COUNT(*) FILTER (WHERE o.status = 'completed')::BIGINT
        AS completed_orders,
    COUNT(*) FILTER (WHERE o.payment_status IN ('Unpaid', 'Partial') AND o.status <> 'cancelled')::BIGINT
        AS unpaid_orders,
    COUNT(*)::BIGINT
        AS total_orders,
    COALESCE(SUM(o.total_amount) FILTER (WHERE o.status = 'completed'), 0.00)::NUMERIC(12, 2)
        AS total_completed_revenue,
    COALESCE(
        ROUND((SELECT AVG(r.rating)::NUMERIC FROM public.order_reviews r), 2),
        0.00
    )::NUMERIC(3, 2)
        AS average_rating
FROM public.orders o;

GRANT SELECT ON public.laundry_dashboard_summary TO authenticated;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) — ENABLED ON ALL 8 TABLES
-- ============================================================================

ALTER TABLE public.profiles           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_logs  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_reviews      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_payments     ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 6.1 profiles Policies
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_insert_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_insert_own_or_admin"
    ON public.profiles
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (auth.uid() = id AND role = 'customer')
    );

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = id OR public.is_admin())
    WITH CHECK (
        public.is_admin()
        OR (auth.uid() = id AND role = 'customer')
    );

DROP POLICY IF EXISTS "profiles_delete_admin_only" ON public.profiles;
CREATE POLICY "profiles_delete_admin_only"
    ON public.profiles
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6.2 service_categories Policies
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "service_categories_select_public" ON public.service_categories;
CREATE POLICY "service_categories_select_public"
    ON public.service_categories
    FOR SELECT
    TO anon, authenticated
    USING (TRUE);

DROP POLICY IF EXISTS "service_categories_insert_admin_only" ON public.service_categories;
CREATE POLICY "service_categories_insert_admin_only"
    ON public.service_categories
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "service_categories_update_admin_only" ON public.service_categories;
CREATE POLICY "service_categories_update_admin_only"
    ON public.service_categories
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "service_categories_delete_admin_only" ON public.service_categories;
CREATE POLICY "service_categories_delete_admin_only"
    ON public.service_categories
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6.3 services Policies
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "services_select_active_anon" ON public.services;
CREATE POLICY "services_select_active_anon"
    ON public.services
    FOR SELECT
    TO anon
    USING (is_active = TRUE);

DROP POLICY IF EXISTS "services_select_active_or_admin" ON public.services;
CREATE POLICY "services_select_active_or_admin"
    ON public.services
    FOR SELECT
    TO authenticated
    USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS "services_insert_admin_only" ON public.services;
CREATE POLICY "services_insert_admin_only"
    ON public.services
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "services_update_admin_only" ON public.services;
CREATE POLICY "services_update_admin_only"
    ON public.services
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "services_delete_admin_only" ON public.services;
CREATE POLICY "services_delete_admin_only"
    ON public.services
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6.4 orders Policies
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "orders_select_own_or_admin" ON public.orders;
CREATE POLICY "orders_select_own_or_admin"
    ON public.orders
    FOR SELECT
    TO authenticated
    USING (auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "orders_insert_own_or_admin" ON public.orders;
CREATE POLICY "orders_insert_own_or_admin"
    ON public.orders
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            auth.uid() = customer_id
            AND status = 'pending'
            AND payment_status = 'Unpaid'
            AND amount_paid = 0
        )
    );

DROP POLICY IF EXISTS "orders_update_own_pending_or_admin" ON public.orders;
CREATE POLICY "orders_update_own_pending_or_admin"
    ON public.orders
    FOR UPDATE
    TO authenticated
    USING (
        public.is_admin()
        OR (auth.uid() = customer_id AND status = 'pending')
    )
    WITH CHECK (
        public.is_admin()
        OR (
            auth.uid() = customer_id
            AND status IN ('pending', 'cancelled')
            AND payment_status = 'Unpaid'
        )
    );

DROP POLICY IF EXISTS "orders_delete_own_pending_or_admin" ON public.orders;
CREATE POLICY "orders_delete_own_pending_or_admin"
    ON public.orders
    FOR DELETE
    TO authenticated
    USING (
        public.is_admin()
        OR (auth.uid() = customer_id AND status = 'pending')
    );

-- ----------------------------------------------------------------------------
-- 6.5 order_items Policies
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "order_items_select_own_or_admin" ON public.order_items;
CREATE POLICY "order_items_select_own_or_admin"
    ON public.order_items
    FOR SELECT
    TO authenticated
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.orders o
            WHERE o.id = order_items.order_id
              AND o.customer_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "order_items_insert_own_pending_or_admin" ON public.order_items;
CREATE POLICY "order_items_insert_own_pending_or_admin"
    ON public.order_items
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.orders o
            WHERE o.id = order_items.order_id
              AND o.customer_id = auth.uid()
              AND o.status = 'pending'
        )
    );

DROP POLICY IF EXISTS "order_items_update_own_pending_or_admin" ON public.order_items;
CREATE POLICY "order_items_update_own_pending_or_admin"
    ON public.order_items
    FOR UPDATE
    TO authenticated
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.orders o
            WHERE o.id = order_items.order_id
              AND o.customer_id = auth.uid()
              AND o.status = 'pending'
        )
    )
    WITH CHECK (
        public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.orders o
            WHERE o.id = order_items.order_id
              AND o.customer_id = auth.uid()
              AND o.status = 'pending'
        )
    );

DROP POLICY IF EXISTS "order_items_delete_own_pending_or_admin" ON public.order_items;
CREATE POLICY "order_items_delete_own_pending_or_admin"
    ON public.order_items
    FOR DELETE
    TO authenticated
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.orders o
            WHERE o.id = order_items.order_id
              AND o.customer_id = auth.uid()
              AND o.status = 'pending'
        )
    );

-- ----------------------------------------------------------------------------
-- 6.6 order_status_logs Policies
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "order_status_logs_select_own_or_admin" ON public.order_status_logs;
CREATE POLICY "order_status_logs_select_own_or_admin"
    ON public.order_status_logs
    FOR SELECT
    TO authenticated
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.orders o
            WHERE o.id = order_status_logs.order_id
              AND o.customer_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "order_status_logs_insert_admin_only" ON public.order_status_logs;
CREATE POLICY "order_status_logs_insert_admin_only"
    ON public.order_status_logs
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "order_status_logs_update_admin_only" ON public.order_status_logs;
CREATE POLICY "order_status_logs_update_admin_only"
    ON public.order_status_logs
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "order_status_logs_delete_admin_only" ON public.order_status_logs;
CREATE POLICY "order_status_logs_delete_admin_only"
    ON public.order_status_logs
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6.  order_reviews Policies
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "order_reviews_select_own_or_admin" ON public.order_reviews;
CREATE POLICY "order_reviews_select_own_or_admin"
    ON public.order_reviews
    FOR SELECT
    TO authenticated
    USING (auth.uid() = customer_id OR public.is_admin());

DROP POLICY IF EXISTS "order_reviews_insert_own_completed_or_admin" ON public.order_reviews;
CREATE POLICY "order_reviews_insert_own_completed_or_admin"
    ON public.order_reviews
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            auth.uid() = customer_id
            AND EXISTS (
                SELECT 1
                FROM public.orders o
                WHERE o.id = order_reviews.order_id
                  AND o.customer_id = auth.uid()
                  AND o.status = 'completed'
            )
        )
    );

DROP POLICY IF EXISTS "order_reviews_update_own_completed_or_admin" ON public.order_reviews;
CREATE POLICY "order_reviews_update_own_completed_or_admin"
    ON public.order_reviews
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = customer_id OR public.is_admin())
    WITH CHECK (
        public.is_admin()
        OR (
            auth.uid() = customer_id
            AND EXISTS (
                SELECT 1
                FROM public.orders o
                WHERE o.id = order_reviews.order_id
                  AND o.customer_id = auth.uid()
                  AND o.status = 'completed'
            )
        )
    );

DROP POLICY IF EXISTS "order_reviews_delete_own_or_admin" ON public.order_reviews;
CREATE POLICY "order_reviews_delete_own_or_admin"
    ON public.order_reviews
    FOR DELETE
    TO authenticated
    USING (auth.uid() = customer_id OR public.is_admin());

-- ----------------------------------------------------------------------------
-- 6.8 order_payments Policies
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "order_payments_select_own_or_admin" ON public.order_payments;
CREATE POLICY "order_payments_select_own_or_admin"
    ON public.order_payments
    FOR SELECT
    TO authenticated
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.orders o
            WHERE o.id = order_payments.order_id
              AND o.customer_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS "order_payments_insert_own_pending_or_admin" ON public.order_payments;
CREATE POLICY "order_payments_insert_own_pending_or_admin"
    ON public.order_payments
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            submitted_by = auth.uid()
            AND status = 'Pending'
            AND payment_type IN ('Initial', 'Balance Adjustment')
            AND EXISTS (
                SELECT 1
                FROM public.orders o
                WHERE o.id = order_payments.order_id
                  AND o.customer_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "order_payments_update_admin_only" ON public.order_payments;
CREATE POLICY "order_payments_update_admin_only"
    ON public.order_payments
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "order_payments_delete_admin_only" ON public.order_payments;
CREATE POLICY "order_payments_delete_admin_only"
    ON public.order_payments
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ============================================================================
-- 7. ANONYMIZED STARTER SEED DATA
--    4 Service Categories & 7 Services (Idempotent)
-- ============================================================================

INSERT INTO public.service_categories (name, description)
VALUES
    ('Regular Laundry', 'Everyday wash, dry, fold, and pressing services for daily garments.'),
    ('Dry Cleaning',    'Gentle solvent-based cleaning for delicate, structured, and formal wear.'),
    ('Bulky Items',     'Heavy-duty wash and sanitize cycles for comforters, blankets, and linens.'),
    ('Express Service', 'Priority same-day turnaround for urgent laundry loads.')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.services (category_id, name, unit_type, price_per_unit, is_active)
VALUES
    (
        (SELECT id FROM public.service_categories WHERE name = 'Regular Laundry'),
        'Wash, Dry & Fold',
        'kg',
        45.00,
        TRUE
    ),
    (
        (SELECT id FROM public.service_categories WHERE name = 'Regular Laundry'),
        'Wash, Dry & Press',
        'kg',
        75.00,
        TRUE
    ),
    (
        (SELECT id FROM public.service_categories WHERE name = 'Dry Cleaning'),
        'Suit / Blazer Dry Clean',
        'kg',
        90.00,
        TRUE
    ),
    (
        (SELECT id FROM public.service_categories WHERE name = 'Dry Cleaning'),
        'Delicate Dress / Gown Clean',
        'kg',
        90.00,
        TRUE
    ),
    (
        (SELECT id FROM public.service_categories WHERE name = 'Bulky Items'),
        'Comforter / Duvet Wash',
        'kg',
        75.00,
        TRUE
    ),
    (
        (SELECT id FROM public.service_categories WHERE name = 'Bulky Items'),
        'Bedsheet & Blanket Bundle',
        'kg',
        65.00,
        TRUE
    ),
    (
        (SELECT id FROM public.service_categories WHERE name = 'Express Service'),
        'Same-Day Express Wash & Fold',
        'kg',
        85.00,
        TRUE
    )
ON CONFLICT (category_id, name) DO NOTHING;

-- ============================================================================
-- 8. EXPLICIT DATA API GRANTS FOR ANON & AUTHENTICATED ROLES
-- ============================================================================

-- Public Landing Page read access for active services & categories (anon)
GRANT USAGE ON SCHEMA public TO anon;
GRANT SELECT ON public.service_categories TO anon;
GRANT SELECT ON public.services TO anon;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.service_categories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.services TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_items TO authenticated;
GRANT SELECT, INSERT ON public.order_status_logs TO authenticated;
GRANT SELECT, INSERT ON public.order_reviews TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_payments TO authenticated;
GRANT SELECT ON public.laundry_dashboard_summary TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_confirm_or_dispute_delivery(UUID, BOOLEAN, TEXT) TO authenticated;


-- ============================================================================
-- 9. ADMIN USER MODERATION: BLOCK / UNBLOCK & SAFE PERMANENT DELETE
--    Synced with live Supabase migration (is_blocked, blocked_at, blocked_reason,
--    is_blocked_user(), updated RLS policies, admin_set_user_blocked,
--    and admin_delete_user)
-- ============================================================================

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS is_blocked     BOOLEAN     NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS blocked_at     TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS blocked_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_profiles_is_blocked
    ON public.profiles (is_blocked);

CREATE OR REPLACE FUNCTION public.is_blocked_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND is_blocked = TRUE
    );
$$;

-- Enforce blocked-user write lockout at the RLS layer
DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (public.is_admin() OR (auth.uid() = id AND is_blocked = FALSE))
    WITH CHECK (public.is_admin() OR (auth.uid() = id AND role = 'customer' AND is_blocked = FALSE));

DROP POLICY IF EXISTS "orders_insert_own_or_admin" ON public.orders;
CREATE POLICY "orders_insert_own_or_admin"
    ON public.orders
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            NOT public.is_blocked_user()
            AND auth.uid() = customer_id
            AND status = 'pending'
            AND payment_status = 'Unpaid'
            AND amount_paid = 0
        )
    );

DROP POLICY IF EXISTS "orders_update_own_pending_or_admin" ON public.orders;
CREATE POLICY "orders_update_own_pending_or_admin"
    ON public.orders
    FOR UPDATE
    TO authenticated
    USING (
        public.is_admin()
        OR (NOT public.is_blocked_user() AND auth.uid() = customer_id AND status = 'pending')
    )
    WITH CHECK (
        public.is_admin()
        OR (
            NOT public.is_blocked_user()
            AND auth.uid() = customer_id
            AND status IN ('pending', 'cancelled')
            AND payment_status = 'Unpaid'
        )
    );

DROP POLICY IF EXISTS "order_payments_insert_own_pending_or_admin" ON public.order_payments;
CREATE POLICY "order_payments_insert_own_pending_or_admin"
    ON public.order_payments
    FOR INSERT
    TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            NOT public.is_blocked_user()
            AND submitted_by = auth.uid()
            AND status = 'Pending'
            AND payment_type IN ('Initial', 'Balance Adjustment')
            AND EXISTS (
                SELECT 1
                FROM public.orders o
                WHERE o.id = order_payments.order_id
                  AND o.customer_id = auth.uid()
            )
        )
    );

-- Admin RPC: Block or unblock a user account (with self-lockout guard)
CREATE OR REPLACE FUNCTION public.admin_set_user_blocked(
    p_target_user_id UUID,
    p_blocked        BOOLEAN,
    p_reason         TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid    UUID := auth.uid();
    v_target public.profiles%ROWTYPE;
    v_reason TEXT;
    v_now    TIMESTAMPTZ := NOW();
BEGIN
    IF v_uid IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Admin privileges required.';
    END IF;

    IF p_target_user_id = v_uid THEN
        RAISE EXCEPTION 'You cannot block your own administrator account.';
    END IF;

    SELECT * INTO v_target FROM public.profiles WHERE id = p_target_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'User profile not found.';
    END IF;

    v_reason := CASE
        WHEN p_blocked THEN COALESCE(NULLIF(TRIM(COALESCE(p_reason, '')), ''), 'Blocked by administrator.')
        ELSE NULL
    END;

    UPDATE public.profiles
    SET is_blocked     = p_blocked,
        blocked_at     = CASE WHEN p_blocked THEN v_now ELSE NULL END,
        blocked_reason = v_reason
    WHERE id = p_target_user_id;

    RETURN jsonb_build_object(
        'user_id', p_target_user_id,
        'is_blocked', p_blocked,
        'blocked_at', CASE WHEN p_blocked THEN v_now ELSE NULL END,
        'blocked_reason', v_reason
    );
END;
$$;

-- Admin RPC: Safely delete a user with no order/audit/payment history
CREATE OR REPLACE FUNCTION public.admin_delete_user(
    p_target_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_uid UUID := auth.uid();
BEGIN
    IF v_uid IS NULL OR NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: Admin privileges required.';
    END IF;

    IF p_target_user_id = v_uid THEN
        RAISE EXCEPTION 'You cannot delete your own administrator account.';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_target_user_id) THEN
        RAISE EXCEPTION 'User account not found.';
    END IF;

    IF EXISTS (SELECT 1 FROM public.orders WHERE customer_id = p_target_user_id)
       OR EXISTS (SELECT 1 FROM public.order_status_logs WHERE updated_by = p_target_user_id)
       OR EXISTS (SELECT 1 FROM public.order_payments WHERE submitted_by = p_target_user_id)
    THEN
        RAISE EXCEPTION 'Cannot delete this user because they have existing laundry orders or payment records. Please Block the account instead to preserve order history.';
    END IF;

    -- Deleting from auth.users cascades cleanly to public.profiles (ON DELETE CASCADE)
    DELETE FROM auth.users WHERE id = p_target_user_id;

    RETURN jsonb_build_object(
        'deleted_user_id', p_target_user_id,
        'deleted', TRUE
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_blocked_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_blocked(UUID, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(UUID) TO authenticated;
