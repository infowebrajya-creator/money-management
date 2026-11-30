import type { Account, Budget, Paise, Transaction } from '@mymoney/shared-types';
import { computeAllAccountBalances, computeTotalBalancePaise } from './balances';
import { computeIncomeExpenseSummary } from './transactions';

export type DateFilterPreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'previous_month'
  | 'this_year'
  | 'custom';

export interface DateRange {
  fromIso: string;
  toIso: string;
  label: string;
}

export interface UpcomingBill {
  id: string;
  title: string;
  categoryName: string;
  amountPaise: Paise;
  dueDate: string;
  accountName: string;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toISTDateParts(refDate: Date): { year: number; month: number; day: number } {
  const ist = new Date(refDate.getTime() + IST_OFFSET_MS);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth(), // 0-indexed
    day: ist.getUTCDate(),
  };
}

function istDayBounds(year: number, month: number, day: number): { start: Date; end: Date } {
  const startUtcMs = Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS;
  const endUtcMs = Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS;
  return { start: new Date(startUtcMs), end: new Date(endUtcMs) };
}

/**
 * Resolves any of the 8 date filter presets into exact IST-aligned UTC ISO bounds.
 */
export function resolveDateFilterRange(
  preset: DateFilterPreset,
  now: Date = new Date(),
  custom?: { fromDate: string; toDate: string },
): DateRange {
  const { year, month, day } = toISTDateParts(now);

  switch (preset) {
    case 'today': {
      const { start, end } = istDayBounds(year, month, day);
      return { fromIso: start.toISOString(), toIso: end.toISOString(), label: 'Today' };
    }
    case 'yesterday': {
      const { start, end } = istDayBounds(year, month, day - 1);
      return { fromIso: start.toISOString(), toIso: end.toISOString(), label: 'Yesterday' };
    }
    case 'last_7_days': {
      const { start } = istDayBounds(year, month, day - 6);
      const { end } = istDayBounds(year, month, day);
      return { fromIso: start.toISOString(), toIso: end.toISOString(), label: 'Last 7 Days' };
    }
    case 'last_30_days': {
      const { start } = istDayBounds(year, month, day - 29);
      const { end } = istDayBounds(year, month, day);
      return { fromIso: start.toISOString(), toIso: end.toISOString(), label: 'Last 30 Days' };
    }
    case 'this_month': {
      const { start } = istDayBounds(year, month, 1);
      const { end } = istDayBounds(year, month + 1, 0);
      return { fromIso: start.toISOString(), toIso: end.toISOString(), label: 'This Month' };
    }
    case 'previous_month': {
      const { start } = istDayBounds(year, month - 1, 1);
      const { end } = istDayBounds(year, month, 0);
      return { fromIso: start.toISOString(), toIso: end.toISOString(), label: 'Previous Month' };
    }
    case 'this_year': {
      const { start } = istDayBounds(year, 0, 1);
      const { end } = istDayBounds(year, 11, 31);
      return { fromIso: start.toISOString(), toIso: end.toISOString(), label: 'This Year' };
    }
    case 'custom': {
      const fromStr = custom?.fromDate || `${year}-${String(month + 1).padStart(2, '0')}-01`;
      const toStr = custom?.toDate || `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return {
        fromIso: `${fromStr}T00:00:00+05:30`,
        toIso: `${toStr}T23:59:59+05:30`,
        label: `${fromStr} → ${toStr}`,
      };
    }
  }
}

export function filterTransactionsByRange(
  transactions: readonly Transaction[],
  range: DateRange,
): Transaction[] {
  const fromTs = Date.parse(range.fromIso);
  const toTs = Date.parse(range.toIso);
  return transactions.filter((tx) => {
    if (tx.status !== 'posted') return false;
    const ts = Date.parse(tx.occurredAt);
    return ts >= fromTs && ts <= toTs;
  });
}

export interface DashboardKPIs {
  totalBalancePaise: Paise;
  cashBalancePaise: Paise;
  bankAccounts: Account[];
  monthlyIncomePaise: Paise;
  monthlyExpensePaise: Paise;
  monthlyNetSavingsPaise: Paise;
  savingsRatePct: number;
  computedBudgets: Budget[];
}

export function computeDashboardKPIs(
  rawAccounts: readonly Account[],
  transactions: readonly Transaction[],
  budgets: readonly Budget[],
  now: Date = new Date(),
): DashboardKPIs {
  const accounts = computeAllAccountBalances(rawAccounts, transactions);
  const totalBalancePaise = computeTotalBalancePaise(accounts);
  const cashBalancePaise = accounts
    .filter((a) => !a.isArchived && a.accountType === 'cash_wallet')
    .reduce((s, a) => s + a.balancePaise, 0);
  const bankAccounts = accounts.filter(
    (a) => !a.isArchived && (a.accountType === 'savings' || a.accountType === 'current' || a.accountType === 'salary'),
  );

  const monthRange = resolveDateFilterRange('this_month', now);
  const monthTxs = filterTransactionsByRange(transactions, monthRange);
  const { incomePaise, netExpensePaise } = computeIncomeExpenseSummary(monthTxs);
  const monthlyNetSavingsPaise = incomePaise - netExpensePaise;
  const savingsRatePct =
    incomePaise > 0 ? Math.round((monthlyNetSavingsPaise / incomePaise) * 1000) / 10 : 0;

  // Dynamically compute budget utilisation from posted month expenses
  const computedBudgets = budgets.map((b) => {
    const spentPaise = monthTxs
      .filter((t) => t.transactionType === 'expense' && (b.categoryId ? t.categoryId === b.categoryId : t.categoryName === b.categoryName))
      .reduce((s, t) => s + t.amountPaise, 0);
    return { ...b, spentPaise };
  });

  return {
    totalBalancePaise,
    cashBalancePaise,
    bankAccounts,
    monthlyIncomePaise: incomePaise,
    monthlyExpensePaise: netExpensePaise,
    monthlyNetSavingsPaise,
    savingsRatePct,
    computedBudgets,
  };
}

export interface SeriesPoint {
  label: string;
  incomePaise: Paise;
  expensePaise: Paise;
  savingsPaise: Paise;
}

function formatISTKey(iso: string, granularity: 'day' | 'week' | 'month' | 'year'): string {
  const ist = new Date(Date.parse(iso) + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');

  if (granularity === 'year') return String(y);
  if (granularity === 'month') return `${y}-${m}`;
  if (granularity === 'week') {
    const dayOfWeek = ist.getUTCDay();
    const weekStart = new Date(Date.UTC(y, ist.getUTCMonth(), ist.getUTCDate() - dayOfWeek));
    return `${String(weekStart.getUTCMonth() + 1).padStart(2, '0')}/${String(weekStart.getUTCDate()).padStart(2, '0')}`;
  }
  return `${m}-${d}`;
}

function aggregateByBucket(
  transactions: readonly Transaction[],
  granularity: 'day' | 'week' | 'month' | 'year',
): SeriesPoint[] {
  const map = new Map<string, { income: Paise; expense: Paise; refund: Paise }>();
  for (const tx of transactions) {
    if (tx.status !== 'posted' || tx.transactionType === 'transfer') continue;
    const key = formatISTKey(tx.occurredAt, granularity);
    const cur = map.get(key) ?? { income: 0, expense: 0, refund: 0 };
    if (tx.transactionType === 'income') cur.income += tx.amountPaise;
    else if (tx.transactionType === 'expense') cur.expense += tx.amountPaise;
    else if (tx.transactionType === 'refund') cur.refund += tx.amountPaise;
    map.set(key, cur);
  }

  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, v]) => {
      const netExp = Math.max(0, v.expense - v.refund);
      return {
        label,
        incomePaise: v.income,
        expensePaise: netExp,
        savingsPaise: v.income - netExp,
      };
    });
}

export const getDailySpendingSeries = (txs: readonly Transaction[]) => aggregateByBucket(txs, 'day');
export const getWeeklySpendingSeries = (txs: readonly Transaction[]) => aggregateByBucket(txs, 'week');
export const getMonthlyExpenseSeries = (txs: readonly Transaction[]) => aggregateByBucket(txs, 'month');
export const getAnnualExpenseSeries = (txs: readonly Transaction[]) => aggregateByBucket(txs, 'year');

export interface CategoryBreakdownItem {
  categoryName: string;
  color: string;
  amountPaise: Paise;
  pct: number;
}

export function getCategoryDistribution(transactions: readonly Transaction[]): CategoryBreakdownItem[] {
  const map = new Map<string, { amount: Paise; color: string }>();
  let total = 0;

  for (const tx of transactions) {
    if (tx.status !== 'posted' || tx.transactionType !== 'expense') continue;
    total += tx.amountPaise;
    const cur = map.get(tx.categoryName) ?? { amount: 0, color: tx.categoryColor ?? '#2855E8' };
    cur.amount += tx.amountPaise;
    map.set(tx.categoryName, cur);
  }

  return [...map.entries()]
    .sort((a, b) => b[1].amount - a[1].amount)
    .map(([categoryName, v]) => ({
      categoryName,
      color: v.color,
      amountPaise: v.amount,
      pct: total > 0 ? Math.round((v.amount / total) * 100) : 0,
    }));
}

export interface MerchantSpendItem {
  merchant: string;
  amountPaise: Paise;
  txCount: number;
}

export function getMerchantWiseSpending(transactions: readonly Transaction[]): MerchantSpendItem[] {
  const map = new Map<string, { amountPaise: Paise; txCount: number }>();
  for (const tx of transactions) {
    if (tx.status !== 'posted' || tx.transactionType !== 'expense') continue;
    const key = tx.merchantOrCounterparty || 'Unknown';
    const cur = map.get(key) ?? { amountPaise: 0, txCount: 0 };
    cur.amountPaise += tx.amountPaise;
    cur.txCount += 1;
    map.set(key, cur);
  }
  return [...map.entries()]
    .map(([merchant, v]) => ({ merchant, ...v }))
    .sort((a, b) => b.amountPaise - a.amountPaise);
}

export interface CashFlowAnalysis {
  inflowPaise: Paise;
  outflowPaise: Paise;
  netCashFlowPaise: Paise;
  transferVolumePaise: Paise;
}

export function getCashFlowAnalysis(transactions: readonly Transaction[]): CashFlowAnalysis {
  let inflowPaise = 0;
  let outflowPaise = 0;
  let transferVolumePaise = 0;

  for (const tx of transactions) {
    if (tx.status !== 'posted') continue;
    if (tx.transactionType === 'income' || tx.transactionType === 'refund') inflowPaise += tx.amountPaise;
    else if (tx.transactionType === 'expense') outflowPaise += tx.amountPaise;
    else if (tx.transactionType === 'transfer') transferVolumePaise += tx.amountPaise;
  }

  return {
    inflowPaise,
    outflowPaise,
    netCashFlowPaise: inflowPaise - outflowPaise,
    transferVolumePaise,
  };
}

export interface PeriodComparison {
  currentIncomePaise: Paise;
  previousIncomePaise: Paise;
  currentExpensePaise: Paise;
  previousExpensePaise: Paise;
  expenseDeltaPct: number;
  incomeDeltaPct: number;
}

export function comparePeriods(
  transactions: readonly Transaction[],
  currentRange: DateRange,
  previousRange: DateRange,
): PeriodComparison {
  const cur = computeIncomeExpenseSummary(filterTransactionsByRange(transactions, currentRange));
  const prev = computeIncomeExpenseSummary(filterTransactionsByRange(transactions, previousRange));

  const pct = (c: number, p: number) => (p > 0 ? Math.round(((c - p) / p) * 1000) / 10 : c > 0 ? 100 : 0);

  return {
    currentIncomePaise: cur.incomePaise,
    previousIncomePaise: prev.incomePaise,
    currentExpensePaise: cur.netExpensePaise,
    previousExpensePaise: prev.netExpensePaise,
    expenseDeltaPct: pct(cur.netExpensePaise, prev.netExpensePaise),
    incomeDeltaPct: pct(cur.incomePaise, prev.incomePaise),
  };
}

export interface CategoryComparisonItem {
  categoryName: string;
  currentPaise: Paise;
  previousPaise: Paise;
  deltaPct: number;
}

export function compareCategorySpending(
  transactions: readonly Transaction[],
  currentRange: DateRange,
  previousRange: DateRange,
): CategoryComparisonItem[] {
  const curDist = getCategoryDistribution(filterTransactionsByRange(transactions, currentRange));
  const prevDist = getCategoryDistribution(filterTransactionsByRange(transactions, previousRange));
  const prevMap = new Map(prevDist.map((d) => [d.categoryName, d.amountPaise]));
  const allCats = new Set([...curDist.map((d) => d.categoryName), ...prevDist.map((d) => d.categoryName)]);

  return [...allCats].map((categoryName) => {
    const currentPaise = curDist.find((d) => d.categoryName === categoryName)?.amountPaise ?? 0;
    const previousPaise = prevMap.get(categoryName) ?? 0;
    const deltaPct =
      previousPaise > 0
        ? Math.round(((currentPaise - previousPaise) / previousPaise) * 1000) / 10
        : currentPaise > 0
          ? 100
          : 0;
    return { categoryName, currentPaise, previousPaise, deltaPct };
  });
}
