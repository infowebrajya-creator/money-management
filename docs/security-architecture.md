# Security Architecture Proposal — My Money

**Product:** My Money (WebRajya)  
**Status:** Proposed Architecture (Pre-Implementation)

## 1. Threat Model & Core Security Principles

Personal financial data is highly sensitive. The security architecture enforces defense-in-depth across client, transport, database, storage, and serverless boundaries:

1. **Zero Trust on Client**: Client apps (`apps/mobile`, `apps/web`) are untrusted environments. All authorization is enforced in PostgreSQL via Row Level Security (RLS) and in Supabase Edge Functions via verified JWTs.
2. **Strict Key Hygiene**:
   - Clients ONLY ever receive `SUPABASE_URL` and `SUPABASE_ANON_KEY` (publishable key).
   - `SUPABASE_SERVICE_ROLE_KEY` is strictly forbidden in `apps/web` browser bundles, `apps/mobile` builds, `NEXT_PUBLIC_*`, and `EXPO_PUBLIC_*` environment variables.
   - Service-role keys may only exist in server-side Edge Function secrets when performing explicitly authorized background/admin tasks (and even then, user-scoped JWT clients are preferred).
3. **Complete Tenant Isolation**: Every user-owned table has a non-null `user_id` column referencing `auth.users(id)` and RLS policies restricting `SELECT`, `INSERT`, `UPDATE`, and `DELETE` to `auth.uid() = user_id`.

## 2. Authentication & Session Management

- **Provider**: Supabase Auth (Email/Password, Phone OTP for India, OAuth where configured).
- **Mobile (`apps/mobile`)**:
  - Refresh tokens stored in encrypted device storage (`expo-secure-store`), never in plain `AsyncStorage` or SQLite.
  - Optional biometric / PIN app-lock gate on resume (configured in mobile settings).
- **Web (`apps/web`)**:
  - `@supabase/ssr` with HTTP-only, `Secure`, `SameSite=Lax` cookies for Next.js App Router SSR and middleware session refresh.
  - Automatic session validation on protected routes.

## 3. PostgreSQL Row Level Security (RLS)

Every table in the `public` schema MUST have `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` (and `FORCE ROW LEVEL SECURITY` where appropriate).

Standard policy pattern for user-owned tables:
- `SELECT`: `auth.uid() = user_id`
- `INSERT`: `auth.uid() = user_id` (via `WITH CHECK`)
- `UPDATE`: `auth.uid() = user_id` (both `USING` and `WITH CHECK` so `user_id` cannot be reassigned)
- `DELETE`: Restricted or disabled on financial ledger tables (prefer `status = 'voided'` soft-voiding to preserve auditability).

For relational tables (e.g., `transaction_splits`, `budget_items`, `debt_repayments`), policies verify ownership both on `user_id` and on the parent foreign key so a user cannot link their child record to another user's parent record.

## 4. Supabase Storage Security

Private buckets only (no public buckets for user financial data):
- `receipts`: Receipt images/PDFs attached to transactions.
- `exports`: Generated CSV/PDF financial reports.

Storage RLS enforces path prefixing:
- Object path format: `{user_id}/{entity_id}/{filename}`
- Policy: `(storage.foldername(name))[1] = auth.uid()::text`
- Access uses short-lived signed URLs (`createSignedUrl`) generated per authenticated request.

## 5. Edge Functions & API Security

- Every Edge Function validates the `Authorization: Bearer <jwt>` header using `supabase.auth.getUser()` before processing.
- Request bodies are validated with strict Zod schemas (`packages/validation`) before any DB write.
- Rate limiting and payload size limits are enforced on export and ingestion endpoints.
- Future bank/UPI webhook endpoints must verify cryptographic signatures (HMAC-SHA256) before enqueuing records.

## 6. Offline SQLite & Device Security

- Local SQLite on mobile stores only the authenticated user's cached financial records.
- On user sign-out, local SQLite financial tables and `sync_outbox` are wiped cleanly so a subsequent user on the same device never sees prior data.
- Sensitive PII (e.g., full bank account numbers) is never stored; only masked last-4 digits (`XXXX1234`) and user-defined nicknames are persisted.

## 7. Input Validation & Auditability

- **Double Validation**: Zod schemas in `packages/validation` validate forms in React Hook Form on the client AND validate payloads in Edge Functions/RPCs on the server.
- **PostgreSQL Constraints**: `CHECK` constraints enforce non-negative amounts where required, valid `transaction_type` enums, and `from_account_id <> to_account_id` on transfers.
- **Immutable Audit Trail**: An `audit_logs` table populated by PostgreSQL `AFTER INSERT OR UPDATE` triggers records `user_id`, `table_name`, `record_id`, `action`, `old_data`, `new_data`, and `occurred_at`. Users can `SELECT` their own audit logs via RLS, but cannot `UPDATE` or `DELETE` them.
