-- ============================================================================
-- Migration: 202611270006_default_categories_and_draft_status.sql
-- Purpose: Support draft transaction status + seed all 16 expense & 7 income categories
-- ============================================================================

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_status_check;

ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_status_check
  CHECK (status IN ('draft', 'posted', 'voided'));

-- Seed complete default expense & income categories (idempotent by name + kind)
INSERT INTO public.categories (user_id, name, kind, color, icon, is_system)
SELECT NULL, v.name, v.kind, v.color, v.icon, true
FROM (
  VALUES
    ('Food', 'expense', '#2855E8', 'utensils'),
    ('Groceries', 'expense', '#16A36A', 'shopping-bag'),
    ('Petrol', 'expense', '#C9A45C', 'fuel'),
    ('Transportation', 'expense', '#0EA5E9', 'car'),
    ('Shopping', 'expense', '#8B5CF6', 'tag'),
    ('Rent', 'expense', '#E05252', 'home'),
    ('Electricity', 'expense', '#F59E0B', 'zap'),
    ('Mobile', 'expense', '#6366F1', 'smartphone'),
    ('Internet', 'expense', '#14B8A6', 'wifi'),
    ('Travel', 'expense', '#EC4899', 'plane'),
    ('Education', 'expense', '#3B82F6', 'book-open'),
    ('Healthcare', 'expense', '#EF4444', 'heart'),
    ('Entertainment', 'expense', '#A855F7', 'film'),
    ('Subscriptions', 'expense', '#64748B', 'repeat'),
    ('Personal', 'expense', '#F97316', 'user'),
    ('Other', 'expense', '#697386', 'circle'),
    ('Salary', 'income', '#16A36A', 'briefcase'),
    ('Freelancing', 'income', '#2855E8', 'laptop'),
    ('Business', 'income', '#101B33', 'building'),
    ('Gifts', 'income', '#C9A45C', 'gift'),
    ('Interest', 'income', '#0EA5E9', 'trending-up'),
    ('Refunds', 'income', '#6366F1', 'rotate-ccw'),
    ('Other', 'income', '#697386', 'circle')
) AS v(name, kind, color, icon)
WHERE NOT EXISTS (
  SELECT 1 FROM public.categories c
  WHERE c.is_system = true AND c.name = v.name AND c.kind = v.kind
);
