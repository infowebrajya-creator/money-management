import type { Account, Paise, Transaction } from '@mymoney/shared-types';
import { computeAllAccountBalances, computeCashLedgerSummary } from './balances';
import {
  getAnnualExpenseSeries,
  getCategoryDistribution,
  getDailySpendingSeries,
  getMonthlyExpenseSeries,
  getWeeklySpendingSeries,
} from './analytics';

export type ReportType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'category'
  | 'account_statement'
  | 'cash_ledger'
  | 'income'
  | 'expense'
  | 'savings';

export interface ReportColumn {
  key: string;
  label: string;
}

export interface GeneratedReport {
  type: ReportType;
  title: string;
  periodLabel: string;
  columns: ReportColumn[];
  rows: Record<string, string | number>[];
  summaryPaise?: Paise;
}

const formatRupees = (paise: Paise) => (paise / 100).toFixed(2);

export function generateReport(
  type: ReportType,
  params: {
    accounts: readonly Account[];
    transactions: readonly Transaction[];
    accountId?: string;
    periodLabel?: string;
  },
): GeneratedReport {
  const periodLabel = params.periodLabel ?? 'Asia/Kolkata (IST)';
  const posted = params.transactions.filter((t) => t.status === 'posted');

  switch (type) {
    case 'daily': {
      const series = getDailySpendingSeries(posted);
      return {
        type,
        title: 'Daily Financial Report',
        periodLabel,
        columns: [
          { key: 'day', label: 'Day (IST)' },
          { key: 'incomeInr', label: 'Income (INR)' },
          { key: 'expenseInr', label: 'Expense (INR)' },
          { key: 'savingsInr', label: 'Net Savings (INR)' },
        ],
        rows: series.map((s) => ({
          day: s.label,
          incomeInr: formatRupees(s.incomePaise),
          expenseInr: formatRupees(s.expensePaise),
          savingsInr: formatRupees(s.savingsPaise),
        })),
      };
    }

    case 'weekly': {
      const series = getWeeklySpendingSeries(posted);
      return {
        type,
        title: 'Weekly Financial Report',
        periodLabel,
        columns: [
          { key: 'week', label: 'Week Starting' },
          { key: 'incomeInr', label: 'Income (INR)' },
          { key: 'expenseInr', label: 'Expense (INR)' },
          { key: 'savingsInr', label: 'Net Savings (INR)' },
        ],
        rows: series.map((s) => ({
          week: s.label,
          incomeInr: formatRupees(s.incomePaise),
          expenseInr: formatRupees(s.expensePaise),
          savingsInr: formatRupees(s.savingsPaise),
        })),
      };
    }

    case 'monthly': {
      const series = getMonthlyExpenseSeries(posted);
      return {
        type,
        title: 'Monthly Financial Report',
        periodLabel,
        columns: [
          { key: 'month', label: 'Month' },
          { key: 'incomeInr', label: 'Income (INR)' },
          { key: 'expenseInr', label: 'Expense (INR)' },
          { key: 'savingsInr', label: 'Net Savings (INR)' },
        ],
        rows: series.map((s) => ({
          month: s.label,
          incomeInr: formatRupees(s.incomePaise),
          expenseInr: formatRupees(s.expensePaise),
          savingsInr: formatRupees(s.savingsPaise),
        })),
      };
    }

    case 'yearly': {
      const series = getAnnualExpenseSeries(posted);
      return {
        type,
        title: 'Yearly Financial Report',
        periodLabel,
        columns: [
          { key: 'year', label: 'Year' },
          { key: 'incomeInr', label: 'Income (INR)' },
          { key: 'expenseInr', label: 'Expense (INR)' },
          { key: 'savingsInr', label: 'Net Savings (INR)' },
        ],
        rows: series.map((s) => ({
          year: s.label,
          incomeInr: formatRupees(s.incomePaise),
          expenseInr: formatRupees(s.expensePaise),
          savingsInr: formatRupees(s.savingsPaise),
        })),
      };
    }

    case 'category': {
      const dist = getCategoryDistribution(posted);
      return {
        type,
        title: 'Category Spending Report',
        periodLabel,
        columns: [
          { key: 'category', label: 'Category' },
          { key: 'amountInr', label: 'Spent (INR)' },
          { key: 'sharePct', label: 'Share (%)' },
        ],
        rows: dist.map((c) => ({
          category: c.categoryName,
          amountInr: formatRupees(c.amountPaise),
          sharePct: `${c.pct}%`,
        })),
      };
    }

    case 'account_statement': {
      const accounts = computeAllAccountBalances(params.accounts, posted);
      const targetAcc = accounts.find((a) => a.id === params.accountId) ?? accounts[0];
      const accTxs = targetAcc
        ? posted.filter((t) => t.accountId === targetAcc.id || t.toAccountId === targetAcc.id)
        : [];
      return {
        type,
        title: `Account Statement — ${targetAcc?.name ?? 'Account'}`,
        periodLabel,
        columns: [
          { key: 'date', label: 'Date' },
          { key: 'merchant', label: 'Description' },
          { key: 'type', label: 'Type' },
          { key: 'amountInr', label: 'Amount (INR)' },
        ],
        rows: accTxs.map((t) => ({
          date: t.occurredAt.slice(0, 10),
          merchant: t.merchantOrCounterparty,
          type: t.transactionType,
          amountInr: formatRupees(t.amountPaise),
        })),
        summaryPaise: targetAcc?.balancePaise ?? 0,
      };
    }

    case 'cash_ledger': {
      const cashAcc = params.accounts.find((a) => a.accountType === 'cash_wallet') ?? params.accounts[0];
      if (!cashAcc) {
        return { type, title: 'Cash Ledger Report', periodLabel, columns: [], rows: [] };
      }
      const summary = computeCashLedgerSummary(cashAcc, posted);
      return {
        type,
        title: 'Cash Ledger Report',
        periodLabel,
        columns: [
          { key: 'metric', label: 'Cash Ledger Line' },
          { key: 'amountInr', label: 'Amount (INR)' },
        ],
        rows: [
          { metric: 'Opening Cash', amountInr: formatRupees(summary.openingCashPaise) },
          { metric: 'Cash Withdrawals (Bank → Cash)', amountInr: formatRupees(summary.cashWithdrawalsInPaise) },
          { metric: 'Cash Received', amountInr: formatRupees(summary.cashReceivedPaise) },
          { metric: 'Cash Expenses', amountInr: formatRupees(summary.cashExpensesPaise) },
          { metric: 'Cash Deposits (Cash → Bank)', amountInr: formatRupees(summary.cashDepositsOutPaise) },
          { metric: 'Cash Adjustments (Net)', amountInr: formatRupees(summary.cashAdjustmentsNetPaise) },
          { metric: 'Current Cash in Hand', amountInr: formatRupees(summary.currentCashPaise) },
        ],
        summaryPaise: summary.currentCashPaise,
      };
    }

    case 'income': {
      const incTxs = posted.filter((t) => t.transactionType === 'income');
      return {
        type,
        title: 'Income Report',
        periodLabel,
        columns: [
          { key: 'date', label: 'Date' },
          { key: 'source', label: 'Source' },
          { key: 'category', label: 'Category' },
          { key: 'amountInr', label: 'Amount (INR)' },
        ],
        rows: incTxs.map((t) => ({
          date: t.occurredAt.slice(0, 10),
          source: t.merchantOrCounterparty,
          category: t.categoryName,
          amountInr: formatRupees(t.amountPaise),
        })),
        summaryPaise: incTxs.reduce((s, t) => s + t.amountPaise, 0),
      };
    }

    case 'expense': {
      const expTxs = posted.filter((t) => t.transactionType === 'expense');
      return {
        type,
        title: 'Expense Report',
        periodLabel,
        columns: [
          { key: 'date', label: 'Date' },
          { key: 'merchant', label: 'Merchant' },
          { key: 'category', label: 'Category' },
          { key: 'method', label: 'Method' },
          { key: 'amountInr', label: 'Amount (INR)' },
        ],
        rows: expTxs.map((t) => ({
          date: t.occurredAt.slice(0, 10),
          merchant: t.merchantOrCounterparty,
          category: t.categoryName,
          method: t.paymentMethod.toUpperCase(),
          amountInr: formatRupees(t.amountPaise),
        })),
        summaryPaise: expTxs.reduce((s, t) => s + t.amountPaise, 0),
      };
    }

    case 'savings': {
      const series = getMonthlyExpenseSeries(posted);
      return {
        type,
        title: 'Savings Report',
        periodLabel,
        columns: [
          { key: 'month', label: 'Month' },
          { key: 'incomeInr', label: 'Income (INR)' },
          { key: 'expenseInr', label: 'Net Expense (INR)' },
          { key: 'savingsInr', label: 'Net Savings (INR)' },
        ],
        rows: series.map((s) => ({
          month: s.label,
          incomeInr: formatRupees(s.incomePaise),
          expenseInr: formatRupees(s.expensePaise),
          savingsInr: formatRupees(s.savingsPaise),
        })),
        summaryPaise: series.reduce((s, m) => s + m.savingsPaise, 0),
      };
    }
  }
}
