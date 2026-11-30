'use client';

import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Download,
  Plus,
  Target,
  Users,
} from 'lucide-react';
import {
  computeDebtOutstandingPaise,
  computeGoalProgress,
  evaluateBudget,
  generateFinancialNotifications,
  recordDebtDisbursement,
  recordDebtRepayment,
  recordGoalContribution,
} from '@mymoney/business-logic';
import type {
  Budget,
  DebtPayment,
  DebtRecord,
  GoalContribution,
  SavingsGoal,
} from '@mymoney/shared-types';
import {
  formatINR,
  formatISTDate,
  SAMPLE_ACCOUNTS,
  SAMPLE_BUDGETS,
  SAMPLE_CATEGORIES,
  SAMPLE_DEBTS,
  SAMPLE_GOALS,
  SAMPLE_TRANSACTIONS,
} from '@mymoney/ui';
import { Badge, Button, Card, Input, Select } from '../ui/primitives';

export function BudgetsModule() {
  const [budgets, setBudgets] = useState<Budget[]>(SAMPLE_BUDGETS);
  const [showForm, setShowForm] = useState(false);
  const [periodType, setPeriodType] = useState<'monthly' | 'weekly' | 'custom'>('monthly');
  const [categoryName, setCategoryName] = useState('Food');
  const [limitRupees, setLimitRupees] = useState('5000');
  const [customStart, setCustomStart] = useState('2026-11-01');
  const [customEnd, setCustomEnd] = useState('2026-11-30');

  const refNow = new Date('2026-11-27T12:00:00+05:30');
  const evaluated = useMemo(
    () => budgets.map((b) => evaluateBudget(b, SAMPLE_TRANSACTIONS, refNow)),
    [budgets],
  );

  const notifications = useMemo(
    () =>
      generateFinancialNotifications({
        evaluatedBudgets: evaluated,
        goals: SAMPLE_GOALS,
        debts: SAMPLE_DEBTS,
        now: refNow,
      }),
    [evaluated],
  );

  const handleCreateBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const limitPaise = Math.round((Number(limitRupees) || 0) * 100);
    if (limitPaise <= 0) return;

    const cat = SAMPLE_CATEGORIES.find((c) => c.name === categoryName && c.kind === 'expense');
    const newBudget: Budget = {
      id: `bdg-${Date.now()}`,
      categoryId: cat?.id,
      categoryName,
      periodType,
      periodStart: periodType === 'custom' ? customStart : undefined,
      periodEnd: periodType === 'custom' ? customEnd : undefined,
      color: cat?.color ?? '#2855E8',
      limitPaise,
      spentPaise: 0,
      alertThresholdPct: 80,
      periodLabel: periodType === 'weekly' ? 'Last 7 Days' : periodType === 'custom' ? `${customStart} → ${customEnd}` : 'Nov 2026',
    };
    setBudgets((prev) => [newBudget, ...prev]);
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Budgets &amp; Spending Alerts</h2>
          <p className="text-xs text-[var(--mm-text-secondary)]">Monthly, weekly, category &amp; custom budgets with previous-month comparison</p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setShowForm(!showForm)}>
          <Plus className="h-4 w-4" /> Create Budget
        </Button>
      </div>

      {showForm && (
        <Card className="border-[#2855E8]">
          <form onSubmit={handleCreateBudget} className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
            <Select label="Budget Period" value={periodType} onChange={(e) => setPeriodType(e.target.value as typeof periodType)}>
              <option value="monthly">Monthly Budget</option>
              <option value="weekly">Weekly Budget</option>
              <option value="custom">Custom Date Budget</option>
            </Select>
            <Select label="Category" value={categoryName} onChange={(e) => setCategoryName(e.target.value)}>
              {SAMPLE_CATEGORIES.filter((c) => c.kind === 'expense').map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </Select>
            <Input label="Limit (₹)" type="number" value={limitRupees} onChange={(e) => setLimitRupees(e.target.value)} />
            <Button type="submit" variant="primary">Save Budget</Button>
            {periodType === 'custom' && (
              <>
                <Input label="Start Date" type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} />
                <Input label="End Date" type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} />
              </>
            )}
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {evaluated.map((b) => (
          <Card key={b.id} className="space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-bold">{b.categoryName}</h3>
                <p className="text-xs text-[var(--mm-text-secondary)]">{b.periodLabel} &middot; {b.periodType ?? 'monthly'}</p>
              </div>
              <Badge tone={b.alertState === 'exceeded' ? 'expense' : b.alertState === 'warning' ? 'gold' : 'success'}>
                {b.utilisationPct}% used
              </Badge>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--mm-surface-subtle)]">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.min(100, b.utilisationPct)}%`,
                  backgroundColor: b.alertState === 'exceeded' ? '#E05252' : b.alertState === 'warning' ? '#C9A45C' : b.color,
                }}
              />
            </div>
            <div className="flex justify-between text-xs tabular-nums">
              <span>Spent: <strong>{formatINR(b.spentPaise, { showDecimals: false })}</strong></span>
              <span>Remaining: <strong className="text-[#16A36A]">{formatINR(b.remainingPaise, { showDecimals: false })}</strong></span>
            </div>
            <div className="border-t border-[var(--mm-border)] pt-2 text-[11px] text-[var(--mm-text-secondary)]">
              Previous month: {formatINR(b.previousPeriodSpentPaise, { showDecimals: false })} ({b.vsPreviousPct >= 0 ? '+' : ''}{b.vsPreviousPct}%)
            </div>
          </Card>
        ))}
      </div>

      {/* Notifications */}
      <Card>
        <div className="mb-3 flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#C9A45C]" />
          <h3 className="text-base font-bold">Financial Alerts &amp; Notifications</h3>
        </div>
        <div className="space-y-2">
          {notifications.map((n) => (
            <div key={n.id} className="flex items-center justify-between rounded-xl bg-[var(--mm-surface-subtle)] px-3.5 py-2.5 text-xs">
              <div>
                <strong className="text-[var(--mm-text-primary)]">{n.title}</strong>
                <span className="ml-2 text-[var(--mm-text-secondary)]">{n.body}</span>
              </div>
              <Badge tone={n.severity === 'critical' ? 'expense' : n.severity === 'warning' ? 'gold' : 'blue'}>
                {n.kind.replace('_', ' ')}
              </Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function SavingsAndDebtsModule() {
  const [goals, setGoals] = useState<SavingsGoal[]>(SAMPLE_GOALS);
  const [goalHistory, setGoalHistory] = useState<GoalContribution[]>([]);
  const [debts, setDebts] = useState<DebtRecord[]>(SAMPLE_DEBTS);
  const [debtPayments, setDebtPayments] = useState<DebtPayment[]>([]);

  // Goal creation
  const [goalName, setGoalName] = useState('');
  const [goalTargetRupees, setGoalTargetRupees] = useState('100000');
  const [goalDate, setGoalDate] = useState('2027-06-30');
  const [contribRupees, setContribRupees] = useState('5000');

  // Debt creation
  const [debtName, setDebtName] = useState('');
  const [debtPhone, setDebtPhone] = useState('');
  const [debtDir, setDebtDir] = useState<'lent' | 'borrowed'>('lent');
  const [debtRupees, setDebtRupees] = useState('2500');
  const [debtDue, setDebtDue] = useState('2026-12-20');
  const [repayRupees, setRepayRupees] = useState('1000');

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetPaise = Math.round((Number(goalTargetRupees) || 0) * 100);
    if (!goalName.trim() || targetPaise <= 0) return;
    setGoals((prev) => [
      {
        id: `goal-${Date.now()}`,
        name: goalName.trim(),
        targetPaise,
        currentPaise: 0,
        linkedAccountId: SAMPLE_ACCOUNTS[0]?.id,
        linkedAccountName: SAMPLE_ACCOUNTS[0]?.name ?? 'Primary Account',
        targetDate: goalDate,
        status: 'active',
        accentColor: '#2855E8',
      },
      ...prev,
    ]);
    setGoalName('');
  };

  const handleContribute = async (goal: SavingsGoal) => {
    const amountPaise = Math.round((Number(contribRupees) || 0) * 100);
    if (amountPaise <= 0) return;
    const { updatedGoal, contribution } = await recordGoalContribution(null, {
      userId: 'current-user',
      goal,
      amountPaise,
      fromAccountId: SAMPLE_ACCOUNTS[1]?.id ?? SAMPLE_ACCOUNTS[0]?.id ?? 'primary',
      notes: 'Goal contribution transfer',
    });
    setGoals((prev) => prev.map((g) => (g.id === goal.id ? updatedGoal : g)));
    setGoalHistory((prev) => [contribution, ...prev]);
  };

  const handleCreateDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const principalPaise = Math.round((Number(debtRupees) || 0) * 100);
    if (!debtName.trim() || principalPaise <= 0) return;
    const { debt } = await recordDebtDisbursement(null, {
      userId: 'current-user',
      accountId: SAMPLE_ACCOUNTS[0]?.id ?? 'primary',
      counterpartyName: debtName.trim(),
      counterpartyPhone: debtPhone.trim() || undefined,
      direction: debtDir,
      principalPaise,
      dueDate: debtDue,
    });
    setDebts((prev) => [debt, ...prev]);
    setDebtName('');
    setDebtPhone('');
  };

  const handleRepay = async (debt: DebtRecord) => {
    const outstanding = computeDebtOutstandingPaise(debt);
    const amountPaise = Math.min(outstanding, Math.round((Number(repayRupees) || 0) * 100));
    if (amountPaise <= 0) return;
    const { updatedDebt, payment } = await recordDebtRepayment(null, {
      userId: 'current-user',
      debt,
      accountId: SAMPLE_ACCOUNTS[0]?.id ?? 'primary',
      amountPaise,
    });
    setDebts((prev) => prev.map((d) => (d.id === debt.id ? updatedDebt : d)));
    setDebtPayments((prev) => [payment, ...prev]);
  };

  return (
    <div className="space-y-8">
      {/* Savings Goals */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Module B: Savings Goals</h2>
          <Badge tone="blue">Transfers don&apos;t inflate expenses</Badge>
        </div>

        <Card>
          <form onSubmit={handleCreateGoal} className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
            <Input label="Goal Name" value={goalName} onChange={(e) => setGoalName(e.target.value)} placeholder="e.g. Home Downpayment" />
            <Input label="Target Amount (₹)" type="number" value={goalTargetRupees} onChange={(e) => setGoalTargetRupees(e.target.value)} />
            <Input label="Target Date" type="date" value={goalDate} onChange={(e) => setGoalDate(e.target.value)} />
            <Button type="submit" variant="primary"><Plus className="h-4 w-4" /> Create Goal</Button>
          </form>
        </Card>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {goals.map((g) => {
            const { progressPct, remainingPaise } = computeGoalProgress(g);
            return (
              <Card key={g.id} className="flex flex-col justify-between space-y-4">
                <div className="flex items-start justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mm-surface-subtle)] text-[#2855E8]">
                    <Target className="h-5 w-5" />
                  </div>
                  <Badge tone={g.status === 'completed' ? 'success' : 'blue'}>{progressPct}%</Badge>
                </div>
                <div>
                  <h3 className="font-bold">{g.name}</h3>
                  <p className="text-xs text-[var(--mm-text-secondary)]">Target {g.targetDate} &middot; Remaining {formatINR(remainingPaise, { showDecimals: false })}</p>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--mm-surface-subtle)]">
                  <div className="h-full rounded-full" style={{ width: `${progressPct}%`, backgroundColor: g.accentColor }} />
                </div>
                <div className="flex items-center gap-2">
                  <Input type="number" value={contribRupees} onChange={(e) => setContribRupees(e.target.value)} className="py-1.5 text-xs" />
                  <Button type="button" size="sm" variant="outline" onClick={() => void handleContribute(g)}>
                    + Contribute
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>

        {goalHistory.length > 0 && (
          <Card>
            <h3 className="mb-2 text-sm font-bold">Goal Contribution History</h3>
            <div className="divide-y divide-[var(--mm-border)] text-xs">
              {goalHistory.map((c) => (
                <div key={c.id} className="flex justify-between py-2">
                  <span>{formatISTDate(c.contributedAt)} &middot; {c.notes}</span>
                  <strong className="tabular-nums text-[#16A36A]">{formatINR(c.amountPaise)}</strong>
                </div>
              ))}
            </div>
          </Card>
        )}
      </section>

      {/* Borrowing & Lending */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#C9A45C]" />
          <h2 className="text-base font-bold">Module C: Borrowing &amp; Lending</h2>
        </div>

        <Card>
          <form onSubmit={handleCreateDebt} className="grid grid-cols-1 gap-3 sm:grid-cols-6 items-end">
            <Input label="Contact Name" value={debtName} onChange={(e) => setDebtName(e.target.value)} placeholder="e.g. Vikram" />
            <Input label="Phone (Optional)" value={debtPhone} onChange={(e) => setDebtPhone(e.target.value)} placeholder="+91..." />
            <Select label="Direction" value={debtDir} onChange={(e) => setDebtDir(e.target.value as 'lent' | 'borrowed')}>
              <option value="lent">Money Lent</option>
              <option value="borrowed">Money Borrowed</option>
            </Select>
            <Input label="Amount (₹)" type="number" value={debtRupees} onChange={(e) => setDebtRupees(e.target.value)} />
            <Input label="Due Date" type="date" value={debtDue} onChange={(e) => setDebtDue(e.target.value)} />
            <Button type="submit" variant="navy">Record</Button>
          </form>
        </Card>

        <Card>
          <div className="divide-y divide-[var(--mm-border)]">
            {debts.map((d) => {
              const outstanding = computeDebtOutstandingPaise(d);
              return (
                <div key={d.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{d.counterpartyName}</span>
                      <Badge tone={d.direction === 'lent' ? 'success' : 'expense'}>
                        {d.direction === 'lent' ? 'You Lent' : 'You Borrowed'}
                      </Badge>
                      <Badge tone="neutral">{d.status.replace('_', ' ')}</Badge>
                    </div>
                    <p className="text-xs text-[var(--mm-text-secondary)]">
                      Principal {formatINR(d.principalPaise, { showDecimals: false })} &middot; Settled {formatINR(d.settledPaise, { showDecimals: false })} &middot; Due {d.dueDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-sm font-bold">{formatINR(outstanding, { showDecimals: false })} left</span>
                    {outstanding > 0 && (
                      <>
                        <input
                          type="number"
                          value={repayRupees}
                          onChange={(e) => setRepayRupees(e.target.value)}
                          className="w-24 rounded-lg border border-[var(--mm-border)] bg-[var(--mm-bg)] px-2 py-1 text-xs tabular-nums"
                        />
                        <Button size="sm" variant="outline" onClick={() => void handleRepay(d)}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Repay
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {debtPayments.length > 0 && (
          <Card>
            <h3 className="mb-2 text-sm font-bold">Debt Payment History</h3>
            <div className="divide-y divide-[var(--mm-border)] text-xs">
              {debtPayments.map((p) => (
                <div key={p.id} className="flex justify-between py-2">
                  <span>{formatISTDate(p.paidAt)}</span>
                  <strong className="tabular-nums">{formatINR(p.amountPaise)}</strong>
                </div>
              ))}
            </div>
          </Card>
        )}
      </section>
    </div>
  );
}

export function ReportsModule() {
  const [downloaded, setDownloaded] = useState<string | null>(null);

  const exportCsv = () => {
    const headers = ['Date,Merchant,Category,Type,Amount_INR,Status'];
    const rows = SAMPLE_TRANSACTIONS.map(
      (t) => `${t.occurredAt},"${t.merchantOrCounterparty}","${t.categoryName}",${t.transactionType},${(t.amountPaise / 100).toFixed(2)},${t.status}`,
    );
    const blob = new Blob([[...headers, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my-money-ledger-ist.csv';
    a.click();
    URL.revokeObjectURL(url);
    setDownloaded('my-money-ledger-ist.csv');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <span className="text-xs font-semibold uppercase text-[var(--mm-text-secondary)]">Budgets Tracked</span>
          <div className="mt-1 text-2xl font-bold">{SAMPLE_BUDGETS.length} Active</div>
        </Card>
        <Card>
          <span className="text-xs font-semibold uppercase text-[var(--mm-text-secondary)]">Savings Goals</span>
          <div className="mt-1 text-2xl font-bold">{SAMPLE_GOALS.length} Goals</div>
        </Card>
        <Card>
          <span className="text-xs font-semibold uppercase text-[var(--mm-text-secondary)]">Open Debts</span>
          <div className="mt-1 text-2xl font-bold">{SAMPLE_DEBTS.length} Records</div>
        </Card>
      </div>

      <Card className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-bold">Export Complete Financial Ledger (CSV)</h3>
          <p className="text-xs text-[var(--mm-text-secondary)]">Includes posted expenses, income, transfers, and refunds in INR (Asia/Kolkata).</p>
        </div>
        <Button variant="primary" onClick={exportCsv}>
          <Download className="h-4 w-4" /> Download CSV
        </Button>
      </Card>

      {downloaded && (
        <p className="text-xs font-semibold text-[#16A36A]">Downloaded {downloaded}</p>
      )}
    </div>
  );
}
