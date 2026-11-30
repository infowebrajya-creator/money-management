import { describe, expect, it } from 'vitest';
import {
  importBankStatementCsv,
  matchDetectedTransaction,
  parsePaymentNotification,
} from '../src/index';

describe('Automatic Transaction Detection, Matching & Statement Import', () => {
  it('parses PhonePe, Google Pay, and Bank notifications into pending suggestions', () => {
    const p1 = parsePaymentNotification('u1', 'acc-1', {
      packageName: 'com.phonepe.app',
      title: 'PhonePe',
      body: 'Paid ₹500 to Swiggy via UPI Ref 433198204999',
      receivedAt: '2026-11-27T13:05:00+05:30',
    });
    expect(p1).not.toBeNull();
    expect(p1?.paymentSource).toBe('phonepe');
    expect(p1?.amountPaise).toBe(50_000);
    expect(p1?.referenceNumber).toBe('433198204999');
    expect(p1?.status).toBe('pending');

    const p2 = parsePaymentNotification('u1', 'acc-1', {
      packageName: 'com.google.android.apps.nbu.paisa.user',
      title: 'Google Pay',
      body: 'Received ₹1,200.50 from Rohan',
      receivedAt: '2026-11-27T14:00:00+05:30',
    });
    expect(p2?.paymentSource).toBe('google_pay');
    expect(p2?.direction).toBe('credit');
    expect(p2?.amountPaise).toBe(120_050);
  });

  it('drops OTPs, UPI PINs, and passwords without storing anything', () => {
    const otp = parsePaymentNotification('u1', 'acc-1', {
      packageName: 'com.hdfc.bank',
      title: 'HDFC Bank',
      body: 'Your OTP for ₹5,000 transaction is 482910. Do not share.',
      receivedAt: '2026-11-27T13:00:00+05:30',
    });
    expect(otp).toBeNull();
  });

  it('detects when PhonePe notification and Bank notification refer to the same payment', () => {
    const phonepe = parsePaymentNotification('u1', 'acc-1', {
      packageName: 'com.phonepe.app',
      title: 'PhonePe',
      body: 'Paid ₹500 to Swiggy via UPI Ref 433198204999',
      receivedAt: '2026-11-27T13:05:00+05:30',
    })!;

    const bank = parsePaymentNotification('u1', 'acc-1', {
      packageName: 'com.hdfc.bank',
      title: 'HDFC Bank',
      body: 'Rs. 500 debited to Swiggy UPI Ref 433198204999',
      receivedAt: '2026-11-27T13:05:20+05:30',
    })!;

    const match = matchDetectedTransaction(bank, [phonepe]);
    expect(match).not.toBeNull();
    expect(match?.classification).toBe('exact_duplicate');
    expect(match?.confidenceScore).toBeGreaterThanOrEqual(85);
  });

  it('imports CSV bank statements and flags duplicates against pending inbox', () => {
    const existing = parsePaymentNotification('u1', 'acc-1', {
      packageName: 'com.phonepe.app',
      title: 'PhonePe',
      body: 'Paid ₹1,845 to Blinkit via UPI Ref 433198204112',
      receivedAt: '2026-11-26T12:00:00+05:30',
    })!;

    const csv = [
      'date,description,debit,credit,ref',
      '2026-11-26,Blinkit,1845.00,0,433198204112',
      '2026-11-25,Salary,0,125000.00,NEFT001',
    ].join('\n');

    const res = importBankStatementCsv('u1', 'acc-1', csv, [existing]);
    expect(res.staged).toHaveLength(2);
    expect(res.duplicatesFlagged).toBe(1);
    expect(res.staged[0]?.duplicateWarningOfId).toBe(existing.id);
  });
});
