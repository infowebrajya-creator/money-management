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
