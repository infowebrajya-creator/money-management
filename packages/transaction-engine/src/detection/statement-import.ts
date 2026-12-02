import { computeCrossSourceFingerprint } from '../deduplication';
import { createUuid } from '../uuid';
import type { PendingDetectedTransaction } from './parser';
import { matchDetectedTransaction } from './matcher';

export interface StatementImportResult {
  staged: PendingDetectedTransaction[];
  duplicatesFlagged: number;
  skippedRows: number;
}

/**
 * Parses CSV/Excel-exported bank statement text (`date,description,debit,credit,ref`)
 * into pending suggestions with duplicate detection against existing items.
 */
export function importBankStatementCsv(
  userId: string,
  accountId: string,
  csvText: string,
  existingPending: readonly PendingDetectedTransaction[] = [],
): StatementImportResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const staged: PendingDetectedTransaction[] = [];
  let duplicatesFlagged = 0;
  let skippedRows = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (i === 0 && /date|description|debit|credit/i.test(line)) continue; // header

    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const [dateStr, description, debitStr, creditStr, refStr] = cols;
    if (!dateStr || !description) {
      skippedRows++;
      continue;
    }

    const debitRupees = Number((debitStr ?? '').replace(/,/g, '')) || 0;
    const creditRupees = Number((creditStr ?? '').replace(/,/g, '')) || 0;
    const isDebit = debitRupees > 0;
    const amountPaise = Math.round((isDebit ? debitRupees : creditRupees) * 100);
    if (amountPaise <= 0) {
      skippedRows++;
      continue;
    }

    const occurredAt = Number.isNaN(Date.parse(dateStr))
      ? new Date().toISOString()
      : new Date(`${dateStr}T12:00:00+05:30`).toISOString();

    const candidate: PendingDetectedTransaction = {
      id: createUuid(),
      paymentSource: 'bank',
      direction: isDebit ? 'debit' : 'credit',
      amountPaise,
      merchant: description,
      occurredAt,
      referenceNumber: refStr || undefined,
      confidenceScore: 85,
      status: 'pending',
      fingerprintHash: computeCrossSourceFingerprint({
        userId,
        accountId,
        amountPaise,
        merchantOrCounterparty: description,
        occurredAt,
        externalRef: refStr || undefined,
      }),
    };

    const match = matchDetectedTransaction(candidate, [...existingPending, ...staged]);
    if (match) {
      candidate.duplicateWarningOfId = match.matchedWithId;
      candidate.duplicateReason = match.reason;
      duplicatesFlagged++;
    }

    staged.push(candidate);
  }

  return { staged, duplicatesFlagged, skippedRows };
}
