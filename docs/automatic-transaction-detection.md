# Automatic Transaction Detection Architecture — My Money

**Status:** Core parser, confidence matcher, CSV statement importer, and UX workflow implemented & unit-tested. Native Android `NotificationListenerService` requires testing on a real supported Android device before claiming device-level readiness.

## 1. Technical & Policy Restrictions

- **No Unrestricted App Scraping**: My Money never assumes unrestricted access to PhonePe, Google Pay, or Paytm transaction histories and never uses unofficial or reverse-engineered APIs.
- **Zero Sensitive Auth Storage**: Notifications containing `OTP`, `UPI PIN`, `MPIN`, `CVV`, or `password` are dropped immediately in memory before parsing or persistence.
- **Google Play Policy Compliance**:
  - Primary detection uses Android `NotificationListenerService` with explicit user consent and transparent permission explanations.
  - SMS detection is disabled by default and restricted to jurisdictions/builds where Google Play `READ_SMS` policy explicitly permits it.

## 2. Six Supported Integration Methods

1. **Android Notification Listener (Opt-in)**: Listens only to user-enabled payment/bank packages; creates **pending** suggestions in the Detected Transaction Inbox.
2. **Bank SMS Detection (Policy-Permitted Only)**: Optional fallback where permitted.
3. **CSV & Excel Statement Import**: Parses exported bank statements (`importBankStatementCsv`), converts amounts to integer paise, and runs duplicate detection.
4. **PDF Bank Statement Import**: Extracts structured text rows into the same statement import pipeline.
5. **Future Account Aggregator (AA)**: Plugs into `supabase/functions/` via RBI-licensed AA partners (Setu / Finvu) with explicit user consent artifacts.
6. **Manual Entry**: Always available as the baseline fallback.

## 3. Confidence-Based Duplicate Matching

When both a UPI app notification (e.g. PhonePe) and a Bank notification arrive for the same ₹500 payment:
- `matchDetectedTransaction()` scores UTR/Reference match (+60), Amount & Direction (+30), Timestamp proximity (+20 within 5 min), and Merchant similarity (+10).
- Matches `>= 60` are flagged with a **Duplicate Warning** in the inbox so two expenses are never recorded.
