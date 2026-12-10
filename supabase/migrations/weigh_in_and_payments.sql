-- ============================================================================
-- Migration: Shop Weigh-In Verification & Partial Payment Balance Settlement
-- Safe, idempotent PostgreSQL script for Supabase SQL Editor
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Extend public.orders with weigh-in verification & amount_paid columns
-- ----------------------------------------------------------------------------
ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS payment_receipt_url    TEXT,
    ADD COLUMN IF NOT EXISTS payment_reference      TEXT,
    ADD COLUMN IF NOT EXISTS weight_verified        BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS weight_verified_at     TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS weight_adjustment_note TEXT,
    ADD COLUMN IF NOT EXISTS amount_paid            NUMERIC(10, 2) NOT NULL DEFAULT 0.00;

-- Ensure amount_paid >= 0 constraint exists (idempotent)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.orders'::regclass
          AND conname = 'orders_amount_paid_check'
    ) THEN
        ALTER TABLE public.orders
            ADD CONSTRAINT orders_amount_paid_check CHECK (amount_paid >= 0);
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Safely replace payment_status CHECK constraint & normalize existing rows
--    Allowed values: ('Unpaid', 'Partial', 'Paid', 'Refund Due')
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_constraint_name TEXT;
BEGIN
    FOR v_constraint_name IN
        SELECT c.conname
        FROM pg_constraint c
        WHERE c.conrelid = 'public.orders'::regclass
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%payment_status%'
    LOOP
        EXECUTE format(
            'ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS %I',
            v_constraint_name
        );
    END LOOP;
END $$;

-- Normalize any legacy lowercase payment_status values before enforcing new CHECK
UPDATE public.orders
SET payment_status = CASE LOWER(TRIM(payment_status))
    WHEN 'paid'       THEN 'Paid'
    WHEN 'partial'    THEN 'Partial'
    WHEN 'refund due' THEN 'Refund Due'
    ELSE 'Unpaid'
END
WHERE payment_status IS DISTINCT FROM CASE LOWER(TRIM(payment_status))
    WHEN 'paid'       THEN 'Paid'
    WHEN 'partial'    THEN 'Partial'
    WHEN 'refund due' THEN 'Refund Due'
    ELSE 'Unpaid'
END;

ALTER TABLE public.orders
    ALTER COLUMN payment_status SET DEFAULT 'Unpaid';

ALTER TABLE public.orders
    ADD CONSTRAINT orders_payment_status_check
    CHECK (payment_status IN ('Unpaid', 'Partial', 'Paid', 'Refund Due'));

-- Update customer orders RLS policies to match new 'Unpaid' payment_status casing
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

-- ----------------------------------------------------------------------------
-- 3. Create 3NF Normalized Payment Ledger Table: public.order_payments
-- ----------------------------------------------------------------------------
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

CREATE INDEX IF NOT EXISTS idx_order_payments_order_id
    ON public.order_payments (order_id);

CREATE INDEX IF NOT EXISTS idx_order_payments_order_created
    ON public.order_payments (order_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_order_payments_status
    ON public.order_payments (status);

CREATE INDEX IF NOT EXISTS idx_order_payments_submitted_by
    ON public.order_payments (submitted_by);

-- Enable Row Level Security on public.order_payments
ALTER TABLE public.order_payments ENABLE ROW LEVEL SECURITY;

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

GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_payments TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Backfill Existing Orders Safely
--    - Paid orders get amount_paid = total_amount + an Approved Initial ledger row
--    - Unpaid orders with an existing GCash receipt get a Pending Initial ledger row
-- ----------------------------------------------------------------------------
UPDATE public.orders
SET amount_paid = total_amount
WHERE payment_status = 'Paid'
  AND amount_paid = 0
  AND total_amount > 0;

INSERT INTO public.order_payments (
    order_id,
    submitted_by,
    payment_method,
    payment_type,
    amount,
    reference_number,
    receipt_url,
    status,
    verified_at,
    notes,
    created_at
)
SELECT
    o.id,
    o.customer_id,
    CASE o.payment_method
        WHEN 'gcash'       THEN 'GCash'
        WHEN 'cod'         THEN 'COD'
        WHEN 'cash_walkin' THEN 'Cash'
        ELSE 'Cash'
    END,
    'Initial',
    o.total_amount,
    o.payment_reference,
    o.payment_receipt_url,
    'Approved',
    o.created_at,
    'Backfilled from existing paid order record.',
    o.created_at
FROM public.orders o
WHERE o.payment_status = 'Paid'
  AND o.total_amount > 0
  AND NOT EXISTS (
      SELECT 1
      FROM public.order_payments op
      WHERE op.order_id = o.id
  );

INSERT INTO public.order_payments (
    order_id,
    submitted_by,
    payment_method,
    payment_type,
    amount,
    reference_number,
    receipt_url,
    status,
    notes,
    created_at
)
SELECT
    o.id,
    o.customer_id,
    'GCash',
    'Initial',
    o.total_amount,
    o.payment_reference,
    o.payment_receipt_url,
    'Pending',
    'Backfilled from existing pending GCash receipt.',
    o.created_at
FROM public.orders o
WHERE o.payment_status = 'Unpaid'
  AND o.payment_receipt_url IS NOT NULL
  AND TRIM(o.payment_receipt_url) <> ''
  AND o.total_amount > 0
  AND NOT EXISTS (
      SELECT 1
      FROM public.order_payments op
      WHERE op.order_id = o.id
  );

-- ----------------------------------------------------------------------------
-- 5. Reconciliation Function & Triggers (reconcile_order_payment_status)
--    Automatically recalculates orders.amount_paid and orders.payment_status
--    whenever order_payments changes OR orders.total_amount changes on weigh-in
-- ----------------------------------------------------------------------------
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
    -- Case A: Triggered BEFORE UPDATE OF total_amount on public.orders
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

    -- Case B: Triggered AFTER INSERT OR UPDATE OR DELETE on public.order_payments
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

    -- Handle edge case where order_payments.order_id was reassigned on UPDATE
    IF TG_OP = 'UPDATE' AND OLD.order_id IS DISTINCT FROM NEW.order_id THEN
        SELECT o.total_amount
        INTO v_total_amount
        FROM public.orders o
        WHERE o.id = OLD.order_id;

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
            WHERE op.order_id = OLD.order_id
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
            WHERE id = OLD.order_id
              AND (
                  amount_paid IS DISTINCT FROM v_net_paid
                  OR payment_status IS DISTINCT FROM v_next_status
              );
        END IF;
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

-- ----------------------------------------------------------------------------
-- 6. Update public.laundry_dashboard_summary SQL View
--    Preserves all 8 column names; unpaid_orders includes 'Unpaid' & 'Partial'
-- ----------------------------------------------------------------------------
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
    COUNT(*) FILTER (
        WHERE o.payment_status IN ('Unpaid', 'Partial')
          AND o.status <> 'cancelled'
    )::BIGINT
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

COMMIT;
