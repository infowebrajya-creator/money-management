# My Money

**By WebRajya** — *Your Money. Your Control. Your Clarity.*

A personal finance management platform built for India (`INR`, `Asia/Kolkata`), unifying bank accounts, physical cash, UPI transactions, transfers, budgets, savings goals, borrowed/lent tracking, analytics, exports, automatic transaction detection, and offline-first mobile usage.

## Core Principles

- **Shared Financial Core**: Mobile (`apps/mobile`) and Web (`apps/web`) share types, Zod validation schemas, integer-paise financial logic, and transaction/deduplication rules via workspace packages.
- **Integer Paise Precision**: All monetary amounts are stored and computed in integer paise (`1 INR = 100 paise`) to eliminate floating-point rounding errors.
- **Strict Data Isolation**: Every user's financial data is isolated via PostgreSQL Row Level Security (RLS). Service-role keys are never exposed to client applications.
- **Accounting Integrity**:
  - Transfers between user-owned accounts do not count as expenses or income.
  - Refunds are explicitly typed and distinguishable from income.
  - Every transaction carries a globally unique identifier (`UUIDv7` / `UUIDv4`) and a deterministic deduplication key.
  - Financial records are auditable (immutable audit trail + non-destructive voiding/reversals).

## Monorepo Structure

```text
money/
├── apps/
│   ├── mobile/                 # React Native + Expo + Expo Router (offline-first SQLite)
│   └── web/                    # Next.js + React + Tailwind CSS
├── packages/
│   ├── shared-types/           # Domain entities, enums, DTOs, API contracts
│   ├── validation/             # Zod schemas shared across forms, APIs, and Edge Functions
│   ├── business-logic/         # Integer-paise math, budgets, goals, loans, analytics
│   ├── transaction-engine/     # Categorization, deduplication, SMS/UPI parsing, sync conflict rules
│   └── ui/                     # Shared design tokens, formatting helpers, cross-platform primitives
├── supabase/
│   ├── migrations/             # PostgreSQL schema, RLS policies, triggers, indexes
│   └── functions/              # Supabase Edge Functions (webhooks, exports, integrations)
└── docs/                       # Architecture, database, security, roadmap, and setup docs
```

## Documentation

| Document | Description |
| --- | --- |
| [Project Architecture](docs/architecture.md) | System architecture, monorepo boundaries, offline sync, and core financial invariants |
| [Technology & Dependency Plan](docs/technology-and-dependencies.md) | Stack versions, workspace tooling, and package dependency strategy |
| [Database Architecture](docs/database-architecture.md) | PostgreSQL + SQLite schemas, integer-paise ledger design, deduplication, and auditability |
| [Security Architecture](docs/security-architecture.md) | Auth, RLS isolation, key management, Edge Function boundaries, and client security |
| [Development Roadmap](docs/roadmap.md) | Phased implementation plan from monorepo bootstrap to production release |
| [Development Setup](docs/development-setup.md) | Local environment prerequisites, Supabase setup, and running apps |

## Current Status

Architecture and planning phase complete. Application packages and features have not yet been scaffolded—see the [Development Roadmap](docs/roadmap.md) for the phased implementation plan.
