# Advanced Reporting & AI Financial Assistant — My Money

## 1. Reporting Engine (`packages/business-logic/src/reporting.ts`)

Generates 10 structured financial reports in `INR` and `Asia/Kolkata` (`IST`) from authenticated user records:
1. Daily report
2. Weekly report
3. Monthly report
4. Yearly report
5. Category report
6. Account statement
7. Cash ledger
8. Income report
9. Expense report
10. Savings report

## 2. Export System (`packages/business-logic/src/export.ts`)

- **CSV**: `exportReportToCsv` (RFC-4180 compliant)
- **Excel**: `exportReportToExcelXml` (SpreadsheetML `.xls` workbook)
- **PDF**: `exportReportToPdfTextBytes` (PDF 1.4 document bytes)

## 3. AI Financial Assistant (`packages/business-logic/src/ai-assistant.ts`)

- **Authenticated Context**: Accepts only the authenticated user's `accounts`, `transactions`, and `upcomingBills` loaded via RLS-protected Supabase queries.
- **Zero Credential Exposure**: Database credentials and `SUPABASE_SERVICE_ROLE_KEY` are never passed to AI prompts or model contexts.
- **Grounded Calculations**: Every number is computed deterministically by `@mymoney/business-logic` functions; the assistant never invents figures, always prints the analysed period (`IST`), explains missing/draft data, and refuses to execute transactions without explicit user confirmation.
