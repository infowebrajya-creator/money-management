# Database Architecture Proposal — My Money

**Database Engine:** PostgreSQL 15+ (Supabase) + SQLite (Mobile Offline Mirror)  
**Monetary Precision:** Integer Paise (`BIGINT` in PostgreSQL, `INTEGER` in SQLite)  
**Timezone Standard:** UTC storage (`TIMESTAMPTZ`), `Asia/Kolkata` (`IST`) reporting boundaries  
**Status:** Proposed Schema (Pre-Implementation)

## 1. Core Design Principles

1. **Integer Paise Only**: Every monetary column (`amount_paise`, `opening_balance_paise`, `target_amount_paise`, `limit_paise`) is stored as a 64-bit integer (`BIGINT`) representing paise (`₹100.50 = 10050`). No `FLOAT`, `REAL`, or `NUMERIC` arithmetic in application logic.
2. **Every Transaction Has a Unique ID**: Client or server generates a `UUID` primary key (`id`) before persistence.
3. **Transfers Never Count as Expenses**: Transfers use `transaction_type = 'transfer'` with `account_id` (source) and `to_account_id` (destination) on a single atomic row (`CHECK (account_id <> to_account_id)`). Analytics queries filter `transaction_type = 'expense'` (net of `'refund'`), guaranteeing transfers never inflate spending or income.
4. **Refunds Are Distinct from Income**: Refunds use `transaction_type = 'refund'` and may reference the original expense via `related_transaction_id`.
5. **Mandatory Duplicate Prevention**:
   - `UNIQUE (user_id, idempotency_key)` prevents duplicate writes from offline retries or double-taps.
   - `fingerprint_hash` (indexed; unique when non-null for auto-ingested records) prevents duplicate SMS/UPI/bank-feed imports.
6. **Auditability & Non-Destructive History**:
   - Transactions support `status` (`'posted' | 'voided'`). Voiding a transaction preserves the original record and logs the mutation in `audit_logs`.
   - PostgreSQL triggers automatically append `INSERT` and `UPDATE` diffs to `audit_logs`.

## 2. Entity-Relationship Overview

```text
auth.users (Supabase)
  │
  ├──< profiles (1:1 user preferences, currency=INR, timezone=Asia/Kolkata)
  ├──< accounts (bank, cash, upi_wallet, credit_card)
  ├──< categories (income / expense categories, system defaults + user custom)
  ├──< transactions (income, expense, transfer, refund, debt_lent, debt_borrowed, debt_repayment)
  │      ├──> accounts (account_id)
  │      ├──> accounts (to_account_id, for transfers)
  │      ├──> categories (category_id)
  │      └──> transactions (related_transaction_id, for refunds/reversals)
  ├──< budgets (monthly/periodic category or overall limits in paise)
  ├──< savings_goals (target_paise, linked_account_id, deadline)
  ├──< debts (counterparty_name, direction: lent|borrowed, principal_paise, status)
  ├──< detected_transactions (raw SMS/UPI/AA staging queue before user confirmation)
  ├──< export_jobs (CSV/PDF export status & storage path)
  └──< audit_logs (immutable append-only change history)
```

## 3. Core PostgreSQL Tables

### 3.1 `profiles`
- `id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
- `full_name TEXT`
- `currency_code TEXT NOT NULL DEFAULT 'INR'`
- `timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata'`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`

### 3.2 `accounts`
Supports bank accounts, physical cash, UPI wallets, and credit cards.
- `id UUID PRIMARY KEY`
- `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
- `name TEXT NOT NULL` (e.g., `"HDFC Savings"`, `"Wallet Cash"`)
- `account_type TEXT NOT NULL CHECK (account_type IN ('bank', 'cash', 'upi_wallet', 'credit_card'))`
- `institution_name TEXT` (nullable for physical cash)
- `masked_number TEXT` (last 4 digits only, e.g., `'1234'`)
- `upi_id TEXT` (optional primary VPA)
- `opening_balance_paise BIGINT NOT NULL DEFAULT 0`
- `is_archived BOOLEAN NOT NULL DEFAULT false`
- `version INTEGER NOT NULL DEFAULT 1`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`

> **Balance Computation**: Account balance is derived deterministically from `opening_balance_paise` + posted inflows (`income`, `refund`, `debt_borrowed`, `debt_repayment` received, incoming `transfer` where `to_account_id = account.id`) − posted outflows (`expense`, `debt_lent`, `debt_repayment` paid, outgoing `transfer` where `account_id = account.id`).

### 3.3 `categories`
- `id UUID PRIMARY KEY`
- `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE` (`NULL` for global system defaults, read-only via RLS)
- `name TEXT NOT NULL`
- `kind TEXT NOT NULL CHECK (kind IN ('income', 'expense'))`
- `icon TEXT`
- `color TEXT`
- `is_system BOOLEAN NOT NULL DEFAULT false`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`

### 3.4 `transactions`
- `id UUID PRIMARY KEY`
- `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
- `account_id UUID NOT NULL REFERENCES accounts(id)`
- `to_account_id UUID REFERENCES accounts(id)` (required iff `transaction_type = 'transfer'`)
- `category_id UUID REFERENCES categories(id)`
- `related_transaction_id UUID REFERENCES transactions(id)` (links `refund` to original `expense`, or reversal to voided tx)
- `transaction_type TEXT NOT NULL CHECK (transaction_type IN ('income', 'expense', 'transfer', 'refund', 'debt_lent', 'debt_borrowed', 'debt_repayment'))`
- `amount_paise BIGINT NOT NULL CHECK (amount_paise > 0)`
- `payment_method TEXT NOT NULL CHECK (payment_method IN ('upi', 'cash', 'bank_transfer', 'card', 'other'))`
- `upi_ref_id TEXT` (12-digit UTR / UPI reference when available)
- `upi_vpa TEXT` (counterparty VPA)
- `merchant_or_counterparty TEXT`
- `notes TEXT`
- `receipt_storage_path TEXT`
- `occurred_at TIMESTAMPTZ NOT NULL`
- `status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'voided'))`
- `source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'sms_auto', 'upi_auto', 'import', 'api'))`
- `idempotency_key TEXT NOT NULL`
- `fingerprint_hash TEXT`
- `version INTEGER NOT NULL DEFAULT 1`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`

**Key Constraints & Indexes**:
- `UNIQUE (user_id, idempotency_key)`
- `CREATE UNIQUE INDEX uq_tx_user_fingerprint ON transactions (user_id, fingerprint_hash) WHERE fingerprint_hash IS NOT NULL AND status = 'posted';`
- `CHECK ((transaction_type = 'transfer' AND to_account_id IS NOT NULL AND account_id <> to_account_id) OR (transaction_type <> 'transfer' AND to_account_id IS NULL))`
- Index on `(user_id, occurred_at DESC)` for fast ledger pagination.
- Index on `(user_id, updated_at)` for mobile delta sync.

### 3.5 `budgets`
- `id UUID PRIMARY KEY`
- `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
- `category_id UUID REFERENCES categories(id)` (`NULL` = overall monthly budget)
- `period_type TEXT NOT NULL CHECK (period_type IN ('monthly', 'weekly', 'custom'))`
- `period_start DATE NOT NULL` (interpreted in `Asia/Kolkata`)
- `period_end DATE NOT NULL`
- `limit_paise BIGINT NOT NULL CHECK (limit_paise > 0)`
- `alert_threshold_pct INTEGER NOT NULL DEFAULT 80 CHECK (alert_threshold_pct BETWEEN 1 AND 100)`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`

### 3.6 `savings_goals` & `goal_contributions`
- `savings_goals`: `id`, `user_id`, `name`, `target_paise BIGINT`, `current_paise BIGINT`, `linked_account_id UUID`, `target_date DATE`, `status ('active' | 'completed' | 'archived')`, `created_at`, `updated_at`.
- `goal_contributions`: `id`, `user_id`, `goal_id`, `transaction_id UUID` (optional link to transfer/deposit), `amount_paise BIGINT`, `contributed_at TIMESTAMPTZ`.

### 3.7 `debts` (Borrowed & Lent Money)
- `id UUID PRIMARY KEY`
- `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
- `counterparty_name TEXT NOT NULL`
- `counterparty_phone TEXT`
- `direction TEXT NOT NULL CHECK (direction IN ('lent', 'borrowed'))`
- `principal_paise BIGINT NOT NULL CHECK (principal_paise > 0)`
- `settled_paise BIGINT NOT NULL DEFAULT 0 CHECK (settled_paise >= 0)`
- `due_date DATE`
- `status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partially_settled', 'settled', 'written_off'))`
- `notes TEXT`
- `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`

### 3.8 `detected_transactions` (Auto-Detection Staging)
- Stores parsed candidates from Android SMS/notification listeners or future Account Aggregator webhooks before/during user confirmation.
- `id`, `user_id`, `raw_source_type`, `raw_payload_hash`, `parsed_amount_paise`, `parsed_direction`, `parsed_upi_ref`, `parsed_merchant`, `occurred_at`, `fingerprint_hash`, `match_status ('pending' | 'confirmed' | 'duplicate_ignored' | 'dismissed')`, `linked_transaction_id UUID`.

### 3.9 `audit_logs`
- `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `user_id UUID NOT NULL`
- `table_name TEXT NOT NULL`
- `record_id UUID NOT NULL`
- `action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'VOID'))`
- `old_data JSONB`
- `new_data JSONB`
- `occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()`

## 4. Mobile SQLite Mirror Schema

`apps/mobile` maintains a local SQLite database (`expo-sqlite`) mirroring `accounts`, `categories`, `transactions`, `budgets`, `savings_goals`, and `debts`, plus two local-only sync tables:
- `sync_outbox (id TEXT PRIMARY KEY, entity_type TEXT, entity_id TEXT, operation TEXT, payload_json TEXT, idempotency_key TEXT, retry_count INTEGER, last_error TEXT, created_at TEXT)`
- `sync_state (key TEXT PRIMARY KEY, value TEXT)` (stores `last_synced_at` cursor)
