import { describe, expect, it } from 'vitest';
import type { Transaction } from '@mymoney/shared-types';
import {
  canDeleteTransaction,
  canEditTransaction,
  canReverseTransaction,
  computeIncomeExpenseSummary,
  filterTransactions,
} from '../src/transactions';

const sample: Transaction[] = [
  {
    id: 't1',
    accountId: 'acc-1',
    categoryId: 'cat-food',
    categoryName: 'Food',
    transactionType: 'expense',
    amountPaise: 50_000, // ₹500
    paymentMethod: 'upi',
    merchantOrCounterparty: 'Sagar Ratna',
    occurredAt: '2026-11-20T10:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 't2',
    accountId: 'acc-1',
    categoryId: 'cat-salary',
    categoryName: 'Salary',
    transactionType: 'income',
    amountPaise: 10_000_000, // ₹1,00,000
    paymentMethod: 'bank_transfer',
    merchantOrCounterparty: 'WebRajya',
    occurredAt: '2026-11-01T10:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 't3',
    accountId: 'acc-1',
    toAccountId: 'acc-cash',
    categoryName: 'Self Transfer',
    transactionType: 'transfer',
    amountPaise: 500_000, // ₹5,000 (excluded from income/expense)
    paymentMethod: 'cash',
    merchantOrCounterparty: 'ATM',
    occurredAt: '2026-11-15T10:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 't4',
    accountId: 'acc-1',
    categoryId: 'cat-refunds',
    categoryName: 'Refunds',
    transactionType: 'refund',
    amountPaise: 10_000, // ₹100 refund (distinct from income)
    paymentMethod: 'upi',
    merchantOrCounterparty: 'Amazon Refund',
    occurredAt: '2026-11-22T10:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 't5',
    accountId: 'acc-1',
    categoryId: 'cat-food',
    categoryName: 'Food',
    transactionType: 'expense',
    amountPaise: 25_000,
    paymentMethod: 'cash',
    merchantOrCounterparty: 'Draft Tea',
    occurredAt: '2026-11-26T10:00:00+05:30',
    status: 'draft',
    source: 'manual',
  },
];

describe('Transaction filtering, lifecycle, and accounting rules', () => {
  it('excludes transfers from income/expenses and separates refunds from income', () => {
    const summary = computeIncomeExpenseSummary(sample);
    expect(summary.incomePaise).toBe(10_000_000);
    expect(summary.grossExpensePaise).toBe(50_000);
    expect(summary.refundPaise).toBe(10_000);
    expect(summary.netExpensePaise).toBe(40_000);
  });

  it('filters by search, category, date range, and amount range', () => {
    expect(filterTransactions(sample, { search: 'sagar' })).toHaveLength(1);
    expect(filterTransactions(sample, { categoryId: 'cat-food' })).toHaveLength(2);
    expect(filterTransactions(sample, { dateFrom: '2026-11-18', dateTo: '2026-11-23' })).toHaveLength(2);
    expect(filterTransactions(sample, { minAmountPaise: 40_000, maxAmountPaise: 600_000 })).toHaveLength(2);
  });

  it('enforces draft vs posted edit/delete/reverse permissions', () => {
    const posted = sample[0]!;
    const draft = sample[4]!;

    expect(canEditTransaction(draft)).toBe(true);
    expect(canDeleteTransaction(draft)).toBe(true);
    expect(canReverseTransaction(draft)).toBe(false);

    expect(canEditTransaction(posted)).toBe(false);
    expect(canDeleteTransaction(posted)).toBe(false);
    expect(canReverseTransaction(posted)).toBe(true);
  });
});
