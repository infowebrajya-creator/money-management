import type { Account, Paise, Transaction } from '@mymoney/shared-types';
import { computeAllAccountBalances } from './balances';
import {
  filterTransactionsByRange,
  getCategoryDistribution,
  getMonthlyExpenseSeries,
  resolveDateFilterRange,
  type UpcomingBill,
} from './analytics';
import { computeIncomeExpenseSummary } from './transactions';

export interface AiAssistantContext {
  authenticatedUserId: string;
  accounts: readonly Account[];
  transactions: readonly Transaction[];
  upcomingBills: readonly UpcomingBill[];
  now?: Date;
}

export interface AiAssistantResponse {
  answer: string;
  analysedPeriod: string;
  dataCompletenessNote?: string;
  requiresConfirmation?: boolean;
  executedTransaction: false;
}

const formatInr = (paise: Paise) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);

const ACTION_INTENT_REGEX = /\b(add|create|record|pay|send|transfer|delete|void)\b/i;

/**
 * Grounded, read-only AI Financial Assistant.
 * - Uses only the authenticated user's database-backed records.
 * - Never receives DB credentials or service-role keys.
 * - Never invents financial figures.
 * - Always states the analysed period and any incomplete/uncertain data.
 * - Never executes transactions without explicit user confirmation.
 */
export function answerFinancialQuery(
  question: string,
  ctx: AiAssistantContext,
): AiAssistantResponse {
  if (!ctx.authenticatedUserId) {
    return {
      answer: 'Authentication is required to access your financial records.',
      analysedPeriod: 'None',
      executedTransaction: false,
    };
  }

  const now = ctx.now ?? new Date();
  const q = question.trim().toLowerCase();
  const posted = ctx.transactions.filter((t) => t.status === 'posted');
  const draftCount = ctx.transactions.filter((t) => t.status === 'draft').length;
  const incompleteNote =
    draftCount > 0
      ? `Note: ${draftCount} draft transaction(s) are excluded until posted.`
      : undefined;

  // Guard: never execute transactions through AI without explicit user confirmation
  if (ACTION_INTENT_REGEX.test(q) && !q.includes('how much') && !q.includes('what')) {
    return {
      answer:
        'I cannot execute or modify financial transactions automatically. Please review and confirm the details in the Transaction Form before posting.',
      analysedPeriod: 'N/A (Action Confirmation Required)',
      requiresConfirmation: true,
      executedTransaction: false,
    };
  }

  // 1. "What is my current cash balance?"
  if (q.includes('cash balance') || q.includes('cash in hand')) {
    const accounts = computeAllAccountBalances(ctx.accounts, posted);
    const cashAccounts = accounts.filter((a) => !a.isArchived && a.accountType === 'cash_wallet');
    const cashPaise = cashAccounts.reduce((s, a) => s + a.balancePaise, 0);
    return {
      answer:
        cashAccounts.length === 0
          ? 'No physical cash wallet account was found in your profile.'
          : `Your current physical cash balance is ${formatInr(cashPaise)} across ${cashAccounts.length} cash wallet(s).`,
      analysedPeriod: `As of ${now.toISOString().slice(0, 10)} (IST)`,
      dataCompletenessNote: incompleteNote,
      executedTransaction: false,
    };
  }

  // 2. "What are my upcoming recurring payments?"
  if (q.includes('upcoming') || q.includes('recurring') || q.includes('bills')) {
    if (ctx.upcomingBills.length === 0) {
      return {
        answer: 'You have no active upcoming recurring bills recorded.',
        analysedPeriod: `From ${now.toISOString().slice(0, 10)} onwards`,
        dataCompletenessNote: 'Only active recurring rules in your database are included.',
        executedTransaction: false,
      };
    }
    const totalBills = ctx.upcomingBills.reduce((s, b) => s + b.amountPaise, 0);
    const listText = ctx.upcomingBills
      .map((b) => `${b.title} (${formatInr(b.amountPaise)} due ${b.dueDate})`)
      .join('; ');
    return {
      answer: `You have ${ctx.upcomingBills.length} upcoming recurring payment(s) totaling ${formatInr(totalBills)}: ${listText}.`,
      analysedPeriod: `Upcoming from ${now.toISOString().slice(0, 10)} (IST)`,
      dataCompletenessNote: incompleteNote,
      executedTransaction: false,
    };
  }

  // 3. "Compare my last three months."
  if (q.includes('three months') || q.includes('3 months') || q.includes('compare')) {
    const series = getMonthlyExpenseSeries(posted).slice(-3);
    if (series.length === 0) {
      return {
        answer: 'There are no posted transactions available to compare the last three months.',
        analysedPeriod: 'Last 3 months (IST)',
        dataCompletenessNote: 'No posted income or expense records found.',
        executedTransaction: false,
      };
    }
    const summary = series
      .map((m) => `${m.label}: Income ${formatInr(m.incomePaise)}, Expense ${formatInr(m.expensePaise)}, Savings ${formatInr(m.savingsPaise)}`)
      .join(' | ');
    return {
      answer: `Last ${series.length} month(s) comparison: ${summary}.`,
      analysedPeriod: `${series[0]!.label} to ${series[series.length - 1]!.label} (IST)`,
      dataCompletenessNote: series.length < 3 ? `Only ${series.length} month(s) of data exist in your ledger.` : incompleteNote,
      executedTransaction: false,
    };
  }

  // 4. "How much did I save this year?"
  if (q.includes('save this year') || q.includes('saved this year') || q.includes('yearly savings')) {
    const yearRange = resolveDateFilterRange('this_year', now);
    const yearTxs = filterTransactionsByRange(posted, yearRange);
    const { incomePaise, netExpensePaise } = computeIncomeExpenseSummary(yearTxs);
    const savingsPaise = incomePaise - netExpensePaise;
    return {
      answer: `Your net savings this year is ${formatInr(savingsPaise)} (Income ${formatInr(incomePaise)} minus Net Expenses ${formatInr(netExpensePaise)}).`,
      analysedPeriod: `${yearRange.fromIso.slice(0, 10)} to ${yearRange.toIso.slice(0, 10)} (IST)`,
      dataCompletenessNote: incompleteNote,
      executedTransaction: false,
    };
  }

  // 5. "Which category has the highest expenses?"
  if (q.includes('highest') || q.includes('top category')) {
    const monthRange = resolveDateFilterRange('this_month', now);
    const monthTxs = filterTransactionsByRange(posted, monthRange);
    const dist = getCategoryDistribution(monthTxs);
    const top = dist[0];
    if (!top) {
      return {
        answer: 'No posted expenses were found for this month.',
        analysedPeriod: `${monthRange.fromIso.slice(0, 10)} to ${monthRange.toIso.slice(0, 10)} (IST)`,
        dataCompletenessNote: 'No expense records exist in this period.',
        executedTransaction: false,
      };
    }
    return {
      answer: `Your highest expense category this month is ${top.categoryName} at ${formatInr(top.amountPaise)} (${top.pct}% of monthly spending).`,
      analysedPeriod: `${monthRange.fromIso.slice(0, 10)} to ${monthRange.toIso.slice(0, 10)} (IST)`,
      dataCompletenessNote: incompleteNote,
      executedTransaction: false,
    };
  }

  // 6. "How much did I spend on <category>?" (e.g. petrol, food, groceries)
  const onMatch = q.match(/spend on ([a-z &]+)/i);
  if (onMatch?.[1]) {
    const targetCat = onMatch[1].replace(/[?.,]/g, '').trim().toLowerCase();
    const monthRange = resolveDateFilterRange('this_month', now);
    const monthTxs = filterTransactionsByRange(posted, monthRange).filter(
      (t) =>
        t.transactionType === 'expense' &&
        (t.categoryName.toLowerCase().includes(targetCat) ||
          t.merchantOrCounterparty.toLowerCase().includes(targetCat)),
    );
    const totalPaise = monthTxs.reduce((s, t) => s + t.amountPaise, 0);
    return {
      answer:
        monthTxs.length === 0
          ? `You have ₹0.00 in posted expenses matching "${targetCat}" this month.`
          : `You spent ${formatInr(totalPaise)} on "${targetCat}" across ${monthTxs.length} transaction(s) this month.`,
      analysedPeriod: `${monthRange.fromIso.slice(0, 10)} to ${monthRange.toIso.slice(0, 10)} (IST)`,
      dataCompletenessNote:
        monthTxs.length === 0
          ? `No posted transactions matched "${targetCat}" in this period.`
          : incompleteNote,
      executedTransaction: false,
    };
  }

  // 7. Default / "How much did I spend this month?"
  const monthRange = resolveDateFilterRange('this_month', now);
  const monthTxs = filterTransactionsByRange(posted, monthRange);
  const { netExpensePaise, refundPaise } = computeIncomeExpenseSummary(monthTxs);
  return {
    answer: `Your net spending this month is ${formatInr(netExpensePaise)}${refundPaise > 0 ? ` (after ${formatInr(refundPaise)} in refunds; self-transfers excluded)` : ''}.`,
    analysedPeriod: `${monthRange.fromIso.slice(0, 10)} to ${monthRange.toIso.slice(0, 10)} (IST)`,
    dataCompletenessNote: incompleteNote,
    executedTransaction: false,
  };
}
