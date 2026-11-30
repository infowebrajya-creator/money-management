import type { Paise, Transaction, TransactionType } from '@mymoney/shared-types';

export interface TransactionFilter {
  search?: string;
  transactionType?: 'all' | TransactionType;
  categoryId?: string;
  accountId?: string;
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string;   // YYYY-MM-DD
  minAmountPaise?: Paise;
  maxAmountPaise?: Paise;
}

export function filterTransactions(
  transactions: readonly Transaction[],
  filter: TransactionFilter,
): Transaction[] {
  const q = filter.search?.trim().toLowerCase() ?? '';
  const fromTs = filter.dateFrom ? Date.parse(`${filter.dateFrom}T00:00:00+05:30`) : null;
  const toTs = filter.dateTo ? Date.parse(`${filter.dateTo}T23:59:59+05:30`) : null;

  return transactions.filter((tx) => {
    if (filter.transactionType && filter.transactionType !== 'all' && tx.transactionType !== filter.transactionType) {
      return false;
    }
    if (filter.categoryId && tx.categoryId !== filter.categoryId) {
      return false;
    }
    if (filter.accountId && tx.accountId !== filter.accountId && tx.toAccountId !== filter.accountId) {
      return false;
    }
    if (filter.minAmountPaise !== undefined && tx.amountPaise < filter.minAmountPaise) {
      return false;
    }
    if (filter.maxAmountPaise !== undefined && tx.amountPaise > filter.maxAmountPaise) {
      return false;
    }

    const txTs = Date.parse(tx.occurredAt);
    if (fromTs !== null && !Number.isNaN(fromTs) && txTs < fromTs) return false;
    if (toTs !== null && !Number.isNaN(toTs) && txTs > toTs) return false;

    if (q) {
      const hay = `${tx.merchantOrCounterparty} ${tx.categoryName} ${tx.notes ?? ''} ${tx.upiVpa ?? ''} ${tx.upiRefId ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

export function canEditTransaction(tx: Transaction): boolean {
  return tx.status === 'draft';
}

export function canDeleteTransaction(tx: Transaction): boolean {
  return tx.status === 'draft';
}

export function canReverseTransaction(tx: Transaction): boolean {
  return tx.status === 'posted';
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function paginateTransactions(
  transactions: readonly Transaction[],
  page = 1,
  pageSize = 25,
): PaginatedResult<Transaction> {
  const safePageSize = Math.max(1, pageSize);
  const total = transactions.length;
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safePageSize;
  return {
    items: transactions.slice(start, start + safePageSize),
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
  };
}

/**
 * Computes income, gross expense, refunds, and net expense from posted transactions.
 * Transfers are strictly excluded from both income and expenses.
 * Refunds are tracked separately and netted against gross expenses.
 */
export function computeIncomeExpenseSummary(transactions: readonly Transaction[]): {
  incomePaise: Paise;
  grossExpensePaise: Paise;
  refundPaise: Paise;
  netExpensePaise: Paise;
} {
  let incomePaise = 0;
  let grossExpensePaise = 0;
  let refundPaise = 0;

  for (const tx of transactions) {
    if (tx.status !== 'posted') continue;
    if (tx.transactionType === 'income') incomePaise += tx.amountPaise;
    else if (tx.transactionType === 'expense') grossExpensePaise += tx.amountPaise;
    else if (tx.transactionType === 'refund') refundPaise += tx.amountPaise;
    // 'transfer' is intentionally excluded
  }

  return {
    incomePaise,
    grossExpensePaise,
    refundPaise,
    netExpensePaise: Math.max(0, grossExpensePaise - refundPaise),
  };
}
