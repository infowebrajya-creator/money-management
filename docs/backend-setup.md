# Backend Setup Instructions — My Money

## 1. Environment Variables

Create `apps/web/.env.local` from [`.env.example`](../.env.example):

```bash
NEXT_PUBLIC_SUPABASE_URL=<your-supabase-url>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-supabase-anon-key>
```

> **Security:** Never place `SUPABASE_SERVICE_ROLE_KEY` in `apps/web`, `apps/mobile`, or any `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` variable.

## 2. Local Supabase Setup (Requires Docker Desktop / OrbStack)

```bash
# 1. Start local Supabase (PostgreSQL, Auth, Storage, Edge Functions)
supabase start

# 2. Apply all version-controlled migrations in supabase/migrations/
supabase db reset

# 3. Inspect local API URL and anon key
supabase status
```

## 3. Deploying to a Hosted Supabase Project

```bash
supabase link --project-ref <your-project-ref>
supabase db push
supabase functions deploy health
supabase functions deploy profile-bootstrap
```

## 4. Running RLS & Isolation Verification Tests

Once `supabase start` is running locally:

```bash
psql "$(supabase status -o env | grep DB_URL | cut -d= -f2-)" -f supabase/tests/rls_isolation_test.sql
```

This verifies:
- Auto-creation of `profiles` and `user_settings` on registration.
- Strict `auth.uid()` row isolation between User A and User B.
- Rejection of cross-user `INSERT`, `UPDATE`, `DELETE`, and `SELECT` attempts.
- Rejection of cross-user `storage.objects` access in `receipts` and `documents`.
