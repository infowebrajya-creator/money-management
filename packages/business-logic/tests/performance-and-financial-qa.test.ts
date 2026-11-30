import { describe, expect, it } from 'vitest';
import type { Account, Budget, Transaction } from '@mymoney/shared-types';
import {
  computeAllAccountBalances,
  computeDashboardKPIs,
  filterTransactions,
  getCategoryDistribution,
  paginateTransactions,
} from '../src/index';

describe('Financial Integrity & Large-History Performance QA (10,000+ transactions)', () => {
  it('avoids paise rounding errors across 1,000 fractional-rupee transactions', () => {
    const accounts: Account[] = [
      { id: 'acc-1', name: 'Bank', accountType: 'savings', openingBalancePaise: 10_000_000, balancePaise: 0 },
    ];
    // ₹19.99 = 1999 paise x 1,000 = 1,999,000 paise (in float JS: 19.99 * 1000 can drift if summed carelessly)
    const txs: Transaction[] = Array.from({ length: 1_000 }, (_, i) => ({
      id: `tx-${i}`,
      accountId: 'acc-1',
      categoryName: 'Food',
      transactionType: 'expense',
      amountPaise: 1999,
      paymentMethod: 'upi',
      merchantOrCounterparty: 'Merchant',
      occurredAt: '2026-11-15T10:00:00+05:30',
      status: 'posted',
      source: 'manual',
    }));

    const updated = computeAllAccountBalances(accounts, txs);
    expect(updated[0]?.balancePaise).toBe(10_000_000 - 1_999_000);
  });

  it('processes, filters, paginates, and aggregates 10,000 transactions within performance budget (< 250ms)', () => {
    const accounts: Account[] = [
      { id: 'acc-1', name: 'HDFC', accountType: 'savings', openingBalancePaise: 50_000_000, balancePaise: 0 },
      { id: 'acc-2', name: 'Cash', accountType: 'cash_wallet', openingBalancePaise: 500_000, balancePaise: 0 },
    ];
    const budgets: Budget[] = [
      { id: 'b1', categoryName: 'Food', color: '#2855E8', limitPaise: 5_000_000, spentPaise: 0, alertThresholdPct: 80, periodLabel: 'Nov 2026' },
    ];

    const txs: Transaction[] = Array.from({ length: 10_000 }, (_, i) => ({
      id: `perf-${i}`,
      accountId: i % 2 === 0 ? 'acc-1' : 'acc-2',
      categoryName: i % 3 === 0 ? 'Food' : 'Shopping',
      transactionType: i % 10 === 0 ? 'income' : 'expense',
      amountPaise: 12_550,
      paymentMethod: 'upi',
      merchantOrCounterparty: `Merchant ${i % 50}`,
      occurredAt: '2026-11-20T10:00:00+05:30',
      status: 'posted',
      source: 'manual',
    }));

    const start = performance.now();
    const kpis = computeDashboardKPIs(accounts, txs, budgets, new Date('2026-11-27T12:00:00+05:30'));
    const filtered = filterTransactions(txs, { search: 'Merchant 1' });
    const page1 = paginateTransactions(filtered, 1, 25);
    const dist = getCategoryDistribution(txs);
    const elapsedMs = performance.now() - start;

    expect(kpis.totalBalancePaise).toBeDefined();
    expect(page1.items).toHaveLength(25);
    expect(dist.length).toBe(2);
    expect(elapsedMs).toBeLessThan(250);
  });
});
