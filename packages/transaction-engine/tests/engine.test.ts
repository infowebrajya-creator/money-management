import { describe, expect, it, vi } from 'vitest';
import {
  TransactionEngine,
  TransactionEngineError,
  executeSupabaseReversal,
  executeSupabaseTransfer,
} from '../src/index';

const USER_ID = 'user-aarav-01';

function createSeededEngine() {
  return new TransactionEngine([
    { id: 'acc-sbi', userId: USER_ID, name: 'SBI Savings', openingBalancePaise: 1_000_000 }, // ₹10,000
    { id: 'acc-cash', userId: USER_ID, name: 'Cash Wallet', openingBalancePaise: 100_000 },  // ₹1,000
  ]);
}

describe('Central Transaction Processing Engine — All 8 Scenarios', () => {
  it('1. processes a ₹500 expense accurately', async () => {
    const engine = createSeededEngine();
    const [tx] = await engine.process({
      userId: USER_ID,
      accountId: 'acc-sbi',
      transactionType: 'expense',
      amountPaise: 50_000, // ₹500
      paymentMethod: 'upi',
      merchantOrCounterparty: 'Swiggy',
      categoryName: 'Food',
      occurredAt: '2026-11-27T10:00:00+05:30',
      source: 'manual',
      idempotencyKey: 'exp-500',
    });

    expect(tx?.amountPaise).toBe(50_000);
    expect(engine.getCurrentBalancePaise('acc-sbi')).toBe(950_000); // ₹9,500
    expect(engine.getAuditLog(USER_ID)).toHaveLength(1);
  });

  it('2. processes a ₹1,000 income accurately', async () => {
    const engine = createSeededEngine();
    await engine.process({
      userId: USER_ID,
      accountId: 'acc-sbi',
      transactionType: 'income',
      amountPaise: 100_000, // ₹1,000
      paymentMethod: 'bank_transfer',
      merchantOrCounterparty: 'Client',
      categoryName: 'Freelancing',
      occurredAt: '2026-11-27T11:00:00+05:30',
      source: 'manual',
      idempotencyKey: 'inc-1000',
    });

    expect(engine.getCurrentBalancePaise('acc-sbi')).toBe(1_100_000); // ₹11,000
  });

  it('3. processes a ₹2,000 transfer with linked debit/credit legs and ₹0 net change', async () => {
    const engine = createSeededEngine();
    const totalBefore = engine.getTotalAssetsPaise(USER_ID);

    const legs = await engine.process({
      userId: USER_ID,
      accountId: 'acc-sbi',
      toAccountId: 'acc-cash',
      transactionType: 'transfer',
      amountPaise: 200_000, // ₹2,000
      paymentMethod: 'cash',
      merchantOrCounterparty: 'ATM Withdrawal',
      categoryName: 'Transfer',
      occurredAt: '2026-11-27T12:00:00+05:30',
      source: 'manual',
      idempotencyKey: 'tr-2000',
    });

    expect(legs).toHaveLength(2);
    expect(legs[0]?.transferLeg).toBe('debit');
    expect(legs[1]?.transferLeg).toBe('credit');
    expect(legs[0]?.transferGroupId).toBe(legs[1]?.transferGroupId);
    expect(engine.getCurrentBalancePaise('acc-sbi')).toBe(800_000);  // -₹2,000
    expect(engine.getCurrentBalancePaise('acc-cash')).toBe(300_000); // +₹2,000
    expect(engine.getTotalAssetsPaise(USER_ID)).toBe(totalBefore);
    expect(engine.getNetCashFlowPaise(USER_ID, '2026-11-01T00:00:00Z', '2026-11-30T23:59:59Z')).toBe(0);
  });

  it('4. processes a ₹500 refund and restores account balance', async () => {
    const engine = createSeededEngine();
    await engine.process({
      userId: USER_ID,
      accountId: 'acc-sbi',
      transactionType: 'expense',
      amountPaise: 50_000,
      paymentMethod: 'upi',
      merchantOrCounterparty: 'Amazon',
      categoryName: 'Shopping',
      occurredAt: '2026-11-27T13:00:00+05:30',
      source: 'manual',
      idempotencyKey: 'exp-amz',
    });
    await engine.process({
      userId: USER_ID,
      accountId: 'acc-sbi',
      transactionType: 'refund',
      amountPaise: 50_000,
      paymentMethod: 'upi',
      merchantOrCounterparty: 'Amazon Refund',
      categoryName: 'Refunds',
      occurredAt: '2026-11-27T14:00:00+05:30',
      source: 'upi_auto',
      idempotencyKey: 'ref-amz',
    });

    expect(engine.getCurrentBalancePaise('acc-sbi')).toBe(1_000_000);
  });

  it('5. prevents duplicate transaction imports across different sources and supports idempotency retries', async () => {
    const engine = createSeededEngine();

    const first = await engine.process({
      userId: USER_ID,
      accountId: 'acc-sbi',
      transactionType: 'expense',
      amountPaise: 50_000,
      paymentMethod: 'upi',
      externalRef: 'UTR9988776655',
      merchantOrCounterparty: 'Blinkit',
      categoryName: 'Groceries',
      occurredAt: '2026-11-27T15:00:00+05:30',
      source: 'sms_auto',
      idempotencyKey: 'sms-1',
    });

    // Idempotency retry with same key returns existing record without double-charging
    const retried = await engine.process({
      userId: USER_ID,
      accountId: 'acc-sbi',
      transactionType: 'expense',
      amountPaise: 50_000,
      paymentMethod: 'upi',
      externalRef: 'UTR9988776655',
      merchantOrCounterparty: 'Blinkit',
      categoryName: 'Groceries',
      occurredAt: '2026-11-27T15:00:00+05:30',
      source: 'sms_auto',
      idempotencyKey: 'sms-1',
    });
    expect(retried[0]?.id).toBe(first[0]?.id);
    expect(engine.getCurrentBalancePaise('acc-sbi')).toBe(950_000);

    // Cross-source duplicate import (different idempotencyKey & source = 'import') is rejected
    await expect(
      engine.process({
        userId: USER_ID,
        accountId: 'acc-sbi',
        transactionType: 'expense',
        amountPaise: 50_000,
        paymentMethod: 'upi',
        externalRef: 'UTR9988776655',
        merchantOrCounterparty: 'Blinkit',
        categoryName: 'Groceries',
        occurredAt: '2026-11-27T15:01:00+05:30',
        source: 'import',
        idempotencyKey: 'csv-import-1',
      }),
    ).rejects.toThrow(TransactionEngineError);

    expect(engine.getCurrentBalancePaise('acc-sbi')).toBe(950_000);
  });

  it('6. rolls back failed transfers atomically with zero balance change', async () => {
    const engine = createSeededEngine();

    await expect(
      engine.process({
        userId: USER_ID,
        accountId: 'acc-sbi',
        toAccountId: 'acc-nonexistent',
        transactionType: 'transfer',
        amountPaise: 200_000,
        paymentMethod: 'bank_transfer',
        merchantOrCounterparty: 'Failed Transfer',
        categoryName: 'Transfer',
        occurredAt: '2026-11-27T16:00:00+05:30',
        source: 'manual',
        idempotencyKey: 'tr-fail',
      }),
    ).rejects.toThrow(TransactionEngineError);

    expect(engine.getCurrentBalancePaise('acc-sbi')).toBe(1_000_000);
    expect(engine.getCurrentBalancePaise('acc-cash')).toBe(100_000);
  });

  it('7. reverses a posted transaction via compensating entry and preserves audit trail', async () => {
    const engine = createSeededEngine();
    const [tx] = await engine.process({
      userId: USER_ID,
      accountId: 'acc-sbi',
      transactionType: 'expense',
      amountPaise: 75_000,
      paymentMethod: 'card',
      merchantOrCounterparty: 'Zomato',
      categoryName: 'Food',
      occurredAt: '2026-11-27T17:00:00+05:30',
      source: 'manual',
      idempotencyKey: 'exp-zomato',
    });

    expect(engine.getCurrentBalancePaise('acc-sbi')).toBe(925_000);
    const [rev] = await engine.reverse(USER_ID, tx!.id, 'Duplicate charge');
    expect(rev?.relatedTransactionId).toBe(tx?.id);
    expect(engine.getCurrentBalancePaise('acc-sbi')).toBe(1_000_000);
    expect(engine.getAuditLog(USER_ID).some((a) => a.action === 'REVERSE')).toBe(true);
  });

  it('8. handles concurrent updates safely without lost updates', async () => {
    const engine = createSeededEngine();
    const ops = Array.from({ length: 10 }, (_, idx) =>
      engine.process({
        userId: USER_ID,
        accountId: 'acc-sbi',
        transactionType: 'expense',
        amountPaise: 10_000, // ₹100 each x 10 = ₹1,000
        paymentMethod: 'upi',
        merchantOrCounterparty: `Merchant ${idx}`,
        categoryName: 'Food',
        occurredAt: `2026-11-27T18:0${idx}:00+05:30`,
        source: 'manual',
        idempotencyKey: `conc-${idx}`,
      }),
    );

    await Promise.all(ops);
    expect(engine.getCurrentBalancePaise('acc-sbi')).toBe(900_000); // 10,000 - 1,000 = ₹9,000

    const statement = engine.getAccountStatement('acc-sbi', '2026-11-27T00:00:00+05:30', '2026-11-27T23:59:59+05:30');
    expect(statement.lines).toHaveLength(10);
    expect(statement.closingBalancePaise).toBe(900_000);
  });

  it('invokes Supabase atomic transfer and reversal RPCs cleanly', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'group-uuid', error: null });
    await executeSupabaseTransfer(
      { rpc },
      {
        fromAccountId: 'acc-sbi',
        toAccountId: 'acc-cash',
        amountPaise: 200_000,
        paymentMethod: 'cash',
        idempotencyKey: 'rpc-tr-1',
      },
    );
    await executeSupabaseReversal({ rpc }, 'tx-123', 'Test reversal');
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
