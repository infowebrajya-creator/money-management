import { describe, expect, it } from 'vitest';
import { TransactionEngine } from '@mymoney/transaction-engine';
import type { Budget, SavingsGoal, Transaction } from '@mymoney/shared-types';
import {
  computeDebtOutstandingPaise,
  computeGoalProgress,
  evaluateBudget,
  generateFinancialNotifications,
  recordDebtDisbursement,
  recordDebtRepayment,
  recordGoalContribution,
} from '../src/planning';

const USER_ID = 'user-1';
const NOW = new Date('2026-11-27T12:00:00+05:30');

describe('Modules A, B, C: Budgets, Savings Goals, Borrowing & Lending', () => {
  it('Module A: evaluates Food budget (₹5,000 limit, ₹3,500 spent -> ₹1,500 remaining) and alerts', () => {
    const budget: Budget = {
      id: 'b-food',
      categoryId: 'cat-food',
      categoryName: 'Food',
      periodType: 'monthly',
      color: '#2855E8',
      limitPaise: 500_000, // ₹5,000
      spentPaise: 0,
      alertThresholdPct: 70,
      periodLabel: 'Nov 2026',
    };

    const txs: Transaction[] = [
      {
        id: 't1',
        accountId: 'acc-1',
        categoryId: 'cat-food',
        categoryName: 'Food',
        transactionType: 'expense',
        amountPaise: 350_000, // ₹3,500
        paymentMethod: 'upi',
        merchantOrCounterparty: 'Restaurant',
        occurredAt: '2026-11-10T12:00:00+05:30',
        status: 'posted',
        source: 'manual',
      },
      {
        id: 't-prev',
        accountId: 'acc-1',
        categoryId: 'cat-food',
        categoryName: 'Food',
        transactionType: 'expense',
        amountPaise: 200_000, // ₹2,000 previous month
        paymentMethod: 'upi',
        merchantOrCounterparty: 'Restaurant',
        occurredAt: '2026-10-10T12:00:00+05:30',
        status: 'posted',
        source: 'manual',
      },
    ];

    const ev = evaluateBudget(budget, txs, NOW);
    expect(ev.spentPaise).toBe(350_000);
    expect(ev.remainingPaise).toBe(150_000);
    expect(ev.utilisationPct).toBe(70);
    expect(ev.alertState).toBe('warning');
    expect(ev.previousPeriodSpentPaise).toBe(200_000);
    expect(ev.vsPreviousPct).toBe(75);
  });

  it('Module B: records savings goal contribution via transfer without creating duplicate income/expense', async () => {
    const engine = new TransactionEngine([
      { id: 'acc-salary', userId: USER_ID, name: 'Salary', openingBalancePaise: 1_000_000 },
      { id: 'acc-savings', userId: USER_ID, name: 'Savings', openingBalancePaise: 500_000 },
    ]);

    const goal: SavingsGoal = {
      id: 'g-1',
      name: 'Emergency Fund',
      targetPaise: 1_000_000,
      currentPaise: 500_000,
      linkedAccountId: 'acc-savings',
      linkedAccountName: 'Savings',
      targetDate: '2027-01-01',
      status: 'active',
      accentColor: '#2855E8',
    };

    const { updatedGoal, contribution } = await recordGoalContribution(engine, {
      userId: USER_ID,
      goal,
      amountPaise: 300_000, // ₹3,000
      fromAccountId: 'acc-salary',
    });

    expect(contribution.transferGroupId).toBeDefined();
    expect(updatedGoal.currentPaise).toBe(800_000);
    expect(computeGoalProgress(updatedGoal)).toEqual({
      progressPct: 80,
      remainingPaise: 200_000,
      isCompleted: false,
    });
    // Net assets unchanged (₹15,000), net cash flow = 0 (no expense/income created)
    expect(engine.getTotalAssetsPaise(USER_ID)).toBe(1_500_000);
    expect(engine.getNetCashFlowPaise(USER_ID, '2020-01-01T00:00:00Z', '2030-01-01T00:00:00Z')).toBe(0);
  });

  it('Module C: reflects debt lending and partial repayments accurately in account balances', async () => {
    const engine = new TransactionEngine([
      { id: 'acc-bank', userId: USER_ID, name: 'Bank', openingBalancePaise: 1_000_000 }, // ₹10,000
    ]);

    const { debt } = await recordDebtDisbursement(engine, {
      userId: USER_ID,
      accountId: 'acc-bank',
      counterpartyName: 'Rohan',
      direction: 'lent',
      principalPaise: 500_000, // ₹5,000
      dueDate: '2026-12-15',
    });

    expect(engine.getCurrentBalancePaise('acc-bank')).toBe(500_000); // ₹5,000 left
    expect(computeDebtOutstandingPaise(debt)).toBe(500_000);

    const { updatedDebt } = await recordDebtRepayment(engine, {
      userId: USER_ID,
      debt,
      accountId: 'acc-bank',
      amountPaise: 200_000, // ₹2,000 partial repayment
    });

    expect(engine.getCurrentBalancePaise('acc-bank')).toBe(700_000); // ₹7,000
    expect(updatedDebt.status).toBe('partially_settled');
    expect(computeDebtOutstandingPaise(updatedDebt)).toBe(300_000);

    const notifs = generateFinancialNotifications({
      evaluatedBudgets: [],
      goals: [],
      debts: [updatedDebt],
      now: NOW,
    });
    expect(notifs).toHaveLength(1);
    expect(notifs[0]?.kind).toBe('debt_due');
  });
});
