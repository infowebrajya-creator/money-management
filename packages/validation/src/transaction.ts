import { z } from 'zod';
import type { Category } from '@mymoney/shared-types';

export const baseTransactionSchema = z.object({
  transactionType: z.enum(['expense', 'income', 'refund']),
  amountPaise: z
    .number({ invalid_type_error: 'Amount must be a number' })
    .int('Amount must be integer paise')
    .positive('Amount must be greater than zero'),
  currencyCode: z.literal('INR', {
    errorMap: () => ({ message: 'Currency must be INR' }),
  }),
  accountId: z.string().min(1, 'Account is required'),
  categoryId: z.string().min(1, 'Category is required'),
  paymentMethod: z.enum(['upi', 'cash', 'bank_transfer', 'card', 'other']),
  merchantOrCounterparty: z.string().trim().min(1, 'Merchant or source is required').max(120),
  notes: z.string().trim().max(500).optional(),
  occurredAt: z
    .string()
    .min(1, 'Date is required')
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Date must be valid'),
  status: z.enum(['draft', 'posted']).default('posted'),
});

export type ValidatedTransactionInput = z.infer<typeof baseTransactionSchema>;

export interface TransactionValidationContext {
  ownedAccountIds: readonly string[];
  validCategories: readonly Category[];
}

export function createTransactionValidator(ctx: TransactionValidationContext) {
  return baseTransactionSchema.superRefine((data, issueCtx) => {
    if (!ctx.ownedAccountIds.includes(data.accountId)) {
      issueCtx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['accountId'],
        message: 'Account must belong to the authenticated user',
      });
    }

    const cat = ctx.validCategories.find((c) => c.id === data.categoryId);
    if (!cat) {
      issueCtx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['categoryId'],
        message: 'Category must be valid',
      });
    } else if (
      (data.transactionType === 'expense' && cat.kind !== 'expense') ||
      ((data.transactionType === 'income' || data.transactionType === 'refund') && cat.kind !== 'income')
    ) {
      issueCtx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['categoryId'],
        message: `Category "${cat.name}" does not match ${data.transactionType} type`,
      });
    }
  });
}
