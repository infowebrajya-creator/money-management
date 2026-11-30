# Development Setup Instructions — My Money

**Product:** My Money (WebRajya)  
**Status:** Pre-Implementation Guide (for when Phase 0 scaffolding begins)

## 1. Prerequisites

Ensure the following tools are installed on your development machine:

- **Node.js**: `v24.x` (verified: `v24.14.1`)
- **pnpm**: `v10.x` (verified: `v10.33.2`)
- **Git**: `v2.x` (verified: `v2.54.0`)
- **Supabase CLI**: `v2.x` (verified: `v2.117.0`)
- **Docker Desktop** (or OrbStack/Colima): Required by `supabase start` for local PostgreSQL, Auth, Storage, and Edge Functions.
- **Mobile Tooling** (for `apps/mobile`):
  - Xcode (macOS, for iOS Simulator)
  - Android Studio / Android SDK (for Android Emulator)
  - Watchman (recommended on macOS: `brew install watchman`)

## 2. Environment Variables

Once Phase 0 is scaffolded, copy `.env.example` to `.env.local` in `apps/web` and `.env` in `apps/mobile`:

### Web (`apps/web/.env.local`)
```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<local-anon-key-from-supabase-status>
```

### Mobile (`apps/mobile/.env`)
```bash
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_ANON_KEY=<local-anon-key-from-supabase-status>
```

> **Security Rule:** Never place `SUPABASE_SERVICE_ROLE_KEY` in `apps/web` or `apps/mobile` environment files.

## 3. Local Backend Startup (Supabase)

Once `supabase/config.toml` and `supabase/migrations/` are created in Phase 1:

```bash
# Start local Supabase stack (PostgreSQL, Auth, Storage, Studio)
supabase start

# Apply database migrations
supabase db reset

# View local URLs and anon key
supabase status
```

## 4. Workspace Commands (Planned for Phase 0+)

```bash
# Install all monorepo dependencies
pnpm install

# Run unit tests across shared packages
pnpm test

# Typecheck all apps and packages
pnpm typecheck

# Start Web app (Next.js)
pnpm --filter @mymoney/web dev

# Start Mobile app (Expo)
pnpm --filter @mymoney/mobile start
```
