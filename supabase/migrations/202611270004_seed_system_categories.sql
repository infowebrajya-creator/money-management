-- ============================================================================
-- Migration: 202611270004_seed_system_categories.sql
-- Purpose: Default system categories for Indian personal finance (read-only)
-- ============================================================================

INSERT INTO public.categories (user_id, name, kind, color, icon, is_system)
VALUES
  (NULL, 'Food & Dining', 'expense', '#2855E8', 'utensils', true),
  (NULL, 'Groceries', 'expense', '#16A36A', 'shopping-bag', true),
  (NULL, 'Commute & Fuel', 'expense', '#C9A45C', 'car', true),
  (NULL, 'Bills & Utilities', 'expense', '#6366F1', 'zap', true),
  (NULL, 'Housing & Rent', 'expense', '#E05252', 'home', true),
  (NULL, 'Health & Pharmacy', 'expense', '#0EA5E9', 'heart', true),
  (NULL, 'Shopping', 'expense', '#8B5CF6', 'tag', true),
  (NULL, 'Salary', 'income', '#16A36A', 'briefcase', true),
  (NULL, 'Consulting & Freelance', 'income', '#2855E8', 'laptop', true),
  (NULL, 'Interest & Dividends', 'income', '#C9A45C', 'trending-up', true)
ON CONFLICT DO NOTHING;
