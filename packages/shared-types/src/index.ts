/** Integer monetary value in paise (1 INR = 100 paise). */
export type Paise = number;

export type AccountType =
  | 'savings'
  | 'current'
  | 'salary'
  | 'cash_wallet'
  | 'fixed_deposit'
  | 'other';

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'refund'
  | 'adjustment'
  | 'debt_lent'
  | 'debt_borrowed'
  | 'debt_repayment';

export type PaymentMethod = 'upi' | 'cash' | 'bank_transfer' | 'card' | 'other';

export type TransactionStatus = 'draft' | 'posted' | 'voided';

export interface Account {
  id: string;
  name: string;
  accountType: AccountType;
  institutionName?: string;
  maskedNumber?: string;
  upiId?: string;
  openingBalancePaise: Paise;
  balancePaise: Paise;
  isArchived?: boolean;
  lastReconciledAt?: string;
}

export interface Category {
  id: string;
  name: string;
  kind: 'income' | 'expense';
  color: string;
  icon: string;
}

export interface AttachmentMeta {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface Transaction {
  id: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  categoryName: string;
  categoryColor?: string;
  relatedTransactionId?: string;
  transactionType: TransactionType;
  amountPaise: Paise;
  currencyCode?: 'INR';
  paymentMethod: PaymentMethod;
  upiRefId?: string;
  upiVpa?: string;
  merchantOrCounterparty: string;
  notes?: string;
  attachment?: AttachmentMeta;
  occurredAt: string;
  status: TransactionStatus;
  source: 'manual' | 'sms_auto' | 'upi_auto' | 'import';
}

export interface Budget {
  id: string;
  name?: string;
  categoryId?: string;
  categoryName: string;
  periodType?: 'monthly' | 'weekly' | 'custom';
  periodStart?: string;
  periodEnd?: string;
  color: string;
  limitPaise: Paise;
  spentPaise: Paise;
  alertThresholdPct: number;
  periodLabel: string;
}

export interface GoalContribution {
  id: string;
  goalId: string;
  amountPaise: Paise;
  fromAccountId: string;
  toAccountId?: string;
  transferGroupId?: string;
  contributedAt: string;
  notes?: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetPaise: Paise;
  currentPaise: Paise;
  linkedAccountId?: string;
  linkedAccountName: string;
  targetDate: string;
  status: 'active' | 'completed';
  accentColor: string;
}

export interface DebtPayment {
  id: string;
  debtId: string;
  accountId: string;
  amountPaise: Paise;
  paidAt: string;
  notes?: string;
}

export interface DebtRecord {
  id: string;
  counterpartyName: string;
  counterpartyPhone?: string;
  direction: 'lent' | 'borrowed';
  principalPaise: Paise;
  settledPaise: Paise;
  dueDate: string;
  status: 'open' | 'partially_settled' | 'settled';
  notes?: string;
}

export interface AppNotification {
  id: string;
  kind: 'budget_alert' | 'goal_milestone' | 'debt_due';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  body: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  currencyCode: 'INR';
  timezone: 'Asia/Kolkata';
  monthlyBudgetAlert: boolean;
  autoDetectUpi: boolean;
  biometricLock: boolean;
}
