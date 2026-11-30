# Development Roadmap — My Money

**Product:** My Money (WebRajya)  
**Status:** Proposed Roadmap (Pre-Implementation)

## Phase 0: Monorepo & Tooling Bootstrap
- Initialize `git`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, ESLint, and Prettier.
- Scaffold empty workspace packages (`shared-types`, `validation`, `business-logic`, `transaction-engine`, `ui`), `apps/web`, `apps/mobile`, and `supabase/`.
- Verify `pnpm typecheck`, `pnpm lint`, and `pnpm test` pass cleanly.

## Phase 1: Shared Core Packages & Database Foundation
- Implement `@mymoney/shared-types` (all domain models, enums, paise types).
- Implement `@mymoney/validation` (Zod schemas for accounts, transactions, transfers, refunds, budgets, goals, debts).
- Implement `@mymoney/business-logic` with comprehensive `vitest` unit tests:
  - Integer paise math & `en-IN` formatting.
  - `Asia/Kolkata` date range & billing-cycle helpers.
  - Account balance, net worth, transfer exclusion, and refund-netted expense calculations.
  - Budget utilization, savings goal progress, and debt settlement math.
- Implement `@mymoney/transaction-engine` with unit tests:
  - Deterministic deduplication fingerprinting & idempotency key helpers.
  - Indian bank/UPI SMS parser & rule-based auto-categorization.
- Write initial `supabase/migrations/` (tables, constraints, indexes, RLS policies, audit triggers) and test locally with `supabase start`.

## Phase 2: Authentication, Accounts & Core Ledger
- Configure Supabase Auth (Email/Password + Phone OTP) in `apps/web` and `apps/mobile`.
- Implement Accounts CRUD (Bank accounts, Physical Cash, UPI Wallets, Credit Cards) with opening balances.
- Implement Core Transactions CRUD:
  - Income, Expense, Transfer (dual-account), and Refund (linked to expense).
  - Receipt upload to private `receipts` Storage bucket.
  - Voiding/reversing posted transactions with audit log verification.

## Phase 3: Offline Sync, Budgets, Goals & Debts
- Implement SQLite schema, repository layer, and `sync_outbox` background worker in `apps/mobile`.
- Implement Budgets (category & overall monthly limits in IST with threshold alerts).
- Implement Savings Goals (targets, deadlines, linked accounts, contributions).
- Implement Borrowed & Lent Money tracking (debts, partial/full repayments).

## Phase 4: Analytics, Reports, Exports & Auto-Detection
- Build Financial Analytics dashboards (income vs. net expense trends, category breakdown, cashflow, net worth).
- Build `export-report` Supabase Edge Function for CSV/PDF generation and signed-URL download.
- Implement Automatic Transaction Detection pipeline on mobile (SMS/notification parser -> `detected_transactions` review inbox -> one-tap confirm with duplicate protection).

## Phase 5: Hardening, QA & Production Readiness
- Security audit: verify RLS policies across all tables/buckets, confirm zero service-role key exposure, test sign-out SQLite wipe.
- End-to-end offline/online sync conflict & idempotency stress tests.
- Performance profiling on mobile list virtualization and web bundle size.
- Production deployment checklist for Supabase, Vercel/Web, and EAS Build (iOS/Android).
