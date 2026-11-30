import { describe, expect, it } from 'vitest';
import type { Category } from '@mymoney/shared-types';
import { createTransactionValidator } from '../src/transaction';

const categories: Category[] = [
  { id: 'cat-food', name: 'Food', kind: 'expense', color: '#2855E8', icon: 'utensils' },
  { id: 'cat-salary', name: 'Salary', kind: 'income', color: '#16A36A', icon: 'briefcase' },
];

const validator = createTransactionValidator({
  ownedAccountIds: ['acc-hdfc', 'acc-cash'],
  validCategories: categories,
});

describe('Transaction Zod validation', () => {
  it('accepts a valid expense payload', () => {
    const res = validator.safeParse({
      transactionType: 'expense',
      amountPaise: 45_000,
      currencyCode: 'INR',
      accountId: 'acc-hdfc',
      categoryId: 'cat-food',
      paymentMethod: 'upi',
      merchantOrCounterparty: 'Blue Tokai',
      occurredAt: '2026-11-27T10:00:00+05:30',
      status: 'posted',
    });
    expect(res.success).toBe(true);
  });

  it('rejects zero or negative amounts and non-INR currencies', () => {
    const res = validator.safeParse({
      transactionType: 'expense',
      amountPaise: 0,
      currencyCode: 'USD',
      accountId: 'acc-hdfc',
      categoryId: 'cat-food',
      paymentMethod: 'upi',
      merchantOrCounterparty: 'Test',
      occurredAt: '2026-11-27T10:00:00+05:30',
    });
    expect(res.success).toBe(false);
  });

  it('rejects accounts not belonging to the authenticated user', () => {
    const res = validator.safeParse({
      transactionType: 'income',
      amountPaise: 100_000,
      currencyCode: 'INR',
      accountId: 'acc-stranger',
      categoryId: 'cat-salary',
      paymentMethod: 'bank_transfer',
      merchantOrCounterparty: 'Employer',
      occurredAt: '2026-11-27T10:00:00+05:30',
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues.some((i) => i.path[0] === 'accountId')).toBe(true);
    }
  });

  it('rejects mismatched category kind and invalid dates', () => {
    const res = validator.safeParse({
      transactionType: 'expense',
      amountPaise: 50_000,
      currencyCode: 'INR',
      accountId: 'acc-hdfc',
      categoryId: 'cat-salary', // income category used on expense
      paymentMethod: 'upi',
      merchantOrCounterparty: 'Test',
      occurredAt: 'not-a-date',
    });
    expect(res.success).toBe(false);
  });
});
