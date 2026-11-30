import type { Paise } from '@mymoney/shared-types';
import type { EngineSource, EngineTransaction } from './types';

function fnv1aHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export interface FingerprintInput {
  userId: string;
  accountId: string;
  amountPaise: Paise;
  merchantOrCounterparty: string;
  occurredAt: string;
  externalRef?: string;
  source?: EngineSource;
}

/**
 * Generates a deterministic cross-source fingerprint.
 * Intentionally excludes `source` so an SMS-detected transaction and a CSV/UPI import
 * for the same payment produce the exact same fingerprint.
 */
export function computeCrossSourceFingerprint(input: FingerprintInput): string {
  const ts = Date.parse(input.occurredAt);
  // 5-minute time bucket to tolerate minor clock/SMS delivery skew across sources
  const bucket = Number.isNaN(ts) ? input.occurredAt : String(Math.floor(ts / (5 * 60 * 1000)));
  const normalizedMerchant = input.merchantOrCounterparty.trim().toLowerCase().replace(/\s+/g, ' ');
  const normalizedRef = input.externalRef?.trim().toLowerCase() ?? '';

  const canonical = [
    input.userId,
    input.accountId,
    String(input.amountPaise),
    normalizedMerchant,
    bucket,
    normalizedRef,
  ].join('|');

  return fnv1aHex(canonical);
}

export function findDuplicateTransaction(
  candidate: FingerprintInput,
  existing: readonly EngineTransaction[],
): EngineTransaction | undefined {
  const candidateFp = computeCrossSourceFingerprint(candidate);
  const candidateRef = candidate.externalRef?.trim().toLowerCase();

  return existing.find((tx) => {
    if (tx.userId !== candidate.userId || tx.status === 'voided') return false;
    if (candidateRef && tx.externalRef && tx.externalRef.trim().toLowerCase() === candidateRef) {
      return true;
    }
    return tx.fingerprintHash === candidateFp;
  });
}
