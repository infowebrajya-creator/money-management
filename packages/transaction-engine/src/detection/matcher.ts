import type { PendingDetectedTransaction } from './parser';

export interface MatchResult {
  matchedWithId: string;
  confidenceScore: number; // 0-100
  classification: 'exact_duplicate' | 'likely_match' | 'distinct';
  reason: string;
}

/**
 * Confidence-based matching engine.
 * Detects when e.g. a PhonePe notification and a Bank notification refer to the same payment
 * so two expenses are never recorded.
 */
export function matchDetectedTransaction(
  candidate: PendingDetectedTransaction,
  existing: readonly PendingDetectedTransaction[],
): MatchResult | null {
  let best: MatchResult | null = null;

  for (const item of existing) {
    if (item.id === candidate.id || item.status === 'rejected' || item.status === 'duplicate_ignored') {
      continue;
    }

    let score = 0;
    const reasons: string[] = [];

    if (
      candidate.referenceNumber &&
      item.referenceNumber &&
      candidate.referenceNumber === item.referenceNumber
    ) {
      score += 60;
      reasons.push(`Matching UTR/Ref ${candidate.referenceNumber}`);
    }

    if (candidate.amountPaise === item.amountPaise && candidate.direction === item.direction) {
      score += 30;
      reasons.push('Identical amount & direction');
    } else {
      continue; // Different amount or direction cannot be the same payment
    }

    const diffMs = Math.abs(Date.parse(candidate.occurredAt) - Date.parse(item.occurredAt));
    if (diffMs <= 5 * 60 * 1000) {
      score += 20;
      reasons.push('Within 5 minutes');
    } else if (diffMs <= 15 * 60 * 1000) {
      score += 10;
      reasons.push('Within 15 minutes');
    }

    const m1 = candidate.merchant.toLowerCase();
    const m2 = item.merchant.toLowerCase();
    if (m1 === m2 || m1.includes(m2) || m2.includes(m1)) {
      score += 10;
      reasons.push('Merchant match');
    }

    const capped = Math.min(100, score);
    const classification: MatchResult['classification'] =
      capped >= 85 ? 'exact_duplicate' : capped >= 60 ? 'likely_match' : 'distinct';

    if (classification !== 'distinct' && (!best || capped > best.confidenceScore)) {
      best = {
        matchedWithId: item.id,
        confidenceScore: capped,
        classification,
        reason: `${item.paymentSource} notification (${reasons.join(', ')})`,
      };
    }
  }

  return best;
}
