# Project Architecture — My Money

**Product:** My Money (WebRajya)  
**Primary Market:** India (`INR`, `Asia/Kolkata`)  
**Status:** Proposed Architecture (Pre-Implementation)

## 1. Architectural Goals

1. **Single Source of Truth for Financial Rules**: All currency math, transaction classification, transfer/refund semantics, budget calculations, and deduplication logic live in shared TypeScript packages (`packages/*`) consumed by both `apps/mobile` and `apps/web`.
2. **Offline-First Mobile, Real-Time Web**: Mobile operates seamlessly offline using local SQLite (`expo-sqlite`) with an outbox sync queue; Web operates directly against Supabase with TanStack Query caching.
3. **Strict Multi-Tenant Isolation**: Every database table, storage object, and Edge Function enforces per-user isolation via Supabase Auth and PostgreSQL Row Level Security (RLS).
4. **Auditability & Financial Correctness**:
   - All monetary values use integer **paise** (`BIGINT` in PostgreSQL, `INTEGER` in SQLite, `number` safe integer in JS/TS up to `Number.MAX_SAFE_INTEGER` ≈ ₹90 trillion).
   - Transfers between owned accounts never inflate expense or income totals.
   - Refunds are typed separately from income and can link back to the original expense.
   - Duplicate transactions are prevented at both the transaction engine layer and the database constraint layer.
   - Financial mutations are append-logged for auditability; posted transactions are voided/reversed rather than silently overwritten.
5. **Future Integration Readiness**: Bank aggregators (Account Aggregator / Setu / Finvu), UPI notification/SMS parsers, and CSV/PDF export workers plug into `packages/transaction-engine` and `supabase/functions` without altering core ledger tables.

## 2. Monorepo Folder Structure

```text
money/
├── package.json                    # Root workspace scripts & devDependencies
├── pnpm-workspace.yaml             # Workspace package globs (apps/*, packages/*)
├── turbo.json                      # Turborepo task pipeline (build, lint, typecheck, test)
├── tsconfig.base.json              # Strict shared TypeScript compiler options
├── .env.example                    # Template for public/local environment variables
├── .gitignore
├── README.md
│
├── apps/
│   ├── mobile/                     # Expo (React Native + TypeScript + Expo Router)
│   │   ├── app/                    # File-based routes (tabs, modals, auth)
│   │   ├── src/
│   │   │   ├── db/                 # SQLite schema, migrations, sync outbox
│   │   │   ├── hooks/              # TanStack Query + offline sync hooks
│   │   │   ├── stores/             # Zustand UI/session stores
│   │   │   ├── services/           # Supabase client, auto-detection listeners
│   │   │   └── components/         # Mobile-specific UI components
│   │   ├── app.json
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── web/                        # Next.js (App Router + React + TypeScript + Tailwind)
│       ├── src/
│       │   ├── app/                # Next.js App Router pages & layouts
│       │   ├── components/         # Web UI components
│       │   ├── hooks/              # TanStack Query hooks
│       │   ├── stores/             # Zustand UI stores
│       │   └── lib/                # Supabase browser/server clients, formatting
│       ├── next.config.ts
│       ├── package.json
│       └── tsconfig.json
│
├── packages/
│   ├── shared-types/               # Pure TypeScript types, enums, interfaces, API DTOs
│   ├── validation/                 # Zod schemas (forms, API payloads, env validation)
│   ├── business-logic/             # Pure functions: paise math, balances, budgets, goals, loans, analytics
│   ├── transaction-engine/         # Deduplication fingerprinting, UPI/SMS parser, categorization, sync merge
│   └── ui/                         # Shared design tokens, INR/IST formatters, cross-platform UI contracts
│
├── supabase/
│   ├── config.toml                 # Local Supabase CLI configuration
│   ├── migrations/                 # Ordered SQL migrations (tables, RLS, functions, triggers)
│   ├── seed.sql                    # Optional reference categories (no fake user data)
│   └── functions/                  # Deno Edge Functions (exports, webhooks, future AA integrations)
│
└── docs/                           # Architecture, DB, security, roadmap, setup documentation
```

## 3. Package Dependency Graph

```text
apps/mobile ──┐
              ├──▶ packages/ui
              ├──▶ packages/business-logic ──▶ packages/shared-types
              ├──▶ packages/transaction-engine ──▶ packages/shared-types
              └──▶ packages/validation ──▶ packages/shared-types
apps/web ─────┘

supabase/functions ──▶ (imports shared validation/types or mirrors Deno-compatible modules)
```

- `packages/shared-types` has **zero** runtime dependencies.
- `packages/business-logic` depends only on `packages/shared-types` (pure deterministic TypeScript, 100% unit-testable without DOM or React Native).
- `packages/transaction-engine` depends only on `packages/shared-types` and `packages/business-logic`.
- `packages/validation` depends on `zod` and `packages/shared-types`.

## 4. High-Level System Architecture

```text
┌───────────────────────────┐       ┌───────────────────────────┐
│        apps/mobile        │       │         apps/web          │
│  Expo + RN + Expo Router  │       │  Next.js + Tailwind CSS   │
│  Zustand + TanStack Query │       │  Zustand + TanStack Query │
│  React Hook Form + Zod    │       │  React Hook Form + Zod    │
│  Local SQLite + Outbox    │       │  Supabase SSR/Browser     │
└─────────────┬─────────────┘       └─────────────┬─────────────┘
              │ HTTPS (JWT / Anon Key)            │ HTTPS (JWT / Anon Key)
              └───────────────┬───────────────────┘
                              ▼
┌───────────────────────────────────────────────────────────────┐
│                     Supabase Platform                         │
│  ┌──────────────┐  ┌────────────────────┐  ┌───────────────┐  │
│  │ Supabase Auth│  │ PostgreSQL + RLS   │  │ Edge Functions│  │
│  │ (JWT/OTP)    │  │ (Source of Truth)  │  │ (Exports/Sync)│  │
│  └──────────────┘  └────────────────────┘  └───────────────┘  │
│  ┌──────────────────────────────────────────────────────────┐ │
│  │ Supabase Storage (Receipts, Statements, Exported Files)  │ │
│  └──────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────┘
```

## 5. Key Domain Flows

### 5.1 Transaction Lifecycle & Types
Every financial movement is recorded with an explicit `transaction_type`:
- `income`: Salary, freelance, interest, dividends, gifts received.
- `expense`: Purchases, bills, fees, subscriptions.
- `transfer`: Movement between two user-owned accounts (e.g., Bank A → Physical Cash ATM withdrawal, or Bank A → Bank B via UPI). Implemented as a linked pair or a dual-account transfer record so net worth stays invariant and expense analytics exclude it.
- `refund`: Money returned for a prior expense (optionally linked via `related_transaction_id`). Net expense calculations subtract linked/typed refunds rather than inflating income.
- `debt_lent` / `debt_borrowed` / `debt_repayment`: Tracks money lent to or borrowed from contacts, updating receivable/payable balances without distorting personal income/expense metrics.

### 5.2 Offline-First Sync (Mobile)
1. User creates/edits/voids a transaction on mobile -> written immediately to local SQLite inside a transaction, along with an entry in `sync_outbox`.
2. UI updates optimistically from local SQLite.
3. When network is available, the sync worker flushes `sync_outbox` to Supabase using each record's client-generated UUID and `idempotency_key`.
4. Pull sync fetches delta changes (`updated_at > last_synced_at`) from Supabase and reconciles into SQLite.
5. Conflicts (rare in single-user finance) resolve via server-authoritative `version` / `updated_at` with audit log preservation.

### 5.3 Duplicate Prevention
- **Manual/Offline Retries**: Client generates a UUIDv4/UUIDv7 `id` and `idempotency_key` before submission. PostgreSQL enforces uniqueness on `(user_id, idempotency_key)`.
- **Automatic Detection (SMS/UPI/Bank Import)**: `packages/transaction-engine` computes a deterministic `fingerprint_hash` from `(user_id, account_id, amount_paise, direction, occurred_at_bucket, reference_number_or_merchant)`. Exact matches are rejected/merged; near-matches are flagged for user review.

### 5.4 Timezone & Currency Rules
- All timestamps are stored in UTC (`TIMESTAMPTZ`) in PostgreSQL and ISO-8601 UTC in SQLite.
- All user-facing day/month boundaries (daily summaries, monthly budgets, IST billing cycles) are computed in `Asia/Kolkata` (`+05:30`) using shared helpers in `packages/business-logic`.
- All currency formatting uses Indian numbering (`en-IN`, e.g., `₹1,25,000.50`) converted from integer paise only at the presentation layer.
