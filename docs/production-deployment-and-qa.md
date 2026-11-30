# Production Deployment, Security & QA Report — My Money

**Product:** My Money (WebRajya)  
**Market & Standards:** India (`INR`, integer paise, `Asia/Kolkata`)  
**Release Verdict:** **NOT YET PRODUCTION-READY** — Unit/integration logic, TypeScript strictness, and Next.js production build pass, but **live Supabase RLS runtime tests**, **real Android device notification/SMS QA**, and **end-to-end browser/mobile UI tests** remain **PENDING** (Docker and a physical Android device were unavailable in this build environment).

---

## 1. Production Deployment Architecture

1. **Production Supabase Configuration**:
   - Create a dedicated production Supabase project in `ap-south-1` (Mumbai) for low-latency Indian traffic.
   - Enable Email confirmation (`enable_confirmations = true`), secure password changes, and refresh token rotation (configured in `supabase/config.toml`).
   - Restrict Auth redirect URLs strictly to production web (`https://mymoney.webrajya.in/auth/callback`) and mobile deep link (`mymoney://auth/callback`).
2. **Database Migrations**:
   - Apply all 8 ordered migrations in `supabase/migrations/` (`202611270001` through `202611270008`) via `supabase link` + `supabase db push`.
   - Never apply undocumented manual DDL changes in production.
3. **Android Production Build**:
   - Build signed Android App Bundle (`.aab`) via EAS Build (`eas build --platform android --profile production`).
   - Verify Google Play Data Safety declarations and `NotificationListenerService` / `READ_SMS` policy compliance on a real Android device before store submission.
4. **Web Production Deployment**:
   - Deploy `apps/web` to Vercel (or Node 24 container) with `pnpm --filter @mymoney/web build`.
5. **Environment Configuration**:
   - Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Web hosting.
   - Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in EAS Secrets.
   - **Never** set `SUPABASE_SERVICE_ROLE_KEY` in client apps.
6. **Error Monitoring**:
   - Integrate Sentry (`@sentry/nextjs` and `@sentry/react-native`) with PII scrubbing enabled (strip amounts, UPI VPAs, and account numbers from error breadcrumbs).
7. **Backup Strategy**:
   - Enable Supabase Point-in-Time Recovery (PITR) on the production database.
   - Schedule daily encrypted `pg_dump` backups to immutable object storage with 35-day retention.
8. **Recovery Documentation**:
   - **RPO**: <= 5 minutes (PITR); **RTO**: <= 60 minutes.
   - In case of a bad migration or data incident: freeze Edge Functions, restore PITR snapshot to a staging branch, validate `account_balances` via `recompute_account_balance()`, and promote.
9. **Privacy Policy Requirements**:
   - Comply with India's **Digital Personal Data Protection (DPDP) Act, 2023**: explicit consent for financial data processing, zero storage of OTPs/UPI PINs/passwords, clear explanation of Android Notification Access, and user-initiated data export & account deletion.
10. **Release Checklist**:
    - [x] `pnpm test` passes across all packages
    - [x] `pnpm typecheck` passes with strict TypeScript
    - [x] `pnpm build` succeeds for `apps/web`
    - [x] Zero `SUPABASE_SERVICE_ROLE_KEY` or hardcoded credentials in client code
    - [ ] `supabase db reset` + `supabase/tests/rls_isolation_test.sql` executed against live PostgreSQL
    - [ ] Native Android `NotificationListenerService` & offline SQLite verified on physical Android hardware
    - [ ] Sentry DSN & PITR backups verified in production environment

---

## 2. Final Testing Report

### Passed (Automated & Verified in This Environment)
- **Financial Core & Integrity (`@mymoney/business-logic` — 18 tests across 6 files)**:
  - `balances.test.ts` (4/4): ₹5,000 bank-to-cash withdrawal invariant (total unchanged), voided exclusion, cash ledger breakdown, reconciliation deltas.
  - `transactions.test.ts` (3/3): Transfer exclusion from income/expense, refund separation, search/date/amount/category filters, draft vs posted lifecycle.
  - `analytics.test.ts` (3/3): Dynamic KPIs, all 8 IST date filters, 10 analytics aggregations, period & category comparisons.
  - `planning.test.ts` (3/3): Food budget (₹5,000/₹3,500/₹1,500), goal contribution transfer without duplicate income/expense, debt disbursement & partial repayment, notifications.
  - `reporting-ai.test.ts` (3/3): All 10 report types, CSV/Excel/PDF exports, all 7 AI questions, unauthenticated & action-confirmation guards.
  - `performance-and-financial-qa.test.ts` (2/2): Zero paise rounding drift across 1,000 fractional-rupee transactions; 10,000-transaction KPI + filter + pagination + category aggregation < 250ms.
- **Transaction Engine, Detection & Offline SQLite (`@mymoney/transaction-engine` — 15 tests across 3 files)**:
  - `engine.test.ts` (9/9): ₹500 expense, ₹1,000 income, ₹2,000 linked transfer, ₹500 refund, cross-source duplicate import + idempotency retry, failed transfer rollback, non-destructive reversal + audit log, 10 concurrent updates, Supabase RPC adapter.
  - `detection.test.ts` (4/4): PhonePe/GPay/Bank parsing, OTP/PIN rejection, PhonePe + Bank confidence matching, CSV statement import duplicate detection.
  - `offline-sync.test.ts` (2/2): Real `node:sqlite` file persistence across close & reopen, offline edit, internet restore, failed sync retry recovery, zero duplicates, explicit conflict handling.
- **Input Validation (`@mymoney/validation` — 4/4 tests)**:
  - Positive integer paise, INR currency, user account ownership, category kind, valid date.
- **Static & Build Checks**:
  - `pnpm typecheck`: 6/6 packages passed.
  - `pnpm build`: Next.js `15.5.29` production build passed.
  - Secrets scan: Zero service-role keys or hardcoded credentials in source files.

### Failed
- **0 automated test failures** in the executed suite.

### Pending (Required Before Production Launch)
1. **Live PostgreSQL / Supabase RLS & Storage Execution**: `supabase/tests/rls_isolation_test.sql` and live Auth registration/login/reset flows could not run locally because Docker/Podman is not installed on this machine.
2. **Real Android Device Testing**: `apps/mobile` native `NotificationListenerService`, `expo-sqlite`, and `expo-secure-store` must be tested on a physical Android device.
3. **End-to-End Browser & Mobile UI Tests**: Playwright/Detox E2E flows against a live Supabase project.
