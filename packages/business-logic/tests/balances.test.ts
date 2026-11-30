import { describe, expect, it } from 'vitest';
import type { Account, Transaction } from '@mymoney/shared-types';
import {
  computeAccountBalancePaise,
  computeAllAccountBalances,
  computeCashLedgerSummary,
  computeReconciliationDeltaPaise,
  computeTotalBalancePaise,
} from '../src/balances';

const baseAccounts: Account[] = [
  {
    id: 'acc-bank',
    name: 'HDFC Savings',
    accountType: 'savings',
    openingBalancePaise: 10_000_000, // ₹1,00,000.00
    balancePaise: 10_000_000,
  },
  {
    id: 'acc-cash',
    name: 'Cash Wallet',
    accountType: 'cash_wallet',
    openingBalancePaise: 200_000, // ₹2,000.00
    balancePaise: 200_000,
  },
];

describe('Transaction-based balance engine', () => {
  it('keeps total financial balance unchanged when withdrawing ₹5,000 from bank to cash', () => {
    const withdrawalTx: Transaction = {
      id: 'tx-atm-1',
      accountId: 'acc-bank',
      toAccountId: 'acc-cash',
      categoryName: 'Self Transfer',
      transactionType: 'transfer',
      amountPaise: 500_000, // ₹5,000.00
      paymentMethod: 'cash',
      merchantOrCounterparty: 'ATM Withdrawal',
      occurredAt: '2026-11-27T01:00:00+05:30',
      status: 'posted',
      source: 'manual',
    };

    const initialTotal = computeTotalBalancePaise(baseAccounts);
    expect(initialTotal).toBe(10_200_000); // ₹1,02,000.00

    const updated = computeAllAccountBalances(baseAccounts, [withdrawalTx]);
    const bank = updated.find((a) => a.id === 'acc-bank')!;
    const cash = updated.find((a) => a.id === 'acc-cash')!;

    expect(bank.balancePaise).toBe(9_500_000); // -₹5,000
    expect(cash.balancePaise).toBe(700_000);   // +₹5,000
    expect(computeTotalBalancePaise(updated)).toBe(initialTotal);
  });

  it('excludes voided transactions from account balance', () => {
    const txs: Transaction[] = [
      {
        id: 'tx-1',
        accountId: 'acc-bank',
        categoryName: 'Salary',
        transactionType: 'income',
        amountPaise: 500_000,
        paymentMethod: 'bank_transfer',
        merchantOrCounterparty: 'Employer',
        occurredAt: '2026-11-27T01:00:00+05:30',
        status: 'voided',
        source: 'manual',
      },
    ];

    expect(computeAccountBalancePaise(10_000_000, 'acc-bank', txs)).toBe(10_000_000);
  });

  it('computes cash ledger summary across withdrawals, expenses, deposits, and adjustments', () => {
    const txs: Transaction[] = [
      {
        id: 'tx-w1',
        accountId: 'acc-bank',
        toAccountId: 'acc-cash',
        categoryName: 'Self Transfer',
        transactionType: 'transfer',
        amountPaise: 500_000, // +₹5,000 withdrawal
        paymentMethod: 'cash',
        merchantOrCounterparty: 'ATM',
        occurredAt: '2026-11-27T01:00:00+05:30',
        status: 'posted',
        source: 'manual',
      },
      {
        id: 'tx-e1',
        accountId: 'acc-cash',
        categoryName: 'Food & Dining',
        transactionType: 'expense',
        amountPaise: 45_000, // -₹450 cash expense
        paymentMethod: 'cash',
        merchantOrCounterparty: 'Cafe',
        occurredAt: '2026-11-27T02:00:00+05:30',
        status: 'posted',
        source: 'manual',
      },
      {
        id: 'tx-d1',
        accountId: 'acc-cash',
        toAccountId: 'acc-bank',
        categoryName: 'Self Transfer',
        transactionType: 'transfer',
        amountPaise: 100_000, // -₹1,000 cash deposit to bank
        paymentMethod: 'cash',
        merchantOrCounterparty: 'Cash Deposit',
        occurredAt: '2026-11-27T03:00:00+05:30',
        status: 'posted',
        source: 'manual',
      },
      {
        id: 'tx-adj',
        accountId: 'acc-cash',
        categoryName: 'Cash Shortage (-)',
        transactionType: 'adjustment',
        amountPaise: 5_000, // -₹50 shortage
        paymentMethod: 'cash',
        merchantOrCounterparty: 'Daily Reconciliation',
        occurredAt: '2026-11-27T04:00:00+05:30',
        status: 'posted',
        source: 'manual',
      },
    ];

    const summary = computeCashLedgerSummary(baseAccounts[1]!, txs);
    expect(summary.openingCashPaise).toBe(200_000);
    expect(summary.cashWithdrawalsInPaise).toBe(500_000);
    expect(summary.cashExpensesPaise).toBe(45_000);
    expect(summary.cashDepositsOutPaise).toBe(100_000);
    expect(summary.cashAdjustmentsNetPaise).toBe(-5_000);
    expect(summary.currentCashPaise).toBe(550_000); // 2000 + 5000 - 450 - 1000 - 50 = ₹5,500
  });

  it('computes reconciliation surplus and shortage deltas accurately', () => {
    expect(computeReconciliationDeltaPaise(500_000, 520_000)).toEqual({
      deltaPaise: 20_000,
      direction: 'surplus',
    });
    expect(computeReconciliationDeltaPaise(500_000, 485_000)).toEqual({
      deltaPaise: -15_000,
      direction: 'shortage',
    });
    expect(computeReconciliationDeltaPaise(500_000, 500_000)).toEqual({
      deltaPaise: 0,
      direction: 'matched',
    });
  });
});
