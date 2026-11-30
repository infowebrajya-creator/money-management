import type {
  AppNotification,
  Budget,
  DebtPayment,
  DebtRecord,
  GoalContribution,
  Paise,
  SavingsGoal,
  Transaction,
} from '@mymoney/shared-types';
import type { TransactionEngine } from '@mymoney/transaction-engine';
import { filterTransactionsByRange, resolveDateFilterRange } from './analytics';

// ============================================================================
// MODULE A: BUDGET MANAGEMENT
// ============================================================================

export interface EvaluatedBudget extends Budget {
  remainingPaise: Paise;
  overspentPaise: Paise;
  utilisationPct: number;
  alertState: 'ok' | 'warning' | 'exceeded';
  previousPeriodSpentPaise: Paise;
  vsPreviousPct: number;
}

export function evaluateBudget(
  budget: Budget,
  transactions: readonly Transaction[],
  now: Date = new Date(),
): EvaluatedBudget {
  const periodType = budget.periodType ?? 'monthly';
  const currentRange =
    periodType === 'weekly'
      ? resolveDateFilterRange('last_7_days', now)
      : periodType === 'custom' && budget.periodStart && budget.periodEnd
        ? resolveDateFilterRange('custom', now, { fromDate: budget.periodStart, toDate: budget.periodEnd })
        : resolveDateFilterRange('this_month', now);

  const prevRange = resolveDateFilterRange('previous_month', now);

  const sumForRange = (range: ReturnType<typeof resolveDateFilterRange>) =>
    filterTransactionsByRange(transactions, range)
      .filter(
        (t) =>
          t.transactionType === 'expense' &&
          (!budget.categoryId || t.categoryId === budget.categoryId || t.categoryName === budget.categoryName),
      )
      .reduce((s, t) => s + t.amountPaise, 0);

  const spentPaise = sumForRange(currentRange);
  const previousPeriodSpentPaise = sumForRange(prevRange);
  const remainingPaise = Math.max(0, budget.limitPaise - spentPaise);
  const overspentPaise = Math.max(0, spentPaise - budget.limitPaise);
  const utilisationPct = budget.limitPaise > 0 ? Math.round((spentPaise / budget.limitPaise) * 1000) / 10 : 0;
  const alertState =
    utilisationPct >= 100 ? 'exceeded' : utilisationPct >= budget.alertThresholdPct ? 'warning' : 'ok';

  const vsPreviousPct =
    previousPeriodSpentPaise > 0
      ? Math.round(((spentPaise - previousPeriodSpentPaise) / previousPeriodSpentPaise) * 1000) / 10
      : spentPaise > 0
        ? 100
        : 0;

  return {
    ...budget,
    spentPaise,
    remainingPaise,
    overspentPaise,
    utilisationPct,
    alertState,
    previousPeriodSpentPaise,
    vsPreviousPct,
  };
}

// ============================================================================
// MODULE B: SAVINGS GOALS (Connected to TransactionEngine without duplicate I/E)
// ============================================================================

export function computeGoalProgress(goal: SavingsGoal): {
  progressPct: number;
  remainingPaise: Paise;
  isCompleted: boolean;
} {
  const remainingPaise = Math.max(0, goal.targetPaise - goal.currentPaise);
  const progressPct =
    goal.targetPaise > 0 ? Math.min(100, Math.round((goal.currentPaise / goal.targetPaise) * 1000) / 10) : 0;
  return {
    progressPct,
    remainingPaise,
    isCompleted: goal.currentPaise >= goal.targetPaise,
  };
}

/**
 * Records a savings goal contribution.
 * When moving money from `fromAccountId` to a distinct `goal.linkedAccountId`,
 * executes an atomic `transfer` in `TransactionEngine` so net financial balance
 * stays unchanged and NO duplicate income or expense entries are created.
 */
export async function recordGoalContribution(
  engine: TransactionEngine | null,
  params: {
    userId: string;
    goal: SavingsGoal;
    amountPaise: Paise;
    fromAccountId: string;
    notes?: string;
  },
): Promise<{ updatedGoal: SavingsGoal; contribution: GoalContribution }> {
  if (params.amountPaise <= 0) {
    throw new Error('Contribution amount must be positive');
  }

  let transferGroupId: string | undefined;
  const toAccountId = params.goal.linkedAccountId;

  if (engine && toAccountId && toAccountId !== params.fromAccountId) {
    const legs = await engine.process({
      userId: params.userId,
      accountId: params.fromAccountId,
      toAccountId,
      transactionType: 'transfer',
      amountPaise: params.amountPaise,
      paymentMethod: 'bank_transfer',
      merchantOrCounterparty: `Goal: ${params.goal.name}`,
      categoryName: 'Savings Goal Transfer',
      notes: params.notes ?? 'Goal contribution (not an expense)',
      occurredAt: new Date().toISOString(),
      source: 'manual',
      idempotencyKey: `goal-${params.goal.id}-${Date.now()}`,
    });
    transferGroupId = legs[0]?.transferGroupId;
  }

  const nextCurrent = params.goal.currentPaise + params.amountPaise;
  const updatedGoal: SavingsGoal = {
    ...params.goal,
    currentPaise: nextCurrent,
    status: nextCurrent >= params.goal.targetPaise ? 'completed' : 'active',
  };

  const contribution: GoalContribution = {
    id: `gc-${Date.now()}`,
    goalId: params.goal.id,
    amountPaise: params.amountPaise,
    fromAccountId: params.fromAccountId,
    toAccountId,
    transferGroupId,
    contributedAt: new Date().toISOString(),
    notes: params.notes,
  };

  return { updatedGoal, contribution };
}

// ============================================================================
// MODULE C: BORROWING & LENDING (Connected to TransactionEngine & Balances)
// ============================================================================

export function computeDebtOutstandingPaise(debt: DebtRecord): Paise {
  return Math.max(0, debt.principalPaise - debt.settledPaise);
}

/**
 * Records a new debt disbursement (lent or borrowed) and posts the corresponding
 * balance-affecting transaction in `TransactionEngine`.
 */
export async function recordDebtDisbursement(
  engine: TransactionEngine | null,
  params: {
    userId: string;
    accountId: string;
    counterpartyName: string;
    counterpartyPhone?: string;
    direction: 'lent' | 'borrowed';
    principalPaise: Paise;
    dueDate: string;
    notes?: string;
  },
): Promise<{ debt: DebtRecord; transaction?: Transaction }> {
  if (params.principalPaise <= 0) throw new Error('Principal must be positive');

  const nowIso = new Date().toISOString();
  if (engine) {
    await engine.process({
      userId: params.userId,
      accountId: params.accountId,
      // Lending reduces account balance (expense/outflow); borrowing increases it (income/inflow)
      transactionType: params.direction === 'lent' ? 'expense' : 'income',
      amountPaise: params.principalPaise,
      paymentMethod: 'upi',
      merchantOrCounterparty: params.counterpartyName,
      categoryName: params.direction === 'lent' ? 'Money Lent' : 'Money Borrowed',
      notes: params.notes,
      occurredAt: nowIso,
      source: 'manual',
      idempotencyKey: `debt-init-${Date.now()}`,
    });
  }

  const debt: DebtRecord = {
    id: `debt-${Date.now()}`,
    counterpartyName: params.counterpartyName,
    counterpartyPhone: params.counterpartyPhone,
    direction: params.direction,
    principalPaise: params.principalPaise,
    settledPaise: 0,
    dueDate: params.dueDate,
    status: 'open',
    notes: params.notes,
  };

  const transaction: Transaction = {
    id: `tx-debt-${Date.now()}`,
    accountId: params.accountId,
    categoryName: params.direction === 'lent' ? 'Money Lent' : 'Money Borrowed',
    transactionType: params.direction === 'lent' ? 'debt_lent' : 'debt_borrowed',
    amountPaise: params.principalPaise,
    paymentMethod: 'upi',
    merchantOrCounterparty: params.counterpartyName,
    notes: params.notes,
    occurredAt: nowIso,
    status: 'posted',
    source: 'manual',
  };

  return { debt, transaction };
}

/**
 * Records a partial or full repayment against a debt and updates account balances.
 */
export async function recordDebtRepayment(
  engine: TransactionEngine | null,
  params: {
    userId: string;
    debt: DebtRecord;
    accountId: string;
    amountPaise: Paise;
    notes?: string;
  },
): Promise<{ updatedDebt: DebtRecord; payment: DebtPayment; transaction: Transaction }> {
  const outstanding = computeDebtOutstandingPaise(params.debt);
  if (params.amountPaise <= 0 || params.amountPaise > outstanding) {
    throw new Error('Repayment amount must be positive and cannot exceed outstanding balance');
  }

  const nowIso = new Date().toISOString();
  if (engine) {
    await engine.process({
      userId: params.userId,
      accountId: params.accountId,
      // Receiving repayment of lent money increases balance; repaying borrowed money decreases balance
      transactionType: params.debt.direction === 'lent' ? 'income' : 'expense',
      amountPaise: params.amountPaise,
      paymentMethod: 'upi',
      merchantOrCounterparty: `Repayment: ${params.debt.counterpartyName}`,
      categoryName: params.debt.direction === 'lent' ? 'Debt Repayment Received' : 'Debt Repayment Paid',
      notes: params.notes,
      occurredAt: nowIso,
      source: 'manual',
      idempotencyKey: `debt-repay-${params.debt.id}-${Date.now()}`,
    });
  }

  const nextSettled = params.debt.settledPaise + params.amountPaise;
  const updatedDebt: DebtRecord = {
    ...params.debt,
    settledPaise: nextSettled,
    status: nextSettled >= params.debt.principalPaise ? 'settled' : 'partially_settled',
  };

  const payment: DebtPayment = {
    id: `dp-${Date.now()}`,
    debtId: params.debt.id,
    accountId: params.accountId,
    amountPaise: params.amountPaise,
    paidAt: nowIso,
    notes: params.notes,
  };

  const transaction: Transaction = {
    id: `tx-repay-${Date.now()}`,
    accountId: params.accountId,
    categoryName: params.debt.direction === 'lent' ? 'Debt Repayment Received' : 'Debt Repayment Paid',
    transactionType: 'debt_repayment',
    amountPaise: params.amountPaise,
    paymentMethod: 'upi',
    merchantOrCounterparty: params.debt.counterpartyName,
    notes: params.notes,
    occurredAt: nowIso,
    status: 'posted',
    source: 'manual',
  };

  return { updatedDebt, payment, transaction };
}

// ============================================================================
// NOTIFICATIONS GENERATOR
// ============================================================================

export function generateFinancialNotifications(params: {
  evaluatedBudgets: readonly EvaluatedBudget[];
  goals: readonly SavingsGoal[];
  debts: readonly DebtRecord[];
  now?: Date;
}): AppNotification[] {
  const nowIso = (params.now ?? new Date()).toISOString();
  const list: AppNotification[] = [];

  for (const b of params.evaluatedBudgets) {
    if (b.alertState === 'exceeded') {
      list.push({
        id: `notif-b-exc-${b.id}`,
        kind: 'budget_alert',
        severity: 'critical',
        title: `${b.categoryName} budget exceeded`,
        body: `Spent ${b.utilisationPct}% of your ${b.periodLabel} limit.`,
        createdAt: nowIso,
      });
    } else if (b.alertState === 'warning') {
      list.push({
        id: `notif-b-warn-${b.id}`,
        kind: 'budget_alert',
        severity: 'warning',
        title: `${b.categoryName} budget at ${b.utilisationPct}%`,
        body: `Crossed ${b.alertThresholdPct}% spending alert threshold.`,
        createdAt: nowIso,
      });
    }
  }

  for (const g of params.goals) {
    const { progressPct, isCompleted } = computeGoalProgress(g);
    if (isCompleted) {
      list.push({
        id: `notif-g-${g.id}`,
        kind: 'goal_milestone',
        severity: 'info',
        title: `Goal achieved: ${g.name}`,
        body: `100% of target reached.`,
        createdAt: nowIso,
      });
    } else if (progressPct >= 75) {
      list.push({
        id: `notif-g-${g.id}`,
        kind: 'goal_milestone',
        severity: 'info',
        title: `${g.name} is ${progressPct}% funded`,
        body: `Only a little more to reach your target.`,
        createdAt: nowIso,
      });
    }
  }

  for (const d of params.debts) {
    if (d.status !== 'settled') {
      list.push({
        id: `notif-d-${d.id}`,
        kind: 'debt_due',
        severity: 'warning',
        title: `${d.direction === 'lent' ? 'Receivable from' : 'Payable to'} ${d.counterpartyName}`,
        body: `Due ${d.dueDate}`,
        createdAt: nowIso,
      });
    }
  }

  return list;
}
