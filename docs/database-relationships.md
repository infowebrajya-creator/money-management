# Database Relationship Documentation — My Money

**Schema:** `public` (21 Tables) + `storage` (`receipts`, `documents` buckets)  
**Migrations:** `supabase/migrations/202611270001_core_schema.sql` through `202611270004_seed_system_categories.sql`

## 1. Table Inventory & Relationships

| # | Table | Primary Key | Foreign Keys / Ownership | Purpose |
| --- | --- | --- | --- | --- |
| 1 | `profiles` | `id (UUID)` | `id -> auth.users(id)` | User identity, INR/IST defaults, onboarding flag |
| 2 | `user_settings` | `id (UUID)` | `user_id -> auth.users(id)` (1:1) | Theme, budget alert threshold, UPI auto-detect, biometric lock |
| 3 | `financial_accounts` | `id (UUID)` | `user_id -> auth.users(id)` | Bank, physical cash, UPI wallet, credit card accounts |
| 4 | `account_balances` | `id (UUID)` | `user_id -> auth.users(id)`, `account_id -> financial_accounts(id)` (1:1) | Cached integer-paise balance snapshot per account |
| 5 | `transactions` | `id (UUID)` | `user_id`, `account_id`, `to_account_id`, `category_id`, `merchant_id`, `payment_source_id`, `related_transaction_id` | Core immutable/voidable financial ledger in integer paise |
| 6 | `transaction_splits` | `id (UUID)` | `user_id`, `transaction_id -> transactions(id)`, `category_id` | Split one transaction across multiple categories |
| 7 | `categories` | `id (UUID)` | `user_id -> auth.users(id)` (nullable for system categories) | System defaults + user-custom income/expense categories |
| 8 | `merchants` | `id (UUID)` | `user_id`, `default_category_id -> categories(id)` | Merchant directory & VPA auto-categorization defaults |
| 9 | `payment_sources` | `id (UUID)` | `user_id`, `account_id -> financial_accounts(id)` | Configured UPI handles, cards, SMS listeners |
| 10 | `imported_transactions` | `id (UUID)` | `user_id`, `payment_source_id` | Staging queue for SMS/UPI/CSV/bank auto-detected items |
| 11 | `transaction_matches` | `id (UUID)` | `user_id`, `imported_transaction_id`, `transaction_id` | Links staged imports to posted transactions with confidence score |
| 12 | `budgets` | `id (UUID)` | `user_id -> auth.users(id)` | Periodic spending limits in paise |
| 13 | `budget_categories` | `id (UUID)` | `user_id`, `budget_id -> budgets(id)`, `category_id -> categories(id)` | Per-category limit allocation within a budget |
| 14 | `savings_goals` | `id (UUID)` | `user_id`, `linked_account_id -> financial_accounts(id)` | Target savings goals in paise |
| 15 | `goal_contributions` | `id (UUID)` | `user_id`, `goal_id -> savings_goals(id)`, `transaction_id` | Individual contributions toward a goal |
| 16 | `debts` | `id (UUID)` | `user_id -> auth.users(id)` | Borrowed & lent money tracker |
| 17 | `debt_payments` | `id (UUID)` | `user_id`, `debt_id -> debts(id)`, `transaction_id` | Partial or full repayments against a debt |
| 18 | `recurring_rules` | `id (UUID)` | `user_id`, `account_id`, `category_id` | Scheduled income, bills, or transfers |
| 19 | `attachments` | `id (UUID)` | `user_id`, `transaction_id -> transactions(id)` | Metadata for files stored in private `receipts`/`documents` buckets |
| 20 | `notifications` | `id (UUID)` | `user_id -> auth.users(id)` | Budget alerts, goal milestones, debt reminders |
| 21 | `audit_logs` | `id (UUID)` | `user_id` | Immutable append-only audit trail populated by DB triggers |

## 2. Key Referential & Integrity Constraints

- **Transfers**: `chk_transfer_accounts` guarantees `to_account_id IS NOT NULL AND account_id <> to_account_id` when `transaction_type = 'transfer'`, and `to_account_id IS NULL` otherwise.
- **Duplicate Prevention**: `UNIQUE (user_id, idempotency_key)` and partial unique index `uq_transactions_fingerprint` on `(user_id, fingerprint_hash) WHERE fingerprint_hash IS NOT NULL AND status = 'posted'`.
- **Child Ownership**: RLS policies on `transaction_splits`, `transaction_matches`, `budget_categories`, `goal_contributions`, and `debt_payments` verify both `auth.uid() = user_id` and ownership of the parent row.
