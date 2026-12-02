import type { Paise, PaymentMethod } from '@mymoney/shared-types';
import { computeCrossSourceFingerprint } from '../deduplication';
import { createUuid } from '../uuid';
import { SQLITE_SCHEMA_SQL, type SqliteDriver, type SyncStatus } from './sqlite-schema';

export interface NetworkMonitor {
  isOnline(): boolean;
}

export interface OfflineAccountRow {
  id: string;
  user_id: string;
  name: string;
  account_type: string;
  opening_balance_paise: number;
  balance_paise: number;
  is_archived: number;
  updated_at: string;
}

export interface OfflineTransactionRow {
  id: string;
  user_id: string;
  account_id: string;
  to_account_id: string | null;
  transaction_type: 'income' | 'expense' | 'transfer' | 'refund' | 'adjustment';
  amount_paise: Paise;
  payment_method: PaymentMethod;
  merchant_or_counterparty: string;
  category_name: string;
  notes: string | null;
  occurred_at: string;
  status: 'draft' | 'posted' | 'voided';
  sync_status: SyncStatus;
  idempotency_key: string;
  fingerprint_hash: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface SyncQueueRow {
  operation_id: string;
  user_id: string;
  entity_type: string;
  entity_id: string;
  operation_type: 'CREATE' | 'UPDATE';
  payload_json: string;
  idempotency_key: string;
  status: SyncStatus;
  retry_count: number;
  next_retry_at: string | null;
  last_error: string | null;
  conflict_json: string | null;
}

export type RemoteSyncResult =
  | { outcome: 'synced' }
  | { outcome: 'duplicate_confirmed' }
  | { outcome: 'transient_error'; message: string }
  | { outcome: 'conflict'; serverSnapshot: Record<string, unknown>; reason: string };

export interface SyncRemoteTransport {
  pushOperation(op: SyncQueueRow): Promise<RemoteSyncResult>;
}

export interface SyncSummaryCounts {
  synced: number;
  pending: number;
  failed: number;
  retrying: number;
  conflict: number;
}

export class OfflineSyncEngine {
  constructor(
    private readonly db: SqliteDriver,
    private readonly network: NetworkMonitor,
    private readonly remote: SyncRemoteTransport,
    private readonly maxRetries = 3,
  ) {
    this.db.exec(SQLITE_SCHEMA_SQL);
  }

  cacheAccounts(
    userId: string,
    accounts: { id: string; name: string; accountType: string; openingBalancePaise: Paise; balancePaise: Paise; isArchived?: boolean }[],
  ): void {
    const now = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      for (const acc of accounts) {
        this.db.run(
          `INSERT INTO cached_accounts (id, user_id, name, account_type, opening_balance_paise, balance_paise, is_archived, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET
             name = excluded.name,
             balance_paise = excluded.balance_paise,
             is_archived = excluded.is_archived,
             updated_at = excluded.updated_at`,
          [acc.id, userId, acc.name, acc.accountType, acc.openingBalancePaise, acc.balancePaise, acc.isArchived ? 1 : 0, now],
        );
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  getCachedAccounts(userId: string): OfflineAccountRow[] {
    return this.db.all<OfflineAccountRow>(
      `SELECT * FROM cached_accounts WHERE user_id = ? AND is_archived = 0 ORDER BY name ASC`,
      [userId],
    );
  }

  /**
   * Records an expense, income, or cash transaction locally in SQLite and enqueues
   * an idempotent sync operation atomically.
   */
  addOfflineTransaction(input: {
    userId: string;
    accountId: string;
    transactionType: 'income' | 'expense' | 'refund';
    amountPaise: Paise;
    paymentMethod: PaymentMethod;
    merchantOrCounterparty: string;
    categoryName: string;
    notes?: string;
    occurredAt?: string;
  }): { transaction: OfflineTransactionRow; operationId: string } {
    if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
      throw new Error('Amount must be positive integer paise');
    }

    const txId = createUuid();
    const operationId = createUuid();
    const idempotencyKey = `op-${operationId}`;
    const occurredAt = input.occurredAt ?? new Date().toISOString();
    const now = new Date().toISOString();
    const fingerprintHash = computeCrossSourceFingerprint({
      userId: input.userId,
      accountId: input.accountId,
      amountPaise: input.amountPaise,
      merchantOrCounterparty: input.merchantOrCounterparty,
      occurredAt,
    });

    const row: OfflineTransactionRow = {
      id: txId,
      user_id: input.userId,
      account_id: input.accountId,
      to_account_id: null,
      transaction_type: input.transactionType,
      amount_paise: input.amountPaise,
      payment_method: input.paymentMethod,
      merchant_or_counterparty: input.merchantOrCounterparty,
      category_name: input.categoryName,
      notes: input.notes ?? null,
      occurred_at: occurredAt,
      status: 'posted',
      sync_status: 'pending',
      idempotency_key: idempotencyKey,
      fingerprint_hash: fingerprintHash,
      version: 1,
      created_at: now,
      updated_at: now,
    };

    this.db.exec('BEGIN');
    try {
      this.db.run(
        `INSERT INTO local_transactions (
          id, user_id, account_id, to_account_id, transaction_type, amount_paise,
          payment_method, merchant_or_counterparty, category_name, notes, occurred_at,
          status, sync_status, idempotency_key, fingerprint_hash, version, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          row.id, row.user_id, row.account_id, row.to_account_id, row.transaction_type,
          row.amount_paise, row.payment_method, row.merchant_or_counterparty, row.category_name,
          row.notes, row.occurred_at, row.status, row.sync_status, row.idempotency_key,
          row.fingerprint_hash, row.version, row.created_at, row.updated_at,
        ],
      );

      this.db.run(
        `INSERT INTO sync_queue (
          operation_id, user_id, entity_type, entity_id, operation_type, payload_json,
          idempotency_key, status, retry_count, created_at, updated_at
        ) VALUES (?, ?, 'transaction', ?, 'CREATE', ?, ?, 'pending', 0, ?, ?)`,
        [operationId, input.userId, txId, JSON.stringify(row), idempotencyKey, now, now],
      );
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return { transaction: row, operationId };
  }

  /**
   * Edits an eligible pending/failed offline record.
   * Never silently overwrites synced records.
   */
  editPendingTransaction(
    userId: string,
    transactionId: string,
    updates: { amountPaise?: Paise; merchantOrCounterparty?: string; notes?: string },
  ): OfflineTransactionRow {
    const existing = this.db.get<OfflineTransactionRow>(
      `SELECT * FROM local_transactions WHERE id = ? AND user_id = ?`,
      [transactionId, userId],
    );
    if (!existing) throw new Error('Transaction not found');
    if (existing.sync_status === 'synced') {
      throw new Error('Cannot silently overwrite a synced financial record; use reversal or adjustment');
    }

    const nextAmount = updates.amountPaise ?? existing.amount_paise;
    const nextMerchant = updates.merchantOrCounterparty ?? existing.merchant_or_counterparty;
    const nextNotes = updates.notes ?? existing.notes;
    const now = new Date().toISOString();

    this.db.exec('BEGIN');
    try {
      this.db.run(
        `UPDATE local_transactions
         SET amount_paise = ?, merchant_or_counterparty = ?, notes = ?, version = version + 1, updated_at = ?
         WHERE id = ? AND user_id = ?`,
        [nextAmount, nextMerchant, nextNotes, now, transactionId, userId],
      );
      const updated = this.db.get<OfflineTransactionRow>(
        `SELECT * FROM local_transactions WHERE id = ? AND user_id = ?`,
        [transactionId, userId],
      )!;
      this.db.run(
        `UPDATE sync_queue SET payload_json = ?, updated_at = ? WHERE entity_id = ? AND user_id = ? AND status IN ('pending', 'failed', 'retrying')`,
        [JSON.stringify(updated), now, transactionId, userId],
      );
      this.db.exec('COMMIT');
      return updated;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  getRecentTransactions(userId: string, limit = 20): OfflineTransactionRow[] {
    return this.db.all<OfflineTransactionRow>(
      `SELECT * FROM local_transactions WHERE user_id = ? ORDER BY occurred_at DESC LIMIT ?`,
      [userId, limit],
    );
  }

  getSyncQueue(userId: string): SyncQueueRow[] {
    return this.db.all<SyncQueueRow>(
      `SELECT * FROM sync_queue WHERE user_id = ? ORDER BY created_at ASC`,
      [userId],
    );
  }

  getSyncSummary(userId: string): SyncSummaryCounts {
    const rows = this.db.all<{ sync_status: SyncStatus; cnt: number }>(
      `SELECT sync_status, count(*) as cnt FROM local_transactions WHERE user_id = ? GROUP BY sync_status`,
      [userId],
    );
    const counts: SyncSummaryCounts = { synced: 0, pending: 0, failed: 0, retrying: 0, conflict: 0 };
    for (const r of rows) {
      counts[r.sync_status] = Number(r.cnt);
    }
    return counts;
  }

  async syncPending(userId: string): Promise<SyncSummaryCounts> {
    if (!this.network.isOnline()) {
      return this.getSyncSummary(userId);
    }

    const queue = this.db.all<SyncQueueRow>(
      `SELECT * FROM sync_queue WHERE user_id = ? AND status IN ('pending', 'retrying') ORDER BY created_at ASC`,
      [userId],
    );

    for (const op of queue) {
      if (!this.network.isOnline()) break;

      const now = new Date().toISOString();
      const res = await this.remote.pushOperation(op);

      if (res.outcome === 'synced' || res.outcome === 'duplicate_confirmed') {
        this.updateStatus(op.operation_id, op.entity_id, 'synced', op.retry_count, null, null, now);
      } else if (res.outcome === 'conflict') {
        this.updateStatus(
          op.operation_id,
          op.entity_id,
          'conflict',
          op.retry_count,
          res.reason,
          JSON.stringify(res.serverSnapshot),
          now,
        );
      } else {
        const nextRetry = op.retry_count + 1;
        const nextStatus: SyncStatus = nextRetry >= this.maxRetries ? 'failed' : 'retrying';
        this.updateStatus(op.operation_id, op.entity_id, nextStatus, nextRetry, res.message, null, now);
      }
    }

    return this.getSyncSummary(userId);
  }

  async retryFailed(userId: string): Promise<SyncSummaryCounts> {
    const now = new Date().toISOString();
    this.db.run(
      `UPDATE sync_queue SET status = 'retrying', retry_count = 0, updated_at = ? WHERE user_id = ? AND status = 'failed'`,
      [now, userId],
    );
    this.db.run(
      `UPDATE local_transactions SET sync_status = 'retrying', updated_at = ? WHERE user_id = ? AND sync_status = 'failed'`,
      [now, userId],
    );
    return this.syncPending(userId);
  }

  resolveConflictKeepServer(userId: string, operationId: string): void {
    const op = this.db.get<SyncQueueRow>(
      `SELECT * FROM sync_queue WHERE operation_id = ? AND user_id = ?`,
      [operationId, userId],
    );
    if (!op) return;
    const now = new Date().toISOString();
    this.updateStatus(op.operation_id, op.entity_id, 'synced', op.retry_count, 'Resolved: kept server version', null, now);
  }

  private updateStatus(
    operationId: string,
    entityId: string,
    status: SyncStatus,
    retryCount: number,
    lastError: string | null,
    conflictJson: string | null,
    now: string,
  ): void {
    this.db.exec('BEGIN');
    try {
      this.db.run(
        `UPDATE sync_queue SET status = ?, retry_count = ?, last_error = ?, conflict_json = ?, updated_at = ? WHERE operation_id = ?`,
        [status, retryCount, lastError, conflictJson, now, operationId],
      );
      this.db.run(
        `UPDATE local_transactions SET sync_status = ?, updated_at = ? WHERE id = ?`,
        [status, now, entityId],
      );
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }
}
