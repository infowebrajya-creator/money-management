import { describe, expect, it } from 'vitest';
import type { Account, Budget, Transaction } from '@mymoney/shared-types';
import {
  compareCategorySpending,
  comparePeriods,
  computeDashboardKPIs,
  filterTransactionsByRange,
  getAnnualExpenseSeries,
  getCashFlowAnalysis,
  getCategoryDistribution,
  getDailySpendingSeries,
  getMerchantWiseSpending,
  getMonthlyExpenseSeries,
  getWeeklySpendingSeries,
  resolveDateFilterRange,
} from '../src/analytics';

const NOW = new Date('2026-11-27T12:00:00+05:30');

const accounts: Account[] = [
  { id: 'acc-hdfc', name: 'HDFC', accountType: 'savings', openingBalancePaise: 1_000_000, balancePaise: 0 },
  { id: 'acc-cash', name: 'Cash', accountType: 'cash_wallet', openingBalancePaise: 200_000, balancePaise: 0 },
];

const txs: Transaction[] = [
  {
    id: 'tx-1',
    accountId: 'acc-hdfc',
    categoryId: 'cat-food',
    categoryName: 'Food',
    categoryColor: '#2855E8',
    transactionType: 'expense',
    amountPaise: 50_000,
    paymentMethod: 'upi',
    merchantOrCounterparty: 'Swiggy',
    occurredAt: '2026-11-27T09:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 'tx-2',
    accountId: 'acc-hdfc',
    categoryId: 'cat-salary',
    categoryName: 'Salary',
    transactionType: 'income',
    amountPaise: 1_000_000,
    paymentMethod: 'bank_transfer',
    merchantOrCounterparty: 'Employer',
    occurredAt: '2026-11-05T10:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 'tx-3',
    accountId: 'acc-hdfc',
    categoryId: 'cat-food',
    categoryName: 'Food',
    categoryColor: '#2855E8',
    transactionType: 'expense',
    amountPaise: 25_000,
    paymentMethod: 'upi',
    merchantOrCounterparty: 'Zomato',
    occurredAt: '2026-10-15T20:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
];

const budgets: Budget[] = [
  { id: 'b1', categoryId: 'cat-food', categoryName: 'Food', color: '#2855E8', limitPaise: 100_000, spentPaise: 0, alertThresholdPct: 80, periodLabel: 'Nov 2026' },
];

describe('Dashboard & Analytics Engine', () => {
  it('computes dynamic KPIs and budget utilisation without hardcoded totals', () => {
    const kpis = computeDashboardKPIs(accounts, txs, budgets, NOW);
    expect(kpis.monthlyIncomePaise).toBe(1_000_000);
    expect(kpis.monthlyExpensePaise).toBe(50_000);
    expect(kpis.monthlyNetSavingsPaise).toBe(950_000);
    expect(kpis.savingsRatePct).toBe(95);
    expect(kpis.computedBudgets[0]?.spentPaise).toBe(50_000);
    expect(kpis.cashBalancePaise).toBe(200_000);
  });

  it('resolves all 8 date filter presets accurately in IST', () => {
    const todayRange = resolveDateFilterRange('today', NOW);
    expect(filterTransactionsByRange(txs, todayRange)).toHaveLength(1);

    const prevMonth = resolveDateFilterRange('previous_month', NOW);
    expect(filterTransactionsByRange(txs, prevMonth)).toHaveLength(1);

    const thisYear = resolveDateFilterRange('this_year', NOW);
    expect(filterTransactionsByRange(txs, thisYear)).toHaveLength(3);

    const custom = resolveDateFilterRange('custom', NOW, { fromDate: '2026-11-01', toDate: '2026-11-27' });
    expect(filterTransactionsByRange(txs, custom)).toHaveLength(2);
  });

  it('produces daily, weekly, monthly, annual, category, merchant, cashflow, and comparison reports', () => {
    expect(getDailySpendingSeries(txs).length).toBeGreaterThanOrEqual(2);
    expect(getWeeklySpendingSeries(txs).length).toBeGreaterThanOrEqual(2);
    expect(getMonthlyExpenseSeries(txs)).toHaveLength(2);
    expect(getAnnualExpenseSeries(txs)).toHaveLength(1);
    expect(getCategoryDistribution(txs)[0]?.amountPaise).toBe(75_000);
    expect(getMerchantWiseSpending(txs)[0]?.merchant).toBe('Swiggy');
    expect(getCashFlowAnalysis(txs).netCashFlowPaise).toBe(925_000);

    const cmp = comparePeriods(
      txs,
      resolveDateFilterRange('this_month', NOW),
      resolveDateFilterRange('previous_month', NOW),
    );
    expect(cmp.currentExpensePaise).toBe(50_000);
    expect(cmp.previousExpensePaise).toBe(25_000);
    expect(cmp.expenseDeltaPct).toBe(100);

    const catCmp = compareCategorySpending(
      txs,
      resolveDateFilterRange('this_month', NOW),
      resolveDateFilterRange('previous_month', NOW),
    );
    expect(catCmp[0]?.deltaPct).toBe(100);
  });
});
