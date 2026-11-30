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
