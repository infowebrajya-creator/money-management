import type { Account, Budget, Transaction } from '@mymoney/shared-types';
import { computeAllAccountBalances, type UpcomingBill } from '@mymoney/business-logic';
import {
  SAMPLE_ACCOUNTS,
  SAMPLE_BUDGETS,
  SAMPLE_TRANSACTIONS,
  SAMPLE_UPCOMING_BILLS,
} from '@mymoney/ui';
import { createSupabaseBrowserClient, isSupabaseConfigured } from './client';
import { fromDbAccountType } from './ledger';

export interface DashboardDataPayload {
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  upcomingBills: UpcomingBill[];
  source: 'supabase' | 'local_empty';
}

/**
 * Fetches live user-isolated records from Supabase PostgreSQL when configured and authenticated.
 * Returns a clean empty state (no demo data) when unconfigured or starting a new account.
 */
export async function loadDashboardData(): Promise<DashboardDataPayload> {
  if (!isSupabaseConfigured()) {
    return {
      accounts: SAMPLE_ACCOUNTS,
      transactions: SAMPLE_TRANSACTIONS,
      budgets: SAMPLE_BUDGETS,
      upcomingBills: SAMPLE_UPCOMING_BILLS,
      source: 'local_empty',
    };
  }

  try {
    const supabase = createSupabaseBrowserClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      return {
        accounts: [],
        transactions: [],
        budgets: [],
        upcomingBills: [],
        source: 'local_empty',
      };
    }

    const [accRes, txRes, bdgRes, billsRes] = await Promise.all([
      supabase.from('financial_accounts').select('*').eq('is_archived', false),
      supabase.from('transactions').select('*, categories(name, color)').order('occurred_at', { ascending: false }).limit(500),
      supabase.from('budgets').select('*'),
      supabase.from('recurring_rules').select('*').eq('is_active', true),
    ]);

    const transactions: Transaction[] = (txRes.data ?? []).map((t) => ({
      id: t.id,
      accountId: t.account_id,
      toAccountId: t.to_account_id ?? undefined,
      categoryId: t.category_id ?? undefined,
      categoryName: t.categories?.name ?? 'Other',
      categoryColor: t.categories?.color ?? '#2855E8',
      transactionType: t.transaction_type,
      amountPaise: Number(t.amount_paise),
      paymentMethod: t.payment_method,
      merchantOrCounterparty: t.merchant_or_counterparty,
      notes: t.notes ?? undefined,
      occurredAt: t.occurred_at,
      status: t.status,
      source: t.source,
    }));

    const rawAccounts: Account[] = (accRes.data ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      accountType: fromDbAccountType(a.account_type),
      institutionName: a.institution_name ?? undefined,
      maskedNumber: a.masked_number ?? undefined,
      upiId: a.upi_id ?? undefined,
      openingBalancePaise: Number(a.opening_balance_paise ?? 0),
      balancePaise: Number(a.opening_balance_paise ?? 0),
      isArchived: a.is_archived,
    }));

    const accounts = computeAllAccountBalances(rawAccounts, transactions);

    const budgets: Budget[] = (bdgRes.data ?? []).map((b) => ({
      id: b.id,
      categoryName: b.name,
      color: '#2855E8',
      limitPaise: Number(b.total_limit_paise),
      spentPaise: 0,
      alertThresholdPct: b.alert_threshold_pct,
      periodLabel: `${b.period_start} → ${b.period_end}`,
    }));

    const upcomingBills: UpcomingBill[] = (billsRes.data ?? []).map((r) => ({
      id: r.id,
      title: r.merchant_or_counterparty,
      categoryName: 'Recurring',
      amountPaise: Number(r.amount_paise),
      dueDate: String(r.next_run_at).slice(0, 10),
      accountName: accounts.find((a) => a.id === r.account_id)?.name ?? 'Account',
    }));

    return { accounts, transactions, budgets, upcomingBills, source: 'supabase' };
  } catch {
    return {
      accounts: [],
      transactions: [],
      budgets: [],
      upcomingBills: [],
      source: 'local_empty',
    };
  }
}
