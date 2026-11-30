-- ============================================================================
-- RLS, Auth Bootstrap, Storage & Isolation Verification Script
-- Run against a local Supabase instance after `supabase db reset`:
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_isolation_test.sql
-- ============================================================================

BEGIN;

-- Create two test users in auth.users
INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'usera@example.in', '{"full_name":"User A"}'),
  ('22222222-2222-2222-2222-222222222222', 'userb@example.in', '{"full_name":"User B"}');

-- 1. Verify profile & user_settings auto-creation trigger
DO $$
BEGIN
  IF (SELECT count(*) FROM public.profiles WHERE id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')) <> 2 THEN
    RAISE EXCEPTION 'Expected 2 auto-created profiles';
  END IF;
  IF (SELECT count(*) FROM public.user_settings WHERE user_id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')) <> 2 THEN
    RAISE EXCEPTION 'Expected 2 auto-created user_settings';
  END IF;
END $$;

-- 2. Simulate User A session & create account + transaction
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

INSERT INTO public.financial_accounts (id, user_id, name, account_type, opening_balance_paise)
VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'HDFC A', 'bank', 100000);

INSERT INTO public.transactions (id, user_id, account_id, transaction_type, amount_paise, payment_method, idempotency_key)
VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'expense', 25000, 'upi', 'idem-a-1');

-- 3. Switch to User B session & verify complete isolation
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);

DO $$
BEGIN
  IF (SELECT count(*) FROM public.financial_accounts) <> 0 THEN
    RAISE EXCEPTION 'RLS leak: User B can see User A accounts';
  END IF;
  IF (SELECT count(*) FROM public.transactions) <> 0 THEN
    RAISE EXCEPTION 'RLS leak: User B can see User A transactions';
  END IF;
  IF (SELECT count(*) FROM public.audit_logs) <> 0 THEN
    RAISE EXCEPTION 'RLS leak: User B can see User A audit logs';
  END IF;
END $$;

-- 4. Verify invalid cross-user insert fails
DO $$
BEGIN
  INSERT INTO public.financial_accounts (user_id, name, account_type)
  VALUES ('11111111-1111-1111-1111-111111111111', 'Spoofed', 'cash');
  RAISE EXCEPTION 'Expected RLS violation on cross-user insert';
EXCEPTION
  WHEN insufficient_privilege THEN
    -- Expected RLS rejection
    NULL;
END $$;

ROLLBACK;
