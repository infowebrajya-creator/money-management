import { describe, expect, it } from 'vitest';
import type { Account, Transaction } from '@mymoney/shared-types';
import {
  answerFinancialQuery,
  exportReportToCsv,
  exportReportToExcelXml,
  exportReportToPdfTextBytes,
  generateReport,
  type ReportType,
} from '../src/index';

const NOW = new Date('2026-11-27T12:00:00+05:30');

const accounts: Account[] = [
  { id: 'acc-hdfc', name: 'HDFC Savings', accountType: 'savings', openingBalancePaise: 1_000_000, balancePaise: 0 },
  { id: 'acc-cash', name: 'Cash Wallet', accountType: 'cash_wallet', openingBalancePaise: 200_000, balancePaise: 0 },
];

const txs: Transaction[] = [
  {
    id: 'tx-1',
    accountId: 'acc-hdfc',
    categoryId: 'cat-petrol',
    categoryName: 'Petrol',
    transactionType: 'expense',
    amountPaise: 150_000, // ₹1,500
    paymentMethod: 'upi',
    merchantOrCounterparty: 'IndianOil',
    occurredAt: '2026-11-20T10:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 'tx-2',
    accountId: 'acc-hdfc',
    categoryId: 'cat-food',
    categoryName: 'Food',
    transactionType: 'expense',
    amountPaise: 300_000, // ₹3,000
    paymentMethod: 'upi',
    merchantOrCounterparty: 'Swiggy',
    occurredAt: '2026-11-22T10:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 'tx-3',
    accountId: 'acc-hdfc',
    categoryId: 'cat-salary',
    categoryName: 'Salary',
    transactionType: 'income',
    amountPaise: 2_000_000, // ₹20,000
    paymentMethod: 'bank_transfer',
    merchantOrCounterparty: 'WebRajya',
    occurredAt: '2026-11-01T10:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 'tx-4',
    accountId: 'acc-hdfc',
    categoryId: 'cat-food',
    categoryName: 'Food',
    transactionType: 'expense',
    amountPaise: 100_000,
    paymentMethod: 'upi',
    merchantOrCounterparty: 'Zomato',
    occurredAt: '2026-10-15T10:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
];

const upcomingBills = [
  { id: 'b1', title: 'Airtel Fiber', categoryName: 'Internet', amountPaise: 117_900, dueDate: '2026-12-01', accountName: 'HDFC Savings' },
];

describe('Reporting Engine, Exports & AI Financial Assistant', () => {
  it('generates all 10 report types and exports CSV, Excel XML, and PDF bytes', () => {
    const types: ReportType[] = [
      'daily', 'weekly', 'monthly', 'yearly', 'category',
      'account_statement', 'cash_ledger', 'income', 'expense', 'savings',
    ];

    for (const type of types) {
      const report = generateReport(type, { accounts, transactions: txs, accountId: 'acc-hdfc' });
      expect(report.columns.length).toBeGreaterThan(0);

      const csv = exportReportToCsv(report);
      expect(csv.length).toBeGreaterThan(10);

      const xls = exportReportToExcelXml(report);
      expect(xls).toContain('<Workbook');

      const pdfBytes = exportReportToPdfTextBytes(report);
      const header = new TextDecoder().decode(pdfBytes.slice(0, 8));
      expect(header).toBe('%PDF-1.4');
    }
  });

  it('answers all 7 financial questions accurately using database-backed calculations', () => {
    const ctx = { authenticatedUserId: 'user-1', accounts, transactions: txs, upcomingBills, now: NOW };

    const q1 = answerFinancialQuery('How much did I spend this month?', ctx);
    expect(q1.answer).toContain('4,500.00');
    expect(q1.analysedPeriod).toContain('2026-11');

    const q2 = answerFinancialQuery('How much did I spend on petrol?', ctx);
    expect(q2.answer).toContain('1,500.00');

    const q3 = answerFinancialQuery('What is my current cash balance?', ctx);
    expect(q3.answer).toContain('2,000.00');

    const q4 = answerFinancialQuery('Which category has the highest expenses?', ctx);
    expect(q4.answer).toContain('Food');

    const q5 = answerFinancialQuery('Compare my last three months.', ctx);
    expect(q5.answer).toContain('2026-10');
    expect(q5.answer).toContain('2026-11');

    const q6 = answerFinancialQuery('How much did I save this year?', ctx);
    expect(q6.answer).toContain('14,500.00'); // 20,000 income - 5,500 expenses

    const q7 = answerFinancialQuery('What are my upcoming recurring payments?', ctx);
    expect(q7.answer).toContain('Airtel Fiber');
  });

  it('refuses unauthenticated access and never executes transactions without confirmation', () => {
    const unauth = answerFinancialQuery('What is my cash balance?', {
      authenticatedUserId: '',
      accounts,
      transactions: txs,
      upcomingBills,
      now: NOW,
    });
    expect(unauth.answer).toContain('Authentication is required');

    const action = answerFinancialQuery('Pay ₹500 to Swiggy now', {
      authenticatedUserId: 'user-1',
      accounts,
      transactions: txs,
      upcomingBills,
      now: NOW,
    });
    expect(action.requiresConfirmation).toBe(true);
    expect(action.executedTransaction).toBe(false);
  });
});
