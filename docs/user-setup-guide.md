# My Money — New Account & Production Setup Guide

**Owner:** Aryan Rajput (`aaryanrajputofficial@gmail.com`)  
**Currency / Timezone:** `INR` · `Asia/Kolkata`

1. **Connect Supabase**: Create a project in `ap-south-1` (Mumbai), run `supabase link --project-ref <ref> && supabase db push`, and set `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel and `apps/web/.env.local`.
2. **Create Account**: Register with `aaryanrajputofficial@gmail.com` and verify email.
3. **Add Accounts & Cash**: Add your real bank accounts and Physical Cash Wallet opening balances.
4. **Budgets & Goals**: Set category budgets and savings goals.
5. **Samsung Galaxy S23**: Run `npx expo prebuild --platform android && npx expo run:android`, grant Notification Access, and set Battery to **Unrestricted**.
