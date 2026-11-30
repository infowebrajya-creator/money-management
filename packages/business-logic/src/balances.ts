import type { Account, Paise, Transaction } from '@mymoney/shared-types';

/**
 * Computes the signed delta (in integer paise) that a single posted transaction
 * applies to a specific account. Voided transactions have zero effect.
 */
export function getTransactionAccountDeltaPaise(tx: Transaction, accountId: string): Paise {
  if (tx.status !== 'posted') return 0;

  if (tx.transactionType === 'transfer') {
    if (tx.accountId === accountId && tx.toAccountId === accountId) return 0;
    if (tx.accountId === accountId) return -tx.amountPaise;
    if (tx.toAccountId === accountId) return tx.amountPaise;
    return 0;
  }

  if (tx.accountId !== accountId) return 0;

  switch (tx.transactionType) {
    case 'income':
    case 'refund':
    case 'debt_borrowed':
      return tx.amountPaise;
    case 'expense':
    case 'debt_lent':
      return -tx.amountPaise;
    case 'adjustment':
      // Adjustments encode direction via paymentMethod/notes or signed convention:
      // positive adjustment uses categoryName 'Cash Surplus' / 'Balance Adjustment (+)'
      // negative adjustment uses 'Cash Shortage' / 'Balance Adjustment (-)'
      return tx.categoryName.includes('(-)') || tx.categoryName.toLowerCase().includes('shortage')
        ? -tx.amountPaise
        : tx.amountPaise;
    case 'debt_repayment':
      return tx.categoryName.toLowerCase().includes('received') ? tx.amountPaise : -tx.amountPaise;
    default:
      return 0;
  }
}

/**
 * Derives an account's current balance deterministically from its opening balance
 * and the posted transaction ledger.
 */
export function computeAccountBalancePaise(
  openingBalancePaise: Paise,
  accountId: string,
  transactions: readonly Transaction[],
): Paise {
  let balance = openingBalancePaise;
  for (const tx of transactions) {
    balance += getTransactionAccountDeltaPaise(tx, accountId);
  }
  return balance;
}

/**
 * Recomputes balances for all accounts from the single transaction ledger.
 */
export function computeAllAccountBalances(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
): Account[] {
  return accounts.map((acc) => ({
    ...acc,
    balancePaise: computeAccountBalancePaise(acc.openingBalancePaise, acc.id, transactions),
  }));
}

/**
 * Total financial balance across all non-archived accounts.
 */
export function computeTotalBalancePaise(accounts: readonly Account[]): Paise {
  return accounts
    .filter((a) => !a.isArchived)
    .reduce((sum, a) => sum + a.balancePaise, 0);
}

export interface CashLedgerSummary {
  openingCashPaise: Paise;
  cashReceivedPaise: Paise;
  cashWithdrawalsInPaise: Paise;
  cashExpensesPaise: Paise;
  cashDepositsOutPaise: Paise;
  cashAdjustmentsNetPaise: Paise;
  currentCashPaise: Paise;
}

/**
 * Computes a complete cash-ledger breakdown for a physical cash wallet account.
 */
export function computeCashLedgerSummary(
  cashAccount: Account,
  transactions: readonly Transaction[],
): CashLedgerSummary {
  let cashReceivedPaise = 0;
  let cashWithdrawalsInPaise = 0;
  let cashExpensesPaise = 0;
  let cashDepositsOutPaise = 0;
  let cashAdjustmentsNetPaise = 0;

  for (const tx of transactions) {
    if (tx.status !== 'posted') continue;
    if (tx.accountId !== cashAccount.id && tx.toAccountId !== cashAccount.id) continue;

    if (tx.transactionType === 'transfer') {
      if (tx.toAccountId === cashAccount.id) {
        cashWithdrawalsInPaise += tx.amountPaise;
      } else if (tx.accountId === cashAccount.id) {
        cashDepositsOutPaise += tx.amountPaise;
      }
    } else if (tx.transactionType === 'income' || tx.transactionType === 'refund') {
      cashReceivedPaise += tx.amountPaise;
    } else if (tx.transactionType === 'expense') {
      cashExpensesPaise += tx.amountPaise;
    } else if (tx.transactionType === 'adjustment') {
      cashAdjustmentsNetPaise += getTransactionAccountDeltaPaise(tx, cashAccount.id);
    }
  }

  const currentCashPaise = computeAccountBalancePaise(
    cashAccount.openingBalancePaise,
    cashAccount.id,
    transactions,
  );

  return {
    openingCashPaise: cashAccount.openingBalancePaise,
    cashReceivedPaise,
    cashWithdrawalsInPaise,
    cashExpensesPaise,
    cashDepositsOutPaise,
    cashAdjustmentsNetPaise,
    currentCashPaise,
  };
}

/**
 * Calculates the adjustment needed to reconcile a book balance to an actual counted balance.
 */
export function computeReconciliationDeltaPaise(
  bookBalancePaise: Paise,
  actualBalancePaise: Paise,
): { deltaPaise: Paise; direction: 'surplus' | 'shortage' | 'matched' } {
  const deltaPaise = actualBalancePaise - bookBalancePaise;
  if (deltaPaise > 0) return { deltaPaise, direction: 'surplus' };
  if (deltaPaise < 0) return { deltaPaise, direction: 'shortage' };
  return { deltaPaise: 0, direction: 'matched' };
}
