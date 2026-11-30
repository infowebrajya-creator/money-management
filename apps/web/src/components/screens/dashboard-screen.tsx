'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  computeDashboardKPIs,
  getCategoryDistribution,
  getMonthlyExpenseSeries,
} from '@mymoney/business-logic';
import { formatINR, formatISTDate } from '@mymoney/ui';
import { loadDashboardData, type DashboardDataPayload } from '@/lib/supabase/dashboard';
import { AmountDisplay, Badge, Card } from '../ui/primitives';
import { ExpenseCategoryChart, IncomeExpenseChart } from '../charts/finance-charts';
import type { ScreenId } from '../app-shell';

export function DashboardScreen({ onNavigate }: { onNavigate: (s: ScreenId) => void }) {
  const [payload, setPayload] = useState<DashboardDataPayload | null>(null);

  useEffect(() => {
    void loadDashboardData().then(setPayload);
  }, []);

  const kpis = useMemo(() => {
    if (!payload) return null;
    return computeDashboardKPIs(payload.accounts, payload.transactions, payload.budgets);
  }, [payload]);

  const categorySlices = useMemo(() => {
    if (!payload) return [];
    return getCategoryDistribution(payload.transactions).map((c) => ({
      name: c.categoryName,
      amountPaise: c.amountPaise,
      color: c.color,
    }));
  }, [payload]);

  const monthlySeries = useMemo(() => {
    if (!payload) return [];
    return getMonthlyExpenseSeries(payload.transactions).map((p) => ({
      month: p.label,
      incomePaise: p.incomePaise,
      expensePaise: p.expensePaise,
    }));
  }, [payload]);

  if (!payload || !kpis) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i} className="h-28 bg-[var(--mm-surface)]"><div /></Card>
        ))}
      </div>
    );
  }

  const totalBankPaise = kpis.bankAccounts.reduce((s, a) => s + a.balancePaise, 0);

  return (
    <div className="space-y-6">
      {/* Row 1: 4 Equal-Height Stat Cards (Numbers Only, Consistent INR Format) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-normal text-[var(--mm-text-secondary)]">Total balance</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--mm-text-muted)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--mm-success)]" />
              {payload.source === 'supabase' ? 'Live' : 'Local'}
            </span>
          </div>
          <div className="tabular-nums text-[28px] font-medium leading-none tracking-tight">
            {formatINR(kpis.totalBalancePaise, { showDecimals: false })}
          </div>
          <div className="text-xs text-[var(--mm-text-muted)]">
            {kpis.bankAccounts.length} bank accounts and cash
          </div>
        </Card>

        <Card className="flex flex-col justify-between gap-3">
          <span className="text-xs font-normal text-[var(--mm-text-secondary)]">Bank balances</span>
          <div className="tabular-nums text-[28px] font-medium leading-none tracking-tight">
            {formatINR(totalBankPaise, { showDecimals: false })}
          </div>
          <div className="flex items-center justify-between text-xs text-[var(--mm-text-muted)]">
            <span className="truncate">{kpis.bankAccounts.map((b) => b.name).join(' · ')}</span>
            <button type="button" onClick={() => onNavigate('accounts')} className="shrink-0 text-[#3B6BFF] hover:underline">
              Accounts
            </button>
          </div>
        </Card>

        <Card className="flex flex-col justify-between gap-3">
          <span className="text-xs font-normal text-[var(--mm-text-secondary)]">Cash in hand</span>
          <div className="tabular-nums text-[28px] font-medium leading-none tracking-tight">
            {formatINR(kpis.cashBalancePaise, { showDecimals: false })}
          </div>
          <div className="flex items-center justify-between text-xs text-[var(--mm-text-muted)]">
            <span>Physical wallet</span>
            <button type="button" onClick={() => onNavigate('cash')} className="text-[#3B6BFF] hover:underline">
              Cash ledger
            </button>
          </div>
        </Card>

        <Card className="flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-normal text-[var(--mm-text-secondary)]">Monthly net savings</span>
            <span className="font-mono text-xs text-[var(--mm-success)]">{kpis.savingsRatePct}% rate</span>
          </div>
          <div className="tabular-nums text-[28px] font-medium leading-none tracking-tight">
            {formatINR(kpis.monthlyNetSavingsPaise, { showDecimals: false })}
          </div>
          <div className="text-xs tabular-nums text-[var(--mm-text-muted)]">
            In {formatINR(kpis.monthlyIncomePaise, { showDecimals: false })} · Out {formatINR(kpis.monthlyExpensePaise, { showDecimals: false })}
          </div>
        </Card>
      </div>

      {/* Row 2: Dominant Main Chart (>= 2/3 width) + Narrower Category List */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-medium">Income vs. expense</h2>
              <p className="text-xs text-[var(--mm-text-muted)]">Monthly cashflow in INR (transfers excluded)</p>
            </div>
            <button type="button" onClick={() => onNavigate('analytics')} className="text-xs font-medium text-[#3B6BFF] hover:underline">
              Analytics
            </button>
          </div>
          <IncomeExpenseChart data={monthlySeries} />
        </Card>

        <Card className="lg:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-medium">Category spending</h2>
              <p className="text-xs text-[var(--mm-text-muted)]">Posted expenses</p>
            </div>
          </div>
          <ExpenseCategoryChart slices={categorySlices} />
        </Card>
      </div>

      {/* Row 3: Budgets + Upcoming Bills + Recent Transactions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-medium">Budget utilisation</h2>
            <button type="button" onClick={() => onNavigate('budgets')} className="text-xs font-medium text-[#3B6BFF] hover:underline">
              Manage
            </button>
          </div>
          <div className="space-y-4">
            {kpis.computedBudgets.map((b) => {
              const pct = b.limitPaise > 0 ? Math.min(100, Math.round((b.spentPaise / b.limitPaise) * 100)) : 0;
              const isNear = pct >= b.alertThresholdPct;
              return (
                <div key={b.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-normal">{b.categoryName}</span>
                    <span className="tabular-nums text-xs text-[var(--mm-text-muted)]">
                      <span className="text-[var(--mm-text-primary)]">{formatINR(b.spentPaise, { showDecimals: false })}</span> /{' '}
                      {formatINR(b.limitPaise, { showDecimals: false })}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--mm-surface-subtle)]">
                    <div
                      className="h-full rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{ width: `${pct}%`, backgroundColor: isNear ? '#C9A45C' : b.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-medium">Upcoming bills</h2>
            <span className="font-mono text-xs text-[var(--mm-text-muted)]">{payload.upcomingBills.length}</span>
          </div>
          <div className="divide-y divide-[var(--mm-border)]">
            {payload.upcomingBills.map((bill) => (
              <div key={bill.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between text-sm">
                  <span className="truncate font-normal">{bill.title}</span>
                  <span className="tabular-nums font-medium">{formatINR(bill.amountPaise, { showDecimals: false })}</span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--mm-text-muted)]">
                  Due {bill.dueDate} · {bill.accountName}
                </p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-medium">Recent transactions</h2>
            <button type="button" onClick={() => onNavigate('transactions')} className="text-xs font-medium text-[#3B6BFF] hover:underline">
              View all
            </button>
          </div>
          <div className="divide-y divide-[var(--mm-border)]">
            {payload.transactions.slice(0, 5).map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-normal">{tx.merchantOrCounterparty}</span>
                    {tx.transactionType === 'transfer' && <Badge tone="neutral">Transfer</Badge>}
                    {tx.transactionType === 'refund' && <Badge tone="blue">Refund</Badge>}
                  </div>
                  <p className="text-xs text-[var(--mm-text-muted)]">
                    {tx.categoryName} · {formatISTDate(tx.occurredAt)}
                  </p>
                </div>
                <AmountDisplay paise={tx.amountPaise} type={tx.transactionType} showDecimals={false} className="text-sm shrink-0" />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
