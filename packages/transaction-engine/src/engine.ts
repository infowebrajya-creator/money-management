import type { Paise } from '@mymoney/shared-types';
import { computeCrossSourceFingerprint, findDuplicateTransaction } from './deduplication';
import type {
  AccountStatement,
  AuditEntry,
  EngineAccount,
  EngineTransaction,
  StatementLine,
  SubmitTransactionInput,
} from './types';

export class TransactionEngineError extends Error {
  constructor(
    public readonly code:
      | 'UNAUTHORIZED'
      | 'ACCOUNT_NOT_FOUND'
      | 'INVALID_AMOUNT'
      | 'INVALID_TRANSFER'
      | 'DUPLICATE_TRANSACTION'
      | 'CANNOT_REVERSE',
    message: string,
  ) {
    super(message);
    this.name = 'TransactionEngineError';
  }
}

/**
 * Central Transaction Processing Engine for MY MONEY.
 * Guarantees atomicity, idempotency, cross-source duplicate prevention,
 * linked transfer legs, immutable audit trails, and a single balance source of truth.
 */
export class TransactionEngine {
  private accounts = new Map<string, EngineAccount>();
  private transactions: EngineTransaction[] = [];
  private idempotencyIndex = new Map<string, EngineTransaction[]>();
  private auditLog: AuditEntry[] = [];
  private mutexChain: Promise<void> = Promise.resolve();

  constructor(initialAccounts: readonly EngineAccount[] = []) {
    for (const acc of initialAccounts) {
      this.accounts.set(acc.id, { ...acc });
    }
  }

  private runSerialized<T>(fn: () => T | Promise<T>): Promise<T> {
    const next = this.mutexChain.then(fn, fn);
    this.mutexChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  registerAccount(account: EngineAccount): void {
    this.accounts.set(account.id, { ...account });
  }

  /**
   * Processes any supported transaction (income, expense, transfer, refund, adjustment)
   * atomically with idempotency, duplicate detection, and audit logging.
   */
  async process(input: SubmitTransactionInput): Promise<EngineTransaction[]> {
    return this.runSerialized(() => {
      if (!input.userId) {
        throw new TransactionEngineError('UNAUTHORIZED', 'Authenticated userId is required');
      }
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new TransactionEngineError('INVALID_AMOUNT', 'Amount must be positive integer paise');
      }

      // 1. Idempotency check (retry-safe)
      const idemComposite = `${input.userId}:${input.idempotencyKey}`;
      const existingByIdem = this.idempotencyIndex.get(idemComposite);
      if (existingByIdem) {
        return existingByIdem;
      }

      // 2. Ownership & account validation
      const sourceAcc = this.accounts.get(input.accountId);
      if (!sourceAcc || sourceAcc.userId !== input.userId || sourceAcc.isArchived) {
        throw new TransactionEngineError('ACCOUNT_NOT_FOUND', 'Source account not found or unauthorized');
      }

      // 3. Cross-source duplicate detection
      const duplicate = findDuplicateTransaction(
        {
          userId: input.userId,
          accountId: input.accountId,
          amountPaise: input.amountPaise,
          merchantOrCounterparty: input.merchantOrCounterparty,
          occurredAt: input.occurredAt,
          externalRef: input.externalRef,
          source: input.source,
        },
        this.transactions,
      );
      if (duplicate) {
        this.appendAudit(input.userId, duplicate.id, 'DUPLICATE_REJECTED', `Duplicate blocked from source ${input.source}`);
        throw new TransactionEngineError(
          'DUPLICATE_TRANSACTION',
          `Duplicate transaction detected (matches ${duplicate.id})`,
        );
      }

      const nowIso = new Date().toISOString();
      const fingerprintHash = computeCrossSourceFingerprint({
        userId: input.userId,
        accountId: input.accountId,
        amountPaise: input.amountPaise,
        merchantOrCounterparty: input.merchantOrCounterparty,
        occurredAt: input.occurredAt,
        externalRef: input.externalRef,
      });

      // 4. Atomic Transfer Engine (linked debit + credit entries)
      if (input.transactionType === 'transfer') {
        if (!input.toAccountId || input.toAccountId === input.accountId) {
          throw new TransactionEngineError('INVALID_TRANSFER', 'Transfer requires a distinct destination account');
        }
        const destAcc = this.accounts.get(input.toAccountId);
        if (!destAcc || destAcc.userId !== input.userId || destAcc.isArchived) {
          // Entire transfer rolls back: nothing pushed to transactions or auditLog
          throw new TransactionEngineError('INVALID_TRANSFER', 'Destination account not found or archived; transfer rolled back');
        }

        const transferGroupId = globalThis.crypto.randomUUID();
        const debitLeg: EngineTransaction = {
          id: globalThis.crypto.randomUUID(),
          userId: input.userId,
          accountId: sourceAcc.id,
          toAccountId: destAcc.id,
          transferGroupId,
          transferLeg: 'debit',
          transactionType: 'transfer',
          amountPaise: input.amountPaise,
          currencyCode: 'INR',
          paymentMethod: input.paymentMethod,
          externalRef: input.externalRef,
          merchantOrCounterparty: input.merchantOrCounterparty || `Transfer to ${destAcc.name}`,
          categoryName: 'Transfer Out',
          notes: input.notes,
          occurredAt: input.occurredAt,
          status: 'posted',
          source: input.source,
          idempotencyKey: input.idempotencyKey,
          fingerprintHash,
          createdAt: nowIso,
        };

        const creditLeg: EngineTransaction = {
          id: globalThis.crypto.randomUUID(),
          userId: input.userId,
          accountId: destAcc.id,
          toAccountId: sourceAcc.id,
          transferGroupId,
          transferLeg: 'credit',
          transactionType: 'transfer',
          amountPaise: input.amountPaise,
          currencyCode: 'INR',
          paymentMethod: input.paymentMethod,
          externalRef: input.externalRef,
          merchantOrCounterparty: input.merchantOrCounterparty || `Transfer from ${sourceAcc.name}`,
          categoryName: 'Transfer In',
          notes: input.notes,
          occurredAt: input.occurredAt,
          status: 'posted',
          source: input.source,
          idempotencyKey: `${input.idempotencyKey}:credit`,
          fingerprintHash: `${fingerprintHash}:credit`,
          createdAt: nowIso,
        };

        const committed = [debitLeg, creditLeg];
        this.transactions.push(...committed);
        this.idempotencyIndex.set(idemComposite, committed);
        this.appendAudit(input.userId, debitLeg.id, 'CREATE', `Transfer debit ${sourceAcc.name} -> ${destAcc.name}`);
        this.appendAudit(input.userId, creditLeg.id, 'CREATE', `Transfer credit ${destAcc.name} <- ${sourceAcc.name}`);
        return committed;
      }

      // 5. Single-account operations (income, expense, refund, adjustment)
      const entry: EngineTransaction = {
        id: globalThis.crypto.randomUUID(),
        userId: input.userId,
        accountId: sourceAcc.id,
        transactionType: input.transactionType,
        amountPaise: input.amountPaise,
        currencyCode: 'INR',
        paymentMethod: input.paymentMethod,
        externalRef: input.externalRef,
        merchantOrCounterparty: input.merchantOrCounterparty,
        categoryName:
          input.transactionType === 'adjustment' && input.adjustmentDirection === 'shortage'
            ? 'Balance Shortage (-)'
            : input.categoryName,
        notes: input.notes,
        occurredAt: input.occurredAt,
        status: 'posted',
        source: input.source,
        idempotencyKey: input.idempotencyKey,
        fingerprintHash,
        createdAt: nowIso,
      };

      const committed = [entry];
      this.transactions.push(entry);
      this.idempotencyIndex.set(idemComposite, committed);
      this.appendAudit(input.userId, entry.id, 'CREATE', `${input.transactionType} ${input.amountPaise} paise`);
      return committed;
    });
  }

  /**
   * Reverses a posted transaction without silently overwriting history.
   * Creates compensating reversal entry/entries and preserves an immutable audit log.
   */
  async reverse(userId: string, transactionId: string, reason: string): Promise<EngineTransaction[]> {
    return this.runSerialized(() => {
      const target = this.transactions.find((t) => t.id === transactionId && t.userId === userId);
      if (!target || target.status !== 'posted') {
        throw new TransactionEngineError('CANNOT_REVERSE', 'Posted transaction not found');
      }

      const targetsToReverse =
        target.transactionType === 'transfer' && target.transferGroupId
          ? this.transactions.filter((t) => t.transferGroupId === target.transferGroupId && t.status === 'posted')
          : [target];

      const reversals: EngineTransaction[] = [];
      const nowIso = new Date().toISOString();

      for (const leg of targetsToReverse) {
        const reversalType =
          leg.transactionType === 'expense'
            ? 'refund'
            : leg.transactionType === 'income'
              ? 'expense'
              : leg.transactionType === 'refund'
                ? 'expense'
                : 'transfer';

        const rev: EngineTransaction = {
          id: globalThis.crypto.randomUUID(),
          userId,
          accountId: leg.accountId,
          toAccountId: leg.toAccountId,
          transferGroupId: leg.transferGroupId,
          transferLeg: leg.transferLeg === 'debit' ? 'credit' : leg.transferLeg === 'credit' ? 'debit' : undefined,
          relatedTransactionId: leg.id,
          transactionType: reversalType,
          amountPaise: leg.amountPaise,
          currencyCode: 'INR',
          paymentMethod: leg.paymentMethod,
          merchantOrCounterparty: `Reversal: ${leg.merchantOrCounterparty}`,
          categoryName: 'Reversal',
          notes: reason,
          occurredAt: nowIso,
          status: 'posted',
          source: 'manual',
          idempotencyKey: `rev-${leg.id}`,
          fingerprintHash: `rev-${leg.id}`,
          createdAt: nowIso,
        };
        reversals.push(rev);
        this.transactions.push(rev);
        this.appendAudit(userId, leg.id, 'REVERSE', `Reversed by ${rev.id}: ${reason}`);
      }

      return reversals;
    });
  }

  private signedDelta(tx: EngineTransaction): Paise {
    if (tx.status !== 'posted') return 0;
    switch (tx.transactionType) {
      case 'income':
      case 'refund':
        return tx.amountPaise;
      case 'expense':
        return -tx.amountPaise;
      case 'transfer':
        return tx.transferLeg === 'credit' ? tx.amountPaise : -tx.amountPaise;
      case 'adjustment':
        return tx.categoryName.includes('(-)') ? -tx.amountPaise : tx.amountPaise;
    }
  }

  getCurrentBalancePaise(accountId: string): Paise {
    return this.getHistoricalBalancePaise(accountId, '9999-12-31T23:59:59Z');
  }

  getHistoricalBalancePaise(accountId: string, asOfIso: string): Paise {
    const acc = this.accounts.get(accountId);
    if (!acc) throw new TransactionEngineError('ACCOUNT_NOT_FOUND', `Account ${accountId} not found`);
    const cutoff = Date.parse(asOfIso);
    let bal = acc.openingBalancePaise;
    for (const tx of this.transactions) {
      if (tx.accountId === accountId && Date.parse(tx.occurredAt) <= cutoff) {
        bal += this.signedDelta(tx);
      }
    }
    return bal;
  }

  getAccountStatement(accountId: string, fromIso: string, toIso: string): AccountStatement {
    const acc = this.accounts.get(accountId);
    if (!acc) throw new TransactionEngineError('ACCOUNT_NOT_FOUND', `Account ${accountId} not found`);

    const fromTs = Date.parse(fromIso);
    const toTs = Date.parse(toIso);
    let running = acc.openingBalancePaise;
    const lines: StatementLine[] = [];

    const sorted = [...this.transactions]
      .filter((t) => t.accountId === accountId && t.status === 'posted')
      .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));

    for (const tx of sorted) {
      const ts = Date.parse(tx.occurredAt);
      const delta = this.signedDelta(tx);
      if (ts < fromTs) {
        running += delta;
      } else if (ts <= toTs) {
        if (lines.length === 0) {
          // opening balance before first in-range tx
        }
        running += delta;
        lines.push({ transaction: tx, signedDeltaPaise: delta, runningBalancePaise: running });
      }
    }

    const openingInPeriod =
      lines.length > 0 ? lines[0]!.runningBalancePaise - lines[0]!.signedDeltaPaise : running;

    return {
      accountId,
      openingBalancePaise: openingInPeriod,
      closingBalancePaise: running,
      lines,
    };
  }

  getTotalAssetsPaise(userId: string): Paise {
    let total = 0;
    for (const acc of this.accounts.values()) {
      if (acc.userId === userId && !acc.isArchived) {
        total += this.getCurrentBalancePaise(acc.id);
      }
    }
    return total;
  }

  getNetCashFlowPaise(userId: string, fromIso: string, toIso: string): Paise {
    const fromTs = Date.parse(fromIso);
    const toTs = Date.parse(toIso);
    let net = 0;
    for (const tx of this.transactions) {
      if (tx.userId !== userId || tx.status !== 'posted') continue;
      const ts = Date.parse(tx.occurredAt);
      if (ts < fromTs || ts > toTs) continue;
      if (tx.transactionType === 'income' || tx.transactionType === 'refund') net += tx.amountPaise;
      else if (tx.transactionType === 'expense') net -= tx.amountPaise;
      // transfers excluded from net cash flow
    }
    return net;
  }

  getAuditLog(userId: string): AuditEntry[] {
    return this.auditLog.filter((a) => a.userId === userId);
  }

  private appendAudit(userId: string, transactionId: string, action: AuditEntry['action'], details: string): void {
    this.auditLog.push({
      id: globalThis.crypto.randomUUID(),
      userId,
      transactionId,
      action,
      details,
      occurredAt: new Date().toISOString(),
    });
  }
}
