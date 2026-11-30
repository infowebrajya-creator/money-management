# Technology and Dependency Plan — My Money

**Product:** My Money (WebRajya)  
**Status:** Proposed Plan (Pre-Implementation)

## 1. Runtime & Monorepo Tooling

| Layer | Choice | Purpose |
| --- | --- | --- |
| Node.js | `24.x` (LTS) | Runtime for tooling, Next.js, and tests |
| Package Manager | `pnpm` (`10.x`) | Fast workspace linking, strict dependency isolation |
| Task Runner | `turborepo` | Cached parallel `build`, `typecheck`, `lint`, and `test` pipelines |
| Language | `TypeScript` (`strict: true`) | End-to-end type safety with `noUncheckedIndexedAccess` |
| Unit Testing | `vitest` | Fast unit tests for `business-logic`, `transaction-engine`, `validation` |
| Linting / Formatting | `eslint` + `prettier` | Consistent code style across `apps/*` and `packages/*` |

## 2. Mobile (`apps/mobile`)

| Category | Package / Technology | Notes |
| --- | --- | --- |
| Framework | `react-native` + `expo` (SDK 53+) | Managed workflow with dev client support for native modules |
| Routing | `expo-router` | Typed file-based navigation |
| Local DB | `expo-sqlite` | Offline-first ledger storage & sync outbox |
| Secure Storage | `expo-secure-store` | Encrypted storage for Supabase auth tokens |
| State (Client) | `zustand` | Ephemeral UI state, filters, offline banner state |
| State (Server/Cache) | `@tanstack/react-query` | Query caching, background refetch, optimistic updates |
| Forms & Validation | `react-hook-form` + `zod` + `@hookform/resolvers` | Shared validation schemas from `packages/validation` |
| Backend SDK | `@supabase/supabase-js` | Auth, PostgREST, Storage signed URLs |

## 3. Web (`apps/web`)

| Category | Package / Technology | Notes |
| --- | --- | --- |
| Framework | `next` (App Router) + `react` | SSR/RSC + interactive client dashboards |
| Styling | `tailwindcss` | Utility-first styling aligned with `packages/ui` tokens |
| Backend SDK | `@supabase/supabase-js` + `@supabase/ssr` | Cookie-based SSR auth & browser queries |
| State (Client) | `zustand` | Sidebar, active account/date-range filters |
| State (Server/Cache) | `@tanstack/react-query` | Client data synchronization & mutations |
| Forms & Validation | `react-hook-form` + `zod` + `@hookform/resolvers` | Identical validation rules to mobile |

## 4. Shared Workspace Packages (`packages/*`)

| Package | Dependencies | Responsibility |
| --- | --- | --- |
| `@mymoney/shared-types` | None | Domain entities, enums, API DTOs, error types |
| `@mymoney/validation` | `zod`, `@mymoney/shared-types` | Input/form/API Zod schemas (paise bounds, VPA regex, dates) |
| `@mymoney/business-logic` | `@mymoney/shared-types` | Paise math, INR formatting, IST date helpers, balance/budget/goal/debt/analytics engines |
| `@mymoney/transaction-engine` | `@mymoney/shared-types`, `@mymoney/business-logic` | Deduplication fingerprinting, UPI/SMS parser, auto-categorizer, sync conflict resolver |
| `@mymoney/ui` | `@mymoney/shared-types` | Design tokens (colors, spacing, typography), currency/date display formatters |

## 5. Backend (`supabase/`)

- **PostgreSQL 15+**: Primary relational ledger with RLS, constraints, indexes, and audit triggers.
- **Supabase Auth**: JWT authentication (Email/Password, Phone OTP).
- **Supabase Storage**: Private `receipts` and `exports` buckets.
- **Supabase Edge Functions (Deno)**:
  - `export-report`: Generates CSV/PDF reports in `Asia/Kolkata` and uploads to private Storage.
  - `ingest-transaction`: Server-side validation & deduplication endpoint for future bank/UPI integrations.

## 6. Dependency Discipline

- No heavy ORMs (e.g., Prisma/Drizzle) on client or Edge Functions—typed Supabase queries + thin SQLite repository keep bundle sizes small and SQL explicit.
- No floating-point currency libraries needed; pure integer-paise arithmetic in `packages/business-logic` is zero-dependency and deterministic.
- All packages must pass `tsc --noEmit` with `strict: true` before any PR/milestone is considered complete.
