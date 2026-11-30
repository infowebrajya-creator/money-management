'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  compareCategorySpending,
  comparePeriods,
  computeAllAccountBalances,
  filterTransactionsByRange,
  getAnnualExpenseSeries,
  getCashFlowAnalysis,
  getCategoryDistribution,
  getDailySpendingSeries,
  getMerchantWiseSpending,
  getMonthlyExpenseSeries,
  getWeeklySpendingSeries,
  resolveDateFilterRange,
  type DateFilterPreset,
  type SeriesPoint,
} from '@mymoney/business-logic';
import { formatCompactINR, formatINR } from '@mymoney/ui';
import { loadDashboardData, type DashboardDataPayload } from '@/lib/supabase/dashboard';
import { Badge, Card, Input } from '../ui/primitives';
import { ExpenseCategoryChart, IncomeExpenseChart } from '../charts/finance-charts';

const PRESETS: { id: DateFilterPreset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last_7_days', label: 'Last 7 days' },
  { id: 'last_30_days', label: 'Last 30 days' },
  { id: 'this_month', label: 'This month' },
  { id: 'previous_month', label: 'Previous month' },
  { id: 'this_year', label: 'This year' },
  { id: 'custom', label: 'Custom range' },
];

function SimpleBarSeries({ title, subtitle, points, metric }: { title: string; subtitle: string; points: SeriesPoint[]; metric: 'expensePaise' | 'savingsPaise' }) {
  const max = Math.max(...points.map((p) => Math.abs(p[metric])), 1);
  return (
    <Card>
      <div className="mb-3">
        <h3 className="text-sm font-bold">{title}</h3>
        <p className="text-xs text-[var(--mm-text-secondary)]">{subtitle}</p>
      </div>
      {points.length === 0 ? (
        <p className="py-8 text-center text-xs text-[var(--mm-text-secondary)]">No posted entries in selected period.</p>
      ) : (
        <div className="space-y-2.5">
          {points.map((p) => {
            const val = p[metric];
            const widthPct = Math.max(6, Math.round((Math.abs(val) / max) * 100));
            return (
              <div key={p.label} className="space-y-1">
                <div className="flex justify-between text-xs tabular-nums">
                  <span className="font-medium text-[var(--mm-text-secondary)]">{p.label}</span>
                  <span className="font-semibold">{formatCompactINR(val)}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--mm-surface-subtle)]">
                  <div
                    className={`h-full rounded-full ${metric === 'savingsPaise' ? (val >= 0 ? 'bg-[#16A36A]' : 'bg-[#E05252]') : 'bg-[#2855E8]'}`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function AnalyticsModule() {
  const [payload, setPayload] = useState<DashboardDataPayload | null>(null);
  const [preset, setPreset] = useState<DateFilterPreset>('this_month');
  const [customFrom, setCustomFrom] = useState('2026-11-01');
  const [customTo, setCustomTo] = useState('2026-11-27');

  useEffect(() => {
    void loadDashboardData().then(setPayload);
  }, []);

  const activeRange = useMemo(
    () => resolveDateFilterRange(preset, new Date('2026-11-27T12:00:00+05:30'), { fromDate: customFrom, toDate: customTo }),
    [preset, customFrom, customTo],
  );

  const filteredTxs = useMemo(
    () => (payload ? filterTransactionsByRange(payload.transactions, activeRange) : []),
    [payload, activeRange],
  );

  if (!payload) {
    return <Card className="h-48 bg-[var(--mm-surface)]"><div /></Card>;
  }

  const daily = getDailySpendingSeries(filteredTxs);
  const weekly = getWeeklySpendingSeries(filteredTxs);
  const monthly = getMonthlyExpenseSeries(payload.transactions);
  const annual = getAnnualExpenseSeries(payload.transactions);
  const categoryDist = getCategoryDistribution(filteredTxs);
  const merchants = getMerchantWiseSpending(filteredTxs);
  const cashFlow = getCashFlowAnalysis(filteredTxs);
  const accountBalances = computeAllAccountBalances(payload.accounts, payload.transactions);

  const refNow = new Date('2026-11-27T12:00:00+05:30');
  const thisMonthRange = resolveDateFilterRange('this_month', refNow);
  const prevMonthRange = resolveDateFilterRange('previous_month', refNow);
  const monthCmp = comparePeriods(payload.transactions, thisMonthRange, prevMonthRange);
  const yearCmp = comparePeriods(
    payload.transactions,
    resolveDateFilterRange('this_year', refNow),
    { fromIso: '2025-01-01T00:00:00+05:30', toIso: '2025-12-31T23:59:59+05:30', label: '2025' },
  );
  const catCmp = compareCategorySpending(payload.transactions, thisMonthRange, prevMonthRange);

  return (
    <div className="space-y-6">
      {/* 8 Date Filters */}
      <Card padding="p-4" className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                preset === p.id
                  ? 'bg-[#101B33] text-white dark:bg-[#2855E8]'
                  : 'bg-[var(--mm-surface-subtle)] text-[var(--mm-text-secondary)]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 max-w-md">
            <Input label="From" type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
            <Input label="To" type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
          </div>
        )}
      </Card>

      {/* Cash Flow Analysis & Comparisons */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <span className="text-xs font-semibold uppercase text-[var(--mm-text-secondary)]">10. Cash Flow Analysis ({activeRange.label})</span>
          <div className="mt-2 space-y-1 text-sm tabular-nums">
            <div className="flex justify-between"><span>Inflows</span><strong className="text-[#16A36A]">{formatINR(cashFlow.inflowPaise, { showDecimals: false })}</strong></div>
            <div className="flex justify-between"><span>Outflows</span><strong className="text-[#E05252]">{formatINR(cashFlow.outflowPaise, { showDecimals: false })}</strong></div>
            <div className="flex justify-between border-t border-[var(--mm-border)] pt-1"><span>Net Cash Flow</span><strong>{formatINR(cashFlow.netCashFlowPaise, { showDecimals: false, showSign: true })}</strong></div>
          </div>
        </Card>

        <Card>
          <span className="text-xs font-semibold uppercase text-[var(--mm-text-secondary)]">Month vs. Previous Month</span>
          <div className="mt-2 tabular-nums text-2xl font-bold">{formatINR(monthCmp.currentExpensePaise, { showDecimals: false })}</div>
          <p className="mt-1 text-xs text-[var(--mm-text-secondary)]">
            Prev: {formatINR(monthCmp.previousExpensePaise, { showDecimals: false })} ({monthCmp.expenseDeltaPct >= 0 ? '+' : ''}{monthCmp.expenseDeltaPct}%)
          </p>
        </Card>

        <Card>
          <span className="text-xs font-semibold uppercase text-[var(--mm-text-secondary)]">Year vs. Previous Year</span>
          <div className="mt-2 tabular-nums text-2xl font-bold">{formatINR(yearCmp.currentExpensePaise, { showDecimals: false })}</div>
          <p className="mt-1 text-xs text-[var(--mm-text-secondary)]">
            Prev Year: {formatINR(yearCmp.previousExpensePaise, { showDecimals: false })} ({yearCmp.expenseDeltaPct >= 0 ? '+' : ''}{yearCmp.expenseDeltaPct}%)
          </p>
        </Card>
      </div>

      {/* Graphs 1-4: Daily, Weekly, Monthly, Annual */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SimpleBarSeries title="1. Daily Spending Graph" subtitle={activeRange.label} points={daily} metric="expensePaise" />
        <SimpleBarSeries title="2. Weekly Spending Graph" subtitle={activeRange.label} points={weekly} metric="expensePaise" />
        <SimpleBarSeries title="3. Monthly Expense Graph" subtitle="All months (IST)" points={monthly} metric="expensePaise" />
        <SimpleBarSeries title="4. Annual Expense Graph" subtitle="Year-over-year" points={annual} metric="expensePaise" />
      </div>

      {/* Graphs 5-7: Category Distribution, Income vs Expense, Monthly Savings Trends */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="mb-4 text-sm font-bold">5. Category Distribution ({activeRange.label})</h3>
          <ExpenseCategoryChart slices={categoryDist.map((c) => ({ name: c.categoryName, amountPaise: c.amountPaise, color: c.color }))} />
        </Card>
        <Card>
          <h3 className="mb-4 text-sm font-bold">6. Income vs. Expense</h3>
          <IncomeExpenseChart data={monthly.map((m) => ({ month: m.label, incomePaise: m.incomePaise, expensePaise: m.expensePaise }))} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <SimpleBarSeries title="7. Monthly Savings Trends" subtitle="Income minus net expenses" points={monthly} metric="savingsPaise" />

        {/* 8. Account-wise Balances */}
        <Card>
          <h3 className="mb-3 text-sm font-bold">8. Account-wise Balances</h3>
          <div className="space-y-2.5">
            {accountBalances.map((acc) => (
              <div key={acc.id} className="flex items-center justify-between text-sm">
                <span className="text-[var(--mm-text-secondary)]">{acc.name}</span>
                <span className="tabular-nums font-bold">{formatINR(acc.balancePaise, { showDecimals: false })}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* 9. Merchant-wise Spending */}
        <Card>
          <h3 className="mb-3 text-sm font-bold">9. Merchant-wise Spending</h3>
          <div className="space-y-2.5">
            {merchants.slice(0, 6).map((m) => (
              <div key={m.merchant} className="flex items-center justify-between text-sm">
                <span className="truncate pr-2">{m.merchant} <Badge tone="neutral">{m.txCount}</Badge></span>
                <span className="tabular-nums font-bold">{formatINR(m.amountPaise, { showDecimals: false })}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Category Period Comparison */}
      <Card>
        <h3 className="mb-3 text-sm font-bold">Category Spending vs. Previous Period</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {catCmp.map((c) => (
            <div key={c.categoryName} className="rounded-xl bg-[var(--mm-surface-subtle)] p-3 text-xs">
              <div className="font-semibold">{c.categoryName}</div>
              <div className="mt-1 tabular-nums text-sm font-bold">{formatINR(c.currentPaise, { showDecimals: false })}</div>
              <div className="text-[var(--mm-text-secondary)]">Prev: {formatINR(c.previousPaise, { showDecimals: false })}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
