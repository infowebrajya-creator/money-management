# Mobile App (`apps/mobile`) — Samsung Galaxy S23 (Android)

Android-focused mobile application consuming `@mymoney/ui`, `@mymoney/shared-types`, and `@mymoney/transaction-engine`.

## Supported Payment Apps

- **PhonePe** (`com.phonepe.app`)
- **Google Pay** (`com.google.android.apps.nbu.paisa.user`)
- **Indian Bank Alert Notifications** (HDFC, ICICI, SBI, Axis)

## Bottom Tab Navigation

- **Home** — Total balance, bank vs. cash balances, monthly summary, budget utilisation, recent transactions
- **Transactions** — Searchable ledger with Expense, Income, Transfer, and Refund filters
- **Add** — Quick-entry sheet for Expense, Income, and Self-Transfer
- **Analytics** — Category spending and 6-month income vs. expense comparison
- **Profile** — User profile, linked accounts, dark/light theme, and security settings

## Installing & Testing on Your Samsung Galaxy S23

> **Note:** Expo Go does not support `NotificationListenerService`. Build a native Android dev client:

```bash
# 1. Generate native Android project with MyMoneyNotificationService
npx expo prebuild --platform android

# 2. Connect your Samsung Galaxy S23 (USB Debugging enabled) and install
npx expo run:android
```

### One-Time Samsung S23 One UI Settings
1. **Notification Access**: `Settings → Apps → Special access → Notification access → My Money (On)`
2. **Prevent One UI Sleep**: `Settings → Apps → My Money → Battery → Unrestricted`
3. Make a small test UPI payment on **PhonePe** and **Google Pay** to verify pending detection and Bank duplicate warnings.
