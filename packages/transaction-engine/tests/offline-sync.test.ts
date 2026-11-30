import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import {
  OfflineSyncEngine,
  type NetworkMonitor,
  type RemoteSyncResult,
  type SqliteDriver,
  type SyncQueueRow,
  type SyncRemoteTransport,
} from '../src/index';

function createNodeSqliteDriver(dbPath: string): { driver: SqliteDriver; close: () => void } {
  const db = new DatabaseSync(dbPath);
  const driver: SqliteDriver = {
    exec: (sql) => db.exec(sql),
    run: (sql, params = []) => {
      db.prepare(sql).run(...(params as (string | number | null)[]));
    },
    get: <T,>(sql: string, params = []) =>
      db.prepare(sql).get(...(params as (string | number | null)[])) as T | undefined,
    all: <T,>(sql: string, params = []) =>
      db.prepare(sql).all(...(params as (string | number | null)[])) as T[],
  };
  return { driver, close: () => db.close() };
}

class ToggleNetwork implements NetworkMonitor {
  constructor(private online: boolean) {}
  isOnline() {
    return this.online;
  }
  setOnline(val: boolean) {
    this.online = val;
  }
}

class MockSupabaseRemote implements SyncRemoteTransport {
  public serverRecords = new Map<string, SyncQueueRow>();
  public failNextCount = 0;
  public forceConflict = false;

  async pushOperation(op: SyncQueueRow): Promise<RemoteSyncResult> {
    if (this.failNextCount > 0) {
      this.failNextCount--;
      return { outcome: 'transient_error', message: '503 Service Unavailable' };
    }
    if (this.forceConflict) {
      return {
        outcome: 'conflict',
        serverSnapshot: { id: op.entity_id, version: 99 },
        reason: 'Server version mismatch',
      };
    }
    if (this.serverRecords.has(op.idempotency_key)) {
      return { outcome: 'duplicate_confirmed' };
    }
    this.serverRecords.set(op.idempotency_key, op);
    return { outcome: 'synced' };
  }
}

describe('Offline-First SQLite & Sync Engine — Full 8-Step Lifecycle', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs) {
      rmSync(dir, { recursive: true, force: true });
    }
    tempDirs.length = 0;
  });

  it('1-8: creates offline, closes & reopens SQLite, restores internet, retries failed requests, and prevents duplicates', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mymoney-sqlite-'));
    tempDirs.push(dir);
    const dbPath = join(dir, 'mymoney.db');
    const USER_ID = 'user-aarav';

    // 1. Create transaction offline (with cached accounts)
    const network1 = new ToggleNetwork(false);
    const remote = new MockSupabaseRemote();
    const session1 = createNodeSqliteDriver(dbPath);
    const engine1 = new OfflineSyncEngine(session1.driver, network1, remote, 2);

    engine1.cacheAccounts(USER_ID, [
      { id: 'acc-cash', name: 'Cash Wallet', accountType: 'cash_wallet', openingBalancePaise: 500_000, balancePaise: 500_000 },
    ]);
    expect(engine1.getCachedAccounts(USER_ID)).toHaveLength(1);

    const { transaction: createdTx } = engine1.addOfflineTransaction({
      userId: USER_ID,
      accountId: 'acc-cash',
      transactionType: 'expense',
      amountPaise: 25_000, // ₹250 cash expense
      paymentMethod: 'cash',
      merchantOrCounterparty: 'Tea Stall',
      categoryName: 'Food',
    });

    // Edit eligible pending record before sync
    const edited = engine1.editPendingTransaction(USER_ID, createdTx.id, { amountPaise: 30_000 });
    expect(edited.amount_paise).toBe(30_000);
    expect(engine1.getSyncSummary(USER_ID).pending).toBe(1);

    // 2. Close application
    session1.close();

    // 3. Reopen application against same SQLite file on disk
    const network2 = new ToggleNetwork(false);
    const session2 = createNodeSqliteDriver(dbPath);
    const engine2 = new OfflineSyncEngine(session2.driver, network2, remote, 2);

    // 4. Verify local transaction & queued operation survived restart
    const recent = engine2.getRecentTransactions(USER_ID);
    expect(recent).toHaveLength(1);
    expect(recent[0]?.id).toBe(createdTx.id);
    expect(recent[0]?.amount_paise).toBe(30_000);
    expect(recent[0]?.sync_status).toBe('pending');
    expect(engine2.getSyncQueue(USER_ID)).toHaveLength(1);

    // 5. Restore internet, but simulate 2 transient server failures -> 'retrying' then 'failed'
    network2.setOnline(true);
    remote.failNextCount = 2;
    await engine2.syncPending(USER_ID);
    expect(engine2.getSyncSummary(USER_ID).retrying).toBe(1);

    await engine2.syncPending(USER_ID);
    expect(engine2.getSyncSummary(USER_ID).failed).toBe(1);

    // 7. Retry failed requests -> succeeds & becomes 'synced'
    const summaryAfterRetry = await engine2.retryFailed(USER_ID);
    expect(summaryAfterRetry.synced).toBe(1);
    expect(summaryAfterRetry.failed).toBe(0);

    // 6 & 8. Verify synchronisation & confirm no duplicates on repeated sync
    await engine2.syncPending(USER_ID);
    expect(remote.serverRecords.size).toBe(1);

    // Synced records cannot be silently overwritten
    expect(() =>
      engine2.editPendingTransaction(USER_ID, createdTx.id, { amountPaise: 99_900 }),
    ).toThrow(/Cannot silently overwrite/);

    session2.close();
  });

  it('flags conflicts explicitly without silently overwriting', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mymoney-conflict-'));
    tempDirs.push(dir);
    const dbPath = join(dir, 'conflict.db');

    const network = new ToggleNetwork(true);
    const remote = new MockSupabaseRemote();
    remote.forceConflict = true;

    const session = createNodeSqliteDriver(dbPath);
    const engine = new OfflineSyncEngine(session.driver, network, remote);
    const { operationId } = engine.addOfflineTransaction({
      userId: 'u1',
      accountId: 'acc-1',
      transactionType: 'income',
      amountPaise: 100_000,
      paymentMethod: 'upi',
      merchantOrCounterparty: 'Client',
      categoryName: 'Freelancing',
    });

    const summary = await engine.syncPending('u1');
    expect(summary.conflict).toBe(1);

    engine.resolveConflictKeepServer('u1', operationId);
    expect(engine.getSyncSummary('u1').synced).toBe(1);
    session.close();
  });
});
