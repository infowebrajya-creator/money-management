import * as SQLite from 'expo-sqlite';
import type { Transaction } from '@mymoney/shared-types';
import type { PendingDetectedTransaction } from '@mymoney/transaction-engine';

let dbInstance: SQLite.SQLiteDatabase | null = null;

function getDb(): SQLite.SQLiteDatabase | null {
  if (dbInstance) return dbInstance;
  try {
    const db = SQLite.openDatabaseSync('mymoney.db');
    db.execSync(`
      CREATE TABLE IF NOT EXISTS local_transactions (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        occurred_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS local_pending (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        occurred_at TEXT NOT NULL
      );
    `);
    dbInstance = db;
    return db;
  } catch {
    return null;
  }
}

export function loadLocalTransactions(): Transaction[] {
  const db = getDb();
  if (!db) return [];
  try {
    const rows = db.getAllSync<{ payload: string }>(
      'SELECT payload FROM local_transactions ORDER BY occurred_at DESC LIMIT 200',
    );
    return rows.map((r) => JSON.parse(r.payload) as Transaction);
  } catch {
    return [];
  }
}

export function saveLocalTransaction(tx: Transaction): void {
  const db = getDb();
  if (!db) return;
  try {
    db.runSync(
      'INSERT OR REPLACE INTO local_transactions (id, payload, occurred_at) VALUES (?, ?, ?)',
      [tx.id, JSON.stringify(tx), tx.occurredAt],
    );
  } catch {
    // Ignore storage error
  }
}

export function deleteLocalTransaction(id: string): void {
  const db = getDb();
  if (!db) return;
  try {
    db.runSync('DELETE FROM local_transactions WHERE id = ?', [id]);
  } catch {
    // Ignore
  }
}

export function replaceLocalTransactions(txs: Transaction[]): void {
  const db = getDb();
  if (!db) return;
  try {
    db.execSync('DELETE FROM local_transactions');
    for (const tx of txs.slice(0, 200)) {
      db.runSync(
        'INSERT OR REPLACE INTO local_transactions (id, payload, occurred_at) VALUES (?, ?, ?)',
        [tx.id, JSON.stringify(tx), tx.occurredAt],
      );
    }
  } catch {
    // Ignore
  }
}

export function loadLocalPending(): PendingDetectedTransaction[] {
  const db = getDb();
  if (!db) return [];
  try {
    const rows = db.getAllSync<{ payload: string }>(
      'SELECT payload FROM local_pending ORDER BY occurred_at DESC LIMIT 100',
    );
    return rows.map((r) => JSON.parse(r.payload) as PendingDetectedTransaction);
  } catch {
    return [];
  }
}

export function saveLocalPending(item: PendingDetectedTransaction): void {
  const db = getDb();
  if (!db) return;
  try {
    db.runSync(
      'INSERT OR REPLACE INTO local_pending (id, payload, occurred_at) VALUES (?, ?, ?)',
      [item.id, JSON.stringify(item), item.occurredAt],
    );
  } catch {
    // Ignore
  }
}

export function removeLocalPending(id: string): void {
  const db = getDb();
  if (!db) return;
  try {
    db.runSync('DELETE FROM local_pending WHERE id = ?', [id]);
  } catch {
    // Ignore
  }
}
