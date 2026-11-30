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
