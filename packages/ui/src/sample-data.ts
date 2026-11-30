import type {
  Account,
  Budget,
  Category,
  DebtRecord,
  SavingsGoal,
  Transaction,
  UserProfile,
} from '@mymoney/shared-types';

/**
 * UI DEVELOPMENT SAMPLE DATA ONLY.
 * Strictly separated from production Supabase/SQLite data sources.
 */
export const SAMPLE_USER: UserProfile = {
  id: 'sample-user-01',
  fullName: 'Aarav Sharma',
  email: 'aarav.sharma@webrajya.in',
  phone: '+91 98201 44510',
  currencyCode: 'INR',
  timezone: 'Asia/Kolkata',
  monthlyBudgetAlert: true,
  autoDetectUpi: true,
  biometricLock: true,
};

export const SAMPLE_ACCOUNTS: Account[] = [
  {
    id: 'acc-hdfc',
    name: 'HDFC Savings',
    accountType: 'savings',
    institutionName: 'HDFC Bank',
    maskedNumber: '4821',
    upiId: 'aarav@okhdfcbank',
    openingBalancePaise: 28_099_600,
    balancePaise: 24_850_000, // ₹2,48,500.00
  },
  {
    id: 'acc-icici',
    name: 'ICICI Salary',
    accountType: 'salary',
    institutionName: 'ICICI Bank',
    maskedNumber: '9014',
    upiId: 'aarav.sharma@icici',
    openingBalancePaise: -700_000,
    balancePaise: 14_200_000, // ₹1,42,000.00
  },
  {
    id: 'acc-cash',
    name: 'Physical Cash Wallet',
    accountType: 'cash_wallet',
    openingBalancePaise: 377_000,
    balancePaise: 845_000, // ₹8,450.00
  },
  {
    id: 'acc-fd',
    name: 'SBI Fixed Deposit',
    accountType: 'fixed_deposit',
    institutionName: 'State Bank of India',
    maskedNumber: '7710',
    openingBalancePaise: 10_000_000,
    balancePaise: 10_000_000, // ₹1,00,000.00
  },
  {
    id: 'acc-upi',
    name: 'UPI Lite Wallet',
    accountType: 'other',
    institutionName: 'BHIM / GPay',
    upiId: 'aarav@upi',
    openingBalancePaise: 263_500,
    balancePaise: 215_000, // ₹2,150.00
  },
];

export const SAMPLE_CATEGORIES: Category[] = [
  // Default Expense Categories (16)
  { id: 'cat-food', name: 'Food', kind: 'expense', color: '#2855E8', icon: 'utensils' },
  { id: 'cat-groceries', name: 'Groceries', kind: 'expense', color: '#16A36A', icon: 'shopping-bag' },
  { id: 'cat-petrol', name: 'Petrol', kind: 'expense', color: '#C9A45C', icon: 'fuel' },
  { id: 'cat-transportation', name: 'Transportation', kind: 'expense', color: '#0EA5E9', icon: 'car' },
  { id: 'cat-shopping', name: 'Shopping', kind: 'expense', color: '#8B5CF6', icon: 'tag' },
  { id: 'cat-rent', name: 'Rent', kind: 'expense', color: '#E05252', icon: 'home' },
  { id: 'cat-electricity', name: 'Electricity', kind: 'expense', color: '#F59E0B', icon: 'zap' },
  { id: 'cat-mobile', name: 'Mobile', kind: 'expense', color: '#6366F1', icon: 'smartphone' },
  { id: 'cat-internet', name: 'Internet', kind: 'expense', color: '#14B8A6', icon: 'wifi' },
  { id: 'cat-travel', name: 'Travel', kind: 'expense', color: '#EC4899', icon: 'plane' },
  { id: 'cat-education', name: 'Education', kind: 'expense', color: '#3B82F6', icon: 'book-open' },
  { id: 'cat-healthcare', name: 'Healthcare', kind: 'expense', color: '#EF4444', icon: 'heart' },
  { id: 'cat-entertainment', name: 'Entertainment', kind: 'expense', color: '#A855F7', icon: 'film' },
  { id: 'cat-subscriptions', name: 'Subscriptions', kind: 'expense', color: '#64748B', icon: 'repeat' },
  { id: 'cat-personal', name: 'Personal', kind: 'expense', color: '#F97316', icon: 'user' },
  { id: 'cat-exp-other', name: 'Other', kind: 'expense', color: '#697386', icon: 'circle' },
  // Default Income Categories (7)
  { id: 'cat-salary', name: 'Salary', kind: 'income', color: '#16A36A', icon: 'briefcase' },
  { id: 'cat-freelancing', name: 'Freelancing', kind: 'income', color: '#2855E8', icon: 'laptop' },
  { id: 'cat-business', name: 'Business', kind: 'income', color: '#101B33', icon: 'building' },
  { id: 'cat-gifts', name: 'Gifts', kind: 'income', color: '#C9A45C', icon: 'gift' },
  { id: 'cat-interest', name: 'Interest', kind: 'income', color: '#0EA5E9', icon: 'trending-up' },
  { id: 'cat-refunds', name: 'Refunds', kind: 'income', color: '#6366F1', icon: 'rotate-ccw' },
  { id: 'cat-inc-other', name: 'Other', kind: 'income', color: '#697386', icon: 'circle' },
];

export const SAMPLE_TRANSACTIONS: Transaction[] = [
  {
    id: 'tx-101',
    accountId: 'acc-hdfc',
    categoryId: 'cat-groceries',
    categoryName: 'Groceries',
    categoryColor: '#16A36A',
    transactionType: 'expense',
    amountPaise: 184_500, // ₹1,845.00
    paymentMethod: 'upi',
    upiRefId: '433198204112',
    upiVpa: 'blinkit@icici',
    merchantOrCounterparty: 'Blinkit Instant',
    notes: 'Weekly fruits, milk & staples',
    occurredAt: '2026-11-26T14:20:00+05:30',
    status: 'posted',
    source: 'upi_auto',
  },
  {
    id: 'tx-102',
    accountId: 'acc-icici',
    categoryId: 'cat-salary',
    categoryName: 'Salary',
    categoryColor: '#16A36A',
    transactionType: 'income',
    amountPaise: 12_500_000, // ₹1,25,000.00
    paymentMethod: 'bank_transfer',
    merchantOrCounterparty: 'WebRajya Technologies Pvt Ltd',
    notes: 'November 2026 Salary Credit',
    occurredAt: '2026-11-25T10:05:00+05:30',
    status: 'posted',
    source: 'sms_auto',
  },
  {
    id: 'tx-103',
    accountId: 'acc-hdfc',
    toAccountId: 'acc-cash',
    categoryName: 'Self Transfer',
    categoryColor: '#697386',
    transactionType: 'transfer',
    amountPaise: 500_000, // ₹5,000.00
    paymentMethod: 'cash',
    merchantOrCounterparty: 'ATM Withdrawal -> Physical Cash',
    notes: 'Not counted as expense',
    occurredAt: '2026-11-24T18:45:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 'tx-104',
    accountId: 'acc-cash',
    categoryId: 'cat-food',
    categoryName: 'Food & Dining',
    categoryColor: '#2855E8',
    transactionType: 'expense',
    amountPaise: 32_000, // ₹320.00
    paymentMethod: 'cash',
    merchantOrCounterparty: 'Sagar Ratna Cafe',
    notes: 'Filter coffee & breakfast',
    occurredAt: '2026-11-24T09:15:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 'tx-105',
    accountId: 'acc-hdfc',
    categoryId: 'cat-rent',
    categoryName: 'Housing & Rent',
    categoryColor: '#E05252',
    transactionType: 'expense',
    amountPaise: 2_800_000, // ₹28,000.00
    paymentMethod: 'upi',
    upiRefId: '432911004519',
    upiVpa: 'rajesh.landlord@okaxis',
    merchantOrCounterparty: 'Rajesh Verma (Rent)',
    occurredAt: '2026-11-05T11:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
  {
    id: 'tx-106',
    accountId: 'acc-hdfc',
    categoryId: 'cat-bills',
    categoryName: 'Bills & Utilities',
    categoryColor: '#6366F1',
    transactionType: 'refund',
    amountPaise: 64_900, // ₹649.00
    paymentMethod: 'upi',
    upiRefId: '432881229011',
    merchantOrCounterparty: 'Amazon Pay Refund',
    notes: 'Refund for cancelled router cable (distinct from income)',
    occurredAt: '2026-11-22T16:10:00+05:30',
    status: 'posted',
    source: 'upi_auto',
  },
  {
    id: 'tx-107',
    accountId: 'acc-upi',
    categoryId: 'cat-transport',
    categoryName: 'Commute & Fuel',
    categoryColor: '#C9A45C',
    transactionType: 'expense',
    amountPaise: 48_500, // ₹485.00
    paymentMethod: 'upi',
    upiVpa: 'uber@axisbank',
    merchantOrCounterparty: 'Uber India',
    occurredAt: '2026-11-21T20:30:00+05:30',
    status: 'posted',
    source: 'upi_auto',
  },
  {
    id: 'tx-108',
    accountId: 'acc-icici',
    categoryId: 'cat-freelance',
    categoryName: 'Consulting',
    categoryColor: '#2855E8',
    transactionType: 'income',
    amountPaise: 2_400_000, // ₹24,000.00
    paymentMethod: 'bank_transfer',
    merchantOrCounterparty: 'FinStack Advisory',
    occurredAt: '2026-11-18T15:00:00+05:30',
    status: 'posted',
    source: 'manual',
  },
];

export const SAMPLE_BUDGETS: Budget[] = [
  {
    id: 'bdg-food',
    categoryId: 'cat-food',
    categoryName: 'Food & Dining',
    color: '#2855E8',
    limitPaise: 1_200_000, // ₹12,000
    spentPaise: 840_000,   // ₹8,400 (70%)
    alertThresholdPct: 80,
    periodLabel: 'Nov 2026',
  },
  {
    id: 'bdg-groceries',
    categoryId: 'cat-groceries',
    categoryName: 'Groceries',
    color: '#16A36A',
    limitPaise: 1_000_000, // ₹10,000
    spentPaise: 785_000,   // ₹7,850 (78.5%)
    alertThresholdPct: 80,
    periodLabel: 'Nov 2026',
  },
  {
    id: 'bdg-transport',
    categoryId: 'cat-transport',
    categoryName: 'Commute & Fuel',
    color: '#C9A45C',
    limitPaise: 600_000,   // ₹6,000
    spentPaise: 540_000,   // ₹5,400 (90% - near limit)
    alertThresholdPct: 80,
    periodLabel: 'Nov 2026',
  },
  {
    id: 'bdg-bills',
    categoryId: 'cat-bills',
    categoryName: 'Bills & Utilities',
    color: '#6366F1',
    limitPaise: 800_000,   // ₹8,000
    spentPaise: 460_000,   // ₹4,600 (57.5%)
    alertThresholdPct: 80,
    periodLabel: 'Nov 2026',
  },
];

export const SAMPLE_GOALS: SavingsGoal[] = [
  {
    id: 'goal-emergency',
    name: '6-Month Emergency Fund',
    targetPaise: 50_000_000, // ₹5,00,000
    currentPaise: 36_500_000, // ₹3,65,000
    linkedAccountName: 'HDFC Savings',
    targetDate: '2027-03-31',
    status: 'active',
    accentColor: '#2855E8',
  },
  {
    id: 'goal-kerala',
    name: 'Family Kerala Trip',
    targetPaise: 8_500_000, // ₹85,000
    currentPaise: 6_200_000, // ₹62,000
    linkedAccountName: 'ICICI Salary',
    targetDate: '2027-01-15',
    status: 'active',
    accentColor: '#C9A45C',
  },
  {
    id: 'goal-tax',
    name: 'ELSS Tax Saving (80C)',
    targetPaise: 15_000_000, // ₹1,50,000
    currentPaise: 15_000_000, // ₹1,50,000
    linkedAccountName: 'HDFC Savings',
    targetDate: '2026-11-15',
    status: 'completed',
    accentColor: '#16A36A',
  },
];

export const SAMPLE_DEBTS: DebtRecord[] = [
  {
    id: 'debt-1',
    counterpartyName: 'Rohan Mehta',
    direction: 'lent',
    principalPaise: 1_500_000, // ₹15,000
    settledPaise: 500_000,   // ₹5,000
    dueDate: '2026-12-10',
    status: 'partially_settled',
  },
  {
    id: 'debt-2',
    counterpartyName: 'Priya Nair',
    direction: 'borrowed',
    principalPaise: 400_000, // ₹4,000
    settledPaise: 0,
    dueDate: '2026-12-05',
    status: 'open',
  },
];

export const SAMPLE_MONTHLY_SERIES = [
  { month: 'Jun', incomePaise: 12_500_000, expensePaise: 6_800_000 },
  { month: 'Jul', incomePaise: 12_800_000, expensePaise: 7_450_000 },
  { month: 'Aug', incomePaise: 13_900_000, expensePaise: 6_920_000 },
  { month: 'Sep', incomePaise: 12_500_000, expensePaise: 8_100_000 },
  { month: 'Oct', incomePaise: 14_200_000, expensePaise: 7_600_000 },
  { month: 'Nov', incomePaise: 14_900_000, expensePaise: 5_425_000 },
];

export const SAMPLE_UPCOMING_BILLS = [
  { id: 'bill-1', title: 'Airtel Fiber Internet', categoryName: 'Internet', amountPaise: 117_900, dueDate: '2026-12-01', accountName: 'HDFC Savings' },
  { id: 'bill-2', title: 'BESCOM Electricity', categoryName: 'Electricity', amountPaise: 245_000, dueDate: '2026-12-04', accountName: 'HDFC Savings' },
  { id: 'bill-3', title: 'House Rent (Dec)', categoryName: 'Rent', amountPaise: 2_800_000, dueDate: '2026-12-05', accountName: 'HDFC Savings' },
];
