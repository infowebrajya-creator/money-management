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
