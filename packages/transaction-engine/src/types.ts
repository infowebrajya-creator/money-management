import type { Paise, PaymentMethod, TransactionStatus } from '@mymoney/shared-types';

export type EngineTransactionType = 'income' | 'expense' | 'transfer' | 'refund' | 'adjustment';
export type EngineSource = 'manual' | 'sms_auto' | 'upi_auto' | 'import' | 'api';

export interface EngineAccount {
  id: string;
  userId: string;
  name: string;
  openingBalancePaise: Paise;
  isArchived?: boolean;
}

export interface EngineTransaction {
  id: string;
  userId: string;
  accountId: string;
  toAccountId?: string;
  transferGroupId?: string;
  transferLeg?: 'debit' | 'credit';
  relatedTransactionId?: string;
  transactionType: EngineTransactionType;
  amountPaise: Paise;
  currencyCode: 'INR';
  paymentMethod: PaymentMethod;
  externalRef?: string;
  merchantOrCounterparty: string;
  categoryName: string;
  notes?: string;
  occurredAt: string;
  status: TransactionStatus;
  source: EngineSource;
  idempotencyKey: string;
  fingerprintHash: string;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  userId: string;
  transactionId: string;
  action: 'CREATE' | 'REVERSE' | 'ADJUST' | 'DUPLICATE_REJECTED';
  details: string;
  occurredAt: string;
}

export interface StatementLine {
  transaction: EngineTransaction;
  signedDeltaPaise: Paise;
  runningBalancePaise: Paise;
}

export interface AccountStatement {
  accountId: string;
  openingBalancePaise: Paise;
  closingBalancePaise: Paise;
  lines: StatementLine[];
}

export interface SubmitTransactionInput {
  userId: string;
  accountId: string;
  toAccountId?: string;
  transactionType: EngineTransactionType;
  amountPaise: Paise;
  paymentMethod: PaymentMethod;
  externalRef?: string;
  merchantOrCounterparty: string;
  categoryName: string;
  notes?: string;
  occurredAt: string;
  source: EngineSource;
  idempotencyKey: string;
  adjustmentDirection?: 'surplus' | 'shortage';
}
