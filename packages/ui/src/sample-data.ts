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
 * Production initial profile & default Indian categories.
 * All demo balances and fake transactions have been cleared.
 */
export const SAMPLE_USER: UserProfile = {
  id: 'user-aryan-rajput',
  fullName: 'Aryan Rajput',
  email: 'aaryanrajputofficial@gmail.com',
  phone: '',
  currencyCode: 'INR',
  timezone: 'Asia/Kolkata',
  monthlyBudgetAlert: true,
  autoDetectUpi: true,
  biometricLock: true,
};

export const SAMPLE_ACCOUNTS: Account[] = [];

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

export const SAMPLE_TRANSACTIONS: Transaction[] = [];
export const SAMPLE_BUDGETS: Budget[] = [];
export const SAMPLE_GOALS: SavingsGoal[] = [];
export const SAMPLE_DEBTS: DebtRecord[] = [];
export const SAMPLE_MONTHLY_SERIES: { month: string; incomePaise: number; expensePaise: number }[] = [];
export const SAMPLE_UPCOMING_BILLS: {
  id: string;
  title: string;
  categoryName: string;
  amountPaise: number;
  dueDate: string;
  accountName: string;
}[] = [];
