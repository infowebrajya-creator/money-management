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
