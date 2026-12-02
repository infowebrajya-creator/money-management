-- ============================================================================
-- Migration: 202611270001_core_schema.sql
-- Purpose: Core 21-table financial schema for MY MONEY (WebRajya)
-- Standards: UUID PKs, Integer Paise (BIGINT), UTC timestamps, IST reporting
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  currency_code TEXT NOT NULL DEFAULT 'INR' CHECK (currency_code = 'INR'),
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata' CHECK (timezone = 'Asia/Kolkata'),
  onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. user_settings
CREATE TABLE public.user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  monthly_budget_alert BOOLEAN NOT NULL DEFAULT true,
  budget_alert_threshold_pct INTEGER NOT NULL DEFAULT 80 CHECK (budget_alert_threshold_pct BETWEEN 1 AND 100),
  auto_detect_upi BOOLEAN NOT NULL DEFAULT true,
  biometric_lock BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. financial_accounts
CREATE TABLE public.financial_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  account_type TEXT NOT NULL CHECK (account_type IN ('bank', 'cash', 'upi_wallet', 'credit_card')),
  institution_name TEXT,
  masked_number TEXT CHECK (masked_number IS NULL OR char_length(masked_number) <= 4),
  upi_id TEXT,
  opening_balance_paise BIGINT NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_financial_accounts_user ON public.financial_accounts (user_id, is_archived);

-- 4. account_balances (materialized/cached snapshot per account, updated transactionally)
CREATE TABLE public.account_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL UNIQUE REFERENCES public.financial_accounts(id) ON DELETE CASCADE,
  current_balance_paise BIGINT NOT NULL DEFAULT 0,
  as_of_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_account_balances_user ON public.account_balances (user_id);

-- 7. categories (created before transactions for FK)
CREATE TABLE public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense')),
  color TEXT NOT NULL DEFAULT '#2855E8',
  icon TEXT NOT NULL DEFAULT 'circle',
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_system_category_owner CHECK (
    (is_system = true AND user_id IS NULL) OR (is_system = false AND user_id IS NOT NULL)
  )
);
CREATE INDEX idx_categories_user ON public.categories (user_id, kind);

-- 8. merchants
CREATE TABLE public.merchants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  upi_vpa TEXT,
  default_category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);
CREATE INDEX idx_merchants_user ON public.merchants (user_id);

-- 9. payment_sources
CREATE TABLE public.payment_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID REFERENCES public.financial_accounts(id) ON DELETE SET NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('upi', 'cash', 'bank_transfer', 'card', 'sms_listener', 'other')),
  label TEXT NOT NULL,
  identifier TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_payment_sources_user ON public.payment_sources (user_id);

-- 5. transactions
CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  to_account_id UUID REFERENCES public.financial_accounts(id) ON DELETE RESTRICT,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE SET NULL,
  payment_source_id UUID REFERENCES public.payment_sources(id) ON DELETE SET NULL,
  related_transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  transaction_type TEXT NOT NULL CHECK (
    transaction_type IN ('income', 'expense', 'transfer', 'refund', 'debt_lent', 'debt_borrowed', 'debt_repayment')
  ),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('upi', 'cash', 'bank_transfer', 'card', 'other')),
  upi_ref_id TEXT,
  upi_vpa TEXT,
  merchant_or_counterparty TEXT NOT NULL DEFAULT '',
  notes TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'voided')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'sms_auto', 'upi_auto', 'import', 'api')),
  idempotency_key TEXT NOT NULL,
  fingerprint_hash TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_transfer_accounts CHECK (
    (transaction_type = 'transfer' AND to_account_id IS NOT NULL AND account_id <> to_account_id)
    OR (transaction_type <> 'transfer' AND to_account_id IS NULL)
  ),
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX idx_transactions_user_occurred ON public.transactions (user_id, occurred_at DESC);
CREATE INDEX idx_transactions_user_updated ON public.transactions (user_id, updated_at);
CREATE INDEX idx_transactions_account ON public.transactions (account_id, occurred_at DESC);
CREATE UNIQUE INDEX uq_transactions_fingerprint
  ON public.transactions (user_id, fingerprint_hash)
  WHERE fingerprint_hash IS NOT NULL AND status = 'posted';

-- 6. transaction_splits
CREATE TABLE public.transaction_splits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_tx_splits_tx ON public.transaction_splits (transaction_id);

-- 10. imported_transactions (staging queue for SMS/UPI/bank auto-detection)
CREATE TABLE public.imported_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  payment_source_id UUID REFERENCES public.payment_sources(id) ON DELETE SET NULL,
  raw_source_type TEXT NOT NULL CHECK (raw_source_type IN ('sms', 'upi_notification', 'csv', 'bank_api')),
  raw_payload_hash TEXT NOT NULL,
  parsed_amount_paise BIGINT NOT NULL CHECK (parsed_amount_paise > 0),
  parsed_direction TEXT NOT NULL CHECK (parsed_direction IN ('debit', 'credit')),
  parsed_upi_ref TEXT,
  parsed_merchant TEXT,
  occurred_at TIMESTAMPTZ NOT NULL,
  fingerprint_hash TEXT NOT NULL,
  match_status TEXT NOT NULL DEFAULT 'pending' CHECK (match_status IN ('pending', 'confirmed', 'duplicate_ignored', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, raw_payload_hash)
);
CREATE INDEX idx_imported_tx_user_status ON public.imported_transactions (user_id, match_status);

-- 11. transaction_matches
CREATE TABLE public.transaction_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  imported_transaction_id UUID NOT NULL REFERENCES public.imported_transactions(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  confidence_score INTEGER NOT NULL CHECK (confidence_score BETWEEN 0 AND 100),
  match_type TEXT NOT NULL CHECK (match_type IN ('exact_utr', 'fingerprint', 'manual_link')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (imported_transaction_id, transaction_id)
);

-- 12. budgets
CREATE TABLE public.budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  period_type TEXT NOT NULL DEFAULT 'monthly' CHECK (period_type IN ('monthly', 'weekly', 'custom')),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  total_limit_paise BIGINT NOT NULL CHECK (total_limit_paise > 0),
  alert_threshold_pct INTEGER NOT NULL DEFAULT 80 CHECK (alert_threshold_pct BETWEEN 1 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (period_end >= period_start)
);
CREATE INDEX idx_budgets_user_period ON public.budgets (user_id, period_start, period_end);

-- 13. budget_categories
CREATE TABLE public.budget_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  budget_id UUID NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  limit_paise BIGINT NOT NULL CHECK (limit_paise > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (budget_id, category_id)
);

-- 14. savings_goals
CREATE TABLE public.savings_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  linked_account_id UUID REFERENCES public.financial_accounts(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  target_paise BIGINT NOT NULL CHECK (target_paise > 0),
  current_paise BIGINT NOT NULL DEFAULT 0 CHECK (current_paise >= 0),
  target_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_savings_goals_user ON public.savings_goals (user_id, status);

-- 15. goal_contributions
CREATE TABLE public.goal_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID NOT NULL REFERENCES public.savings_goals(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  contributed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_goal_contributions_goal ON public.goal_contributions (goal_id);

-- 16. debts
CREATE TABLE public.debts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  counterparty_name TEXT NOT NULL,
  counterparty_phone TEXT,
  direction TEXT NOT NULL CHECK (direction IN ('lent', 'borrowed')),
  principal_paise BIGINT NOT NULL CHECK (principal_paise > 0),
  settled_paise BIGINT NOT NULL DEFAULT 0 CHECK (settled_paise >= 0),
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partially_settled', 'settled', 'written_off')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (settled_paise <= principal_paise)
);
CREATE INDEX idx_debts_user_status ON public.debts (user_id, status);

-- 17. debt_payments
CREATE TABLE public.debt_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  debt_id UUID NOT NULL REFERENCES public.debts(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_debt_payments_debt ON public.debt_payments (debt_id);

-- 18. recurring_rules
CREATE TABLE public.recurring_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('income', 'expense', 'transfer')),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  merchant_or_counterparty TEXT NOT NULL,
  frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly', 'yearly')),
  next_run_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_recurring_rules_user ON public.recurring_rules (user_id, is_active);

-- 19. attachments
CREATE TABLE public.attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE CASCADE,
  bucket_name TEXT NOT NULL CHECK (bucket_name IN ('receipts', 'documents')),
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_attachments_tx ON public.attachments (transaction_id);

-- 20. notifications
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('budget_alert', 'goal_milestone', 'debt_due', 'auto_detect', 'system')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user_read ON public.notifications (user_id, is_read, created_at DESC);

-- 21. audit_logs (immutable append-only log)
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  table_name TEXT NOT NULL,
  record_id UUID NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'VOID', 'DELETE')),
  old_data JSONB,
  new_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_logs_user_time ON public.audit_logs (user_id, created_at DESC);

-- Apply updated_at triggers to all 21 tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'user_settings', 'financial_accounts', 'account_balances',
    'transactions', 'transaction_splits', 'categories', 'merchants',
    'payment_sources', 'imported_transactions', 'transaction_matches',
    'budgets', 'budget_categories', 'savings_goals', 'goal_contributions',
    'debts', 'debt_payments', 'recurring_rules', 'attachments',
    'notifications', 'audit_logs'
  ]
  LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      t, t
    );
  END LOOP;
END;
$$;
-- ============================================================================
-- Migration: 202611270002_rls_and_audit.sql
-- Purpose: Row Level Security (RLS), Auth user bootstrap, and Audit Triggers
-- ============================================================================

-- 1. Enable & Force RLS on all 21 tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'user_settings', 'financial_accounts', 'account_balances',
    'transactions', 'transaction_splits', 'categories', 'merchants',
    'payment_sources', 'imported_transactions', 'transaction_matches',
    'budgets', 'budget_categories', 'savings_goals', 'goal_contributions',
    'debts', 'debt_payments', 'recurring_rules', 'attachments',
    'notifications', 'audit_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
END;
$$;

-- 2. profiles (pk = auth.uid())
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- 3. categories (users can read system defaults + CRUD their own custom categories)
CREATE POLICY categories_select_own_or_system ON public.categories
  FOR SELECT USING (is_system = true OR auth.uid() = user_id);
CREATE POLICY categories_insert_own ON public.categories
  FOR INSERT WITH CHECK (is_system = false AND auth.uid() = user_id);
CREATE POLICY categories_update_own ON public.categories
  FOR UPDATE USING (is_system = false AND auth.uid() = user_id) WITH CHECK (is_system = false AND auth.uid() = user_id);
CREATE POLICY categories_delete_own ON public.categories
  FOR DELETE USING (is_system = false AND auth.uid() = user_id);

-- 4. Standard user_id ownership policies for direct user-owned tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'user_settings', 'financial_accounts', 'account_balances',
    'transactions', 'merchants', 'payment_sources', 'imported_transactions',
    'budgets', 'savings_goals', 'debts', 'recurring_rules',
    'attachments', 'notifications'
  ]
  LOOP
    EXECUTE format('CREATE POLICY %I_select_own ON public.%I FOR SELECT USING (auth.uid() = user_id)', t, t);
    EXECUTE format('CREATE POLICY %I_insert_own ON public.%I FOR INSERT WITH CHECK (auth.uid() = user_id)', t, t);
    EXECUTE format('CREATE POLICY %I_update_own ON public.%I FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)', t, t);
    EXECUTE format('CREATE POLICY %I_delete_own ON public.%I FOR DELETE USING (auth.uid() = user_id)', t, t);
  END LOOP;
END;
$$;

-- 5. Child tables with parent-ownership validation
CREATE POLICY tx_splits_own ON public.transaction_splits
  FOR ALL
  USING (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.transactions tx WHERE tx.id = transaction_id AND tx.user_id = auth.uid())
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.transactions tx WHERE tx.id = transaction_id AND tx.user_id = auth.uid())
  );

CREATE POLICY tx_matches_own ON public.transaction_matches
  FOR ALL
  USING (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.transactions tx WHERE tx.id = transaction_id AND tx.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.imported_transactions imp WHERE imp.id = imported_transaction_id AND imp.user_id = auth.uid())
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.transactions tx WHERE tx.id = transaction_id AND tx.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.imported_transactions imp WHERE imp.id = imported_transaction_id AND imp.user_id = auth.uid())
  );

CREATE POLICY budget_categories_own ON public.budget_categories
  FOR ALL
  USING (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.budgets b WHERE b.id = budget_id AND b.user_id = auth.uid())
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.budgets b WHERE b.id = budget_id AND b.user_id = auth.uid())
  );

CREATE POLICY goal_contributions_own ON public.goal_contributions
  FOR ALL
  USING (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.savings_goals g WHERE g.id = goal_id AND g.user_id = auth.uid())
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.savings_goals g WHERE g.id = goal_id AND g.user_id = auth.uid())
  );

CREATE POLICY debt_payments_own ON public.debt_payments
  FOR ALL
  USING (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.debts d WHERE d.id = debt_id AND d.user_id = auth.uid())
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.debts d WHERE d.id = debt_id AND d.user_id = auth.uid())
  );

-- 6. audit_logs: users can read their own logs, never update/delete
CREATE POLICY audit_logs_select_own ON public.audit_logs FOR SELECT USING (auth.uid() = user_id);

-- 7. Automatic profile & user_settings bootstrap on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    NEW.phone
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 8. Immutable financial audit trigger on transactions
CREATE OR REPLACE FUNCTION public.record_transaction_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_logs (user_id, table_name, record_id, action, new_data)
    VALUES (NEW.user_id, 'transactions', NEW.id, 'INSERT', to_jsonb(NEW));
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO public.audit_logs (user_id, table_name, record_id, action, old_data, new_data)
    VALUES (
      NEW.user_id,
      'transactions',
      NEW.id,
      CASE WHEN OLD.status = 'posted' AND NEW.status = 'voided' THEN 'VOID' ELSE 'UPDATE' END,
      to_jsonb(OLD),
      to_jsonb(NEW)
    );
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.audit_logs (user_id, table_name, record_id, action, old_data)
    VALUES (OLD.user_id, 'transactions', OLD.id, 'DELETE', to_jsonb(OLD));
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_transactions_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.record_transaction_audit();
-- ============================================================================
-- Migration: 202611270003_storage_buckets_and_policies.sql
-- Purpose: Private Storage buckets & path-isolated RLS for receipts & documents
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('receipts', 'receipts', false, 10485760, ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf']),
  ('documents', 'documents', false, 10485760, ARRAY['application/pdf', 'text/csv', 'image/png', 'image/jpeg'])
ON CONFLICT (id) DO NOTHING;

-- Object path format: {user_id}/{record_id}/{filename}
CREATE POLICY receipts_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY receipts_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY receipts_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY receipts_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY documents_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY documents_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY documents_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);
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
-- ============================================================================
-- Migration: 202611270005_account_types_and_atomic_balances.sql
-- Purpose: 6 account types, reconciliation metadata, and atomic balance RPCs
-- ============================================================================

-- 1. Update financial_accounts account_type constraint & add last_reconciled_at
ALTER TABLE public.financial_accounts
  DROP CONSTRAINT IF EXISTS financial_accounts_account_type_check;

ALTER TABLE public.financial_accounts
  ADD CONSTRAINT financial_accounts_account_type_check
  CHECK (account_type IN ('savings', 'current', 'salary', 'cash_wallet', 'fixed_deposit', 'other'));

ALTER TABLE public.financial_accounts
  ADD COLUMN IF NOT EXISTS last_reconciled_at TIMESTAMPTZ;

-- 2. Allow 'adjustment' in transactions.transaction_type
ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_transaction_type_check;

ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_transaction_type_check
  CHECK (
    transaction_type IN (
      'income', 'expense', 'transfer', 'refund', 'adjustment',
      'debt_lent', 'debt_borrowed', 'debt_repayment'
    )
  );

-- 3. Deterministic server-side balance recomputation for a single account
CREATE OR REPLACE FUNCTION public.recompute_account_balance(p_account_id UUID)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_opening BIGINT;
  v_delta BIGINT;
  v_balance BIGINT;
BEGIN
  SELECT user_id, opening_balance_paise
  INTO v_user_id, v_opening
  FROM public.financial_accounts
  WHERE id = p_account_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account % not found', p_account_id;
  END IF;

  IF auth.uid() IS NOT NULL AND v_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Forbidden: account does not belong to authenticated user';
  END IF;

  SELECT COALESCE(SUM(
    CASE
      WHEN transaction_type = 'transfer' AND to_account_id = p_account_id THEN amount_paise
      WHEN transaction_type = 'transfer' AND account_id = p_account_id THEN -amount_paise
      WHEN account_id = p_account_id AND transaction_type IN ('income', 'refund', 'debt_borrowed') THEN amount_paise
      WHEN account_id = p_account_id AND transaction_type IN ('expense', 'debt_lent') THEN -amount_paise
      WHEN account_id = p_account_id AND transaction_type = 'adjustment' THEN
        CASE WHEN COALESCE(notes, '') ILIKE '%shortage%' THEN -amount_paise ELSE amount_paise END
      ELSE 0
    END
  ), 0)
  INTO v_delta
  FROM public.transactions
  WHERE status = 'posted'
    AND (account_id = p_account_id OR to_account_id = p_account_id);

  v_balance := v_opening + v_delta;

  INSERT INTO public.account_balances (user_id, account_id, current_balance_paise, as_of_at)
  VALUES (v_user_id, p_account_id, v_balance, now())
  ON CONFLICT (account_id)
  DO UPDATE SET current_balance_paise = EXCLUDED.current_balance_paise, as_of_at = now();

  RETURN v_balance;
END;
$$;

-- 4. Atomic transaction + balance update RPC (handles bank -> cash withdrawals atomically)
CREATE OR REPLACE FUNCTION public.record_atomic_transaction(
  p_account_id UUID,
  p_to_account_id UUID,
  p_transaction_type TEXT,
  p_amount_paise BIGINT,
  p_payment_method TEXT,
  p_merchant_or_counterparty TEXT,
  p_notes TEXT,
  p_idempotency_key TEXT,
  p_occurred_at TIMESTAMPTZ DEFAULT now()
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_tx_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.financial_accounts WHERE id = p_account_id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'Source account not found or forbidden';
  END IF;

  IF p_to_account_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.financial_accounts WHERE id = p_to_account_id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'Destination account not found or forbidden';
  END IF;

  INSERT INTO public.transactions (
    user_id, account_id, to_account_id, transaction_type, amount_paise,
    payment_method, merchant_or_counterparty, notes, idempotency_key, occurred_at
  )
  VALUES (
    v_uid, p_account_id, p_to_account_id, p_transaction_type, p_amount_paise,
    p_payment_method, COALESCE(p_merchant_or_counterparty, ''), p_notes, p_idempotency_key, p_occurred_at
  )
  RETURNING id INTO v_tx_id;

  PERFORM public.recompute_account_balance(p_account_id);
  IF p_to_account_id IS NOT NULL THEN
    PERFORM public.recompute_account_balance(p_to_account_id);
  END IF;

  RETURN v_tx_id;
END;
$$;

-- 5. Atomic account reconciliation RPC
CREATE OR REPLACE FUNCTION public.reconcile_account_balance(
  p_account_id UUID,
  p_actual_balance_paise BIGINT,
  p_notes TEXT DEFAULT 'Balance reconciliation'
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_book_balance BIGINT;
  v_diff BIGINT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_book_balance := public.recompute_account_balance(p_account_id);
  v_diff := p_actual_balance_paise - v_book_balance;

  IF v_diff <> 0 THEN
    INSERT INTO public.transactions (
      user_id, account_id, transaction_type, amount_paise, payment_method,
      merchant_or_counterparty, notes, idempotency_key
    )
    VALUES (
      v_uid,
      p_account_id,
      'adjustment',
      abs(v_diff),
      'other',
      'Balance Reconciliation',
      CASE WHEN v_diff < 0 THEN 'Shortage: ' || COALESCE(p_notes, '') ELSE 'Surplus: ' || COALESCE(p_notes, '') END,
      'reconcile-' || p_account_id::text || '-' || extract(epoch FROM now())::text
    );
  END IF;

  UPDATE public.financial_accounts
  SET last_reconciled_at = now()
  WHERE id = p_account_id AND user_id = v_uid;

  RETURN public.recompute_account_balance(p_account_id);
END;
$$;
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
-- ============================================================================
-- Migration: 202611270007_transaction_engine_transfers_and_reversals.sql
-- Purpose: Linked debit/credit transfer legs & non-destructive reversal RPCs
-- ============================================================================

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS transfer_group_id UUID,
  ADD COLUMN IF NOT EXISTS transfer_leg TEXT CHECK (transfer_leg IN ('debit', 'credit')),
  ADD COLUMN IF NOT EXISTS reversal_of_id UUID REFERENCES public.transactions(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_transactions_transfer_group
  ON public.transactions (transfer_group_id)
  WHERE transfer_group_id IS NOT NULL;

-- Atomic linked-leg transfer RPC (creates debit + credit rows; rolls back on any error)
CREATE OR REPLACE FUNCTION public.execute_transfer_atomic(
  p_from_account_id UUID,
  p_to_account_id UUID,
  p_amount_paise BIGINT,
  p_payment_method TEXT DEFAULT 'bank_transfer',
  p_notes TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT gen_random_uuid()::text,
  p_occurred_at TIMESTAMPTZ DEFAULT now()
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_group_id UUID := gen_random_uuid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_from_account_id = p_to_account_id THEN
    RAISE EXCEPTION 'Source and destination accounts must differ';
  END IF;

  IF p_amount_paise <= 0 THEN
    RAISE EXCEPTION 'Transfer amount must be positive';
  END IF;

  -- Lock both account rows in deterministic order to prevent concurrent race conditions
  PERFORM 1 FROM public.financial_accounts
  WHERE id IN (p_from_account_id, p_to_account_id) AND user_id = v_uid AND is_archived = false
  ORDER BY id
  FOR UPDATE;

  IF (SELECT count(*) FROM public.financial_accounts WHERE id IN (p_from_account_id, p_to_account_id) AND user_id = v_uid AND is_archived = false) <> 2 THEN
    RAISE EXCEPTION 'Both accounts must exist, be active, and belong to the user';
  END IF;

  -- Debit leg
  INSERT INTO public.transactions (
    user_id, account_id, to_account_id, transfer_group_id, transfer_leg,
    transaction_type, amount_paise, payment_method, merchant_or_counterparty,
    notes, idempotency_key, occurred_at
  ) VALUES (
    v_uid, p_from_account_id, p_to_account_id, v_group_id, 'debit',
    'transfer', p_amount_paise, p_payment_method, 'Transfer Out',
    p_notes, p_idempotency_key || ':debit', p_occurred_at
  );

  -- Credit leg
  INSERT INTO public.transactions (
    user_id, account_id, to_account_id, transfer_group_id, transfer_leg,
    transaction_type, amount_paise, payment_method, merchant_or_counterparty,
    notes, idempotency_key, occurred_at
  ) VALUES (
    v_uid, p_to_account_id, p_from_account_id, v_group_id, 'credit',
    'transfer', p_amount_paise, p_payment_method, 'Transfer In',
    p_notes, p_idempotency_key || ':credit', p_occurred_at
  );

  PERFORM public.recompute_account_balance(p_from_account_id);
  PERFORM public.recompute_account_balance(p_to_account_id);

  RETURN v_group_id;
END;
$$;

-- Non-destructive reversal RPC (creates compensating reversal entry; preserves original)
CREATE OR REPLACE FUNCTION public.reverse_transaction_atomic(
  p_transaction_id UUID,
  p_reason TEXT DEFAULT 'User reversal'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_orig public.transactions%ROWTYPE;
  v_rev_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_orig FROM public.transactions
  WHERE id = p_transaction_id AND user_id = v_uid AND status = 'posted'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Posted transaction not found';
  END IF;

  INSERT INTO public.transactions (
    user_id, account_id, related_transaction_id, reversal_of_id,
    transaction_type, amount_paise, payment_method, merchant_or_counterparty,
    notes, idempotency_key, occurred_at
  ) VALUES (
    v_uid,
    v_orig.account_id,
    v_orig.id,
    v_orig.id,
    CASE WHEN v_orig.transaction_type = 'expense' THEN 'refund' ELSE 'expense' END,
    v_orig.amount_paise,
    v_orig.payment_method,
    'Reversal: ' || v_orig.merchant_or_counterparty,
    p_reason,
    'rev-' || v_orig.id::text,
    now()
  )
  RETURNING id INTO v_rev_id;

  PERFORM public.recompute_account_balance(v_orig.account_id);
  RETURN v_rev_id;
END;
$$;
-- ============================================================================
-- Migration: 202611270008_dashboard_analytics_rpcs.sql
-- Purpose: Efficient server-side aggregated dashboard & analytics queries
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_transactions_user_type_occurred
  ON public.transactions (user_id, transaction_type, occurred_at DESC)
  WHERE status = 'posted';

-- Aggregated KPI summary for any date range (IST-aware)
CREATE OR REPLACE FUNCTION public.get_dashboard_summary(
  p_period_start TIMESTAMPTZ,
  p_period_end TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_income BIGINT := 0;
  v_gross_expense BIGINT := 0;
  v_refunds BIGINT := 0;
  v_total_balance BIGINT := 0;
  v_cash_balance BIGINT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT
    COALESCE(SUM(CASE WHEN transaction_type = 'income' THEN amount_paise ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN transaction_type = 'expense' THEN amount_paise ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN transaction_type = 'refund' THEN amount_paise ELSE 0 END), 0)
  INTO v_income, v_gross_expense, v_refunds
  FROM public.transactions
  WHERE user_id = v_uid
    AND status = 'posted'
    AND occurred_at BETWEEN p_period_start AND p_period_end;

  SELECT
    COALESCE(SUM(ab.current_balance_paise), 0),
    COALESCE(SUM(CASE WHEN fa.account_type = 'cash_wallet' THEN ab.current_balance_paise ELSE 0 END), 0)
  INTO v_total_balance, v_cash_balance
  FROM public.financial_accounts fa
  LEFT JOIN public.account_balances ab ON ab.account_id = fa.id
  WHERE fa.user_id = v_uid AND fa.is_archived = false;

  RETURN jsonb_build_object(
    'total_balance_paise', v_total_balance,
    'cash_balance_paise', v_cash_balance,
    'income_paise', v_income,
    'net_expense_paise', GREATEST(0, v_gross_expense - v_refunds),
    'refunds_paise', v_refunds,
    'net_savings_paise', v_income - GREATEST(0, v_gross_expense - v_refunds)
  );
END;
$$;

-- Monthly aggregated cashflow series in Asia/Kolkata
CREATE OR REPLACE FUNCTION public.get_monthly_cashflow_series(p_months INTEGER DEFAULT 12)
RETURNS TABLE (
  month_key TEXT,
  income_paise BIGINT,
  expense_paise BIGINT,
  savings_paise BIGINT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH agg AS (
    SELECT
      to_char(occurred_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS m_key,
      COALESCE(SUM(CASE WHEN transaction_type = 'income' THEN amount_paise ELSE 0 END), 0) AS inc,
      GREATEST(
        0,
        COALESCE(SUM(CASE WHEN transaction_type = 'expense' THEN amount_paise ELSE 0 END), 0)
        - COALESCE(SUM(CASE WHEN transaction_type = 'refund' THEN amount_paise ELSE 0 END), 0)
      ) AS exp
    FROM public.transactions
    WHERE user_id = auth.uid()
      AND status = 'posted'
      AND transaction_type IN ('income', 'expense', 'refund')
      AND occurred_at >= (now() - (p_months || ' months')::interval)
    GROUP BY 1
  )
  SELECT m_key, inc, exp, (inc - exp)
  FROM agg
  ORDER BY m_key ASC;
$$;
