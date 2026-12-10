-- ============================================================================
-- Migration: Customer Delivery Confirmation & Non-Receipt Dispute Workflow
-- Safe, idempotent PostgreSQL script for Supabase SQL Editor
-- Matches exact snake_case status enums in supabase/schema.sql:
--   'out_for_delivery' | 'completed'
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Add delivery confirmation & dispute columns to public.orders
-- ----------------------------------------------------------------------------
ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS delivery_confirmed_by_customer BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS delivery_confirmed_at          TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS delivery_disputed              BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS delivery_dispute_note          TEXT,
    ADD COLUMN IF NOT EXISTS delivery_disputed_at           TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_orders_delivery_disputed
    ON public.orders (delivery_disputed)
    WHERE delivery_disputed = true;

-- ----------------------------------------------------------------------------
-- 2. Secure RPC: public.customer_confirm_or_dispute_delivery
--    SECURITY DEFINER so customers can confirm receipt or report non-receipt
--    without needing broad UPDATE permissions on completed/out_for_delivery orders
-- ----------------------------------------------------------------------------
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

COMMIT;
