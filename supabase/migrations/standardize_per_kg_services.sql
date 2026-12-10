-- ============================================================================
-- Migration: Standardize All Laundry Services to Strictly Per Kilogram (kg)
-- Safe, idempotent PostgreSQL script for Supabase SQL Editor
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Convert existing non-kg services to 'kg' and normalize legacy
--    per-piece / per-load seed rates to realistic Philippine per-kg rates
-- ----------------------------------------------------------------------------
UPDATE public.services
SET price_per_unit = CASE
    WHEN name = 'Suit / Blazer Dry Clean'     THEN 90.00
    WHEN name = 'Delicate Dress / Gown Clean' THEN 90.00
    WHEN name = 'Comforter / Duvet Wash'      THEN 75.00
    WHEN name = 'Bedsheet & Blanket Bundle'   THEN 65.00
    WHEN price_per_unit > 150.00              THEN 85.00
    ELSE price_per_unit
END
WHERE unit_type IS DISTINCT FROM 'kg';

UPDATE public.services
SET unit_type = 'kg'
WHERE unit_type IS DISTINCT FROM 'kg';

-- ----------------------------------------------------------------------------
-- 2. Enforce default 'kg' and replace any old unit_type CHECK constraint
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_constraint_name TEXT;
BEGIN
    FOR v_constraint_name IN
        SELECT c.conname
        FROM pg_constraint c
        WHERE c.conrelid = 'public.services'::regclass
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%unit_type%'
    LOOP
        EXECUTE format(
            'ALTER TABLE public.services DROP CONSTRAINT IF EXISTS %I',
            v_constraint_name
        );
    END LOOP;
END $$;

ALTER TABLE public.services
    ALTER COLUMN unit_type SET DEFAULT 'kg';

ALTER TABLE public.services
    ADD CONSTRAINT services_unit_type_check
    CHECK (unit_type = 'kg');

-- ----------------------------------------------------------------------------
-- 3. Ensure public.order_items.quantity is NUMERIC(10,2) with CHECK (> 0)
--    Safely handles PostgreSQL GENERATED ALWAYS subtotal dependency
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    v_data_type TEXT;
    v_precision INTEGER;
    v_scale     INTEGER;
BEGIN
    SELECT data_type, numeric_precision, numeric_scale
    INTO v_data_type, v_precision, v_scale
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'order_items'
      AND column_name = 'quantity';

    IF v_data_type IS DISTINCT FROM 'numeric'
       OR v_precision IS DISTINCT FROM 10
       OR v_scale IS DISTINCT FROM 2 THEN
        ALTER TABLE public.order_items DROP COLUMN IF EXISTS subtotal;
        ALTER TABLE public.order_items
            ALTER COLUMN quantity TYPE NUMERIC(10, 2)
            USING ROUND(quantity::NUMERIC, 2);
        ALTER TABLE public.order_items
            ADD COLUMN subtotal NUMERIC(12, 2)
            GENERATED ALWAYS AS (ROUND(quantity * unit_price, 2)) STORED;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.order_items'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%quantity > 0%'
    ) THEN
        ALTER TABLE public.order_items
            ADD CONSTRAINT order_items_quantity_positive_check
            CHECK (quantity > 0);
    END IF;
END $$;

COMMIT;
