import type { Paise } from '@mymoney/shared-types';
import { computeCrossSourceFingerprint } from '../deduplication';
import { createUuid } from '../uuid';

export type PaymentAppSource = 'phonepe' | 'google_pay' | 'paytm' | 'bank' | 'other_upi';

export interface RawNotificationPayload {
  packageName: string;
  title: string;
  body: string;
  receivedAt: string; // ISO timestamp
}

export interface PendingDetectedTransaction {
  id: string;
  paymentSource: PaymentAppSource;
  direction: 'debit' | 'credit';
  amountPaise: Paise;
  merchant: string;
  occurredAt: string;
  referenceNumber?: string;
  confidenceScore: number; // 0-100
  status: 'pending' | 'confirmed' | 'rejected' | 'duplicate_ignored';
  fingerprintHash: string;
  duplicateWarningOfId?: string;
  duplicateReason?: string;
}

const PACKAGE_SOURCE_MAP: Record<string, PaymentAppSource> = {
  'com.phonepe.app': 'phonepe',
  'com.google.android.apps.nbu.paisa.user': 'google_pay',
  'net.one97.paytm': 'paytm',
  'in.org.npci.upiapp': 'other_upi',
};

const SENSITIVE_AUTH_PATTERN = /\b(otp|one\s*time\s*password|upi\s*pin|mpin|cvv|password|verification\s*code)\b/i;

export function identifyPaymentSource(packageName: string, title: string): PaymentAppSource {
  const mapped = PACKAGE_SOURCE_MAP[packageName];
  if (mapped) return mapped;
  const lower = `${packageName} ${title}`.toLowerCase();
  if (lower.includes('phonepe')) return 'phonepe';
  if (lower.includes('gpay') || lower.includes('google pay')) return 'google_pay';
  if (lower.includes('paytm')) return 'paytm';
  if (lower.includes('hdfc') || lower.includes('sbi') || lower.includes('icici') || lower.includes('axis') || lower.includes('bank')) {
    return 'bank';
  }
  return 'other_upi';
}

/**
 * Parses an eligible payment notification into a pending suggestion.
 * Returns null for OTPs/PINs or non-transactional messages.
 * Never auto-posts transactions.
 */
export function parsePaymentNotification(
  userId: string,
  accountId: string,
  payload: RawNotificationPayload,
): PendingDetectedTransaction | null {
  const combined = `${payload.title} ${payload.body}`;

  // Privacy & Security Guard: never parse or store OTPs, UPI PINs, or passwords
  if (SENSITIVE_AUTH_PATTERN.test(combined)) {
    return null;
  }

  // Extract INR amount (supports ₹1,250.50, Rs. 500, INR 2000)
  const amountMatch = combined.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (!amountMatch?.[1]) return null;

  const numericRupees = Number(amountMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(numericRupees) || numericRupees <= 0) return null;
  const amountPaise = Math.round(numericRupees * 100);

  // Direction detection
  const isCredit = /\b(received|credited|deposited|cashback|refund|got)\b/i.test(combined);
  const isDebit = /\b(paid|debited|sent|spent|withdrawn|transferred|payment\s+of)\b/i.test(combined);
  if (!isCredit && !isDebit) return null;
  const direction: 'debit' | 'credit' = isCredit && !isDebit ? 'credit' : 'debit';

  // Extract 12-digit UTR / UPI reference number if present
  const refMatch = combined.match(/\b(?:utr|ref(?:\s*no)?|upi\s*ref)[:\s#-]*(\d{10,16})\b/i);
  const referenceNumber = refMatch?.[1];

  // Extract merchant / counterparty
  const merchantMatch = combined.match(/\b(?:to|from|at)\s+([A-Za-z0-9 &._-]{2,40}?)(?:\s+(?:via|on|using|ref|utr|upi|a\/c)|\s*[.,]|$)/i);
  const merchant = merchantMatch?.[1]?.trim() || payload.title.trim() || 'UPI Merchant';

  const paymentSource = identifyPaymentSource(payload.packageName, payload.title);

  // Confidence scoring (never 100% auto-posted without user confirmation)
  let confidenceScore = 55;
  if (referenceNumber) confidenceScore += 25;
  if (merchantMatch?.[1]) confidenceScore += 10;
  if (paymentSource !== 'other_upi') confidenceScore += 5;

  const fingerprintHash = computeCrossSourceFingerprint({
    userId,
    accountId,
    amountPaise,
    merchantOrCounterparty: merchant,
    occurredAt: payload.receivedAt,
    externalRef: referenceNumber,
  });

  return {
    id: createUuid(),
    paymentSource,
    direction,
    amountPaise,
    merchant,
    occurredAt: payload.receivedAt,
    referenceNumber,
    confidenceScore: Math.min(95, confidenceScore),
    status: 'pending',
    fingerprintHash,
  };
}
