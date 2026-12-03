import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import type { Account, Transaction } from '@mymoney/shared-types';

const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://publbdokoadgfftznafm.supabase.co';
const SUPABASE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_cy_QaixP0At35trbyjlb_A_aT_s-R5r';

const SecureStoreAdapter = {
  getItem: async (key: string) => {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string) => {
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      // Ignore secure store errors on unsupported environments
    }
  },
  removeItem: async (key: string) => {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Ignore
    }
  },
};

export const mobileSupabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: SecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

function fromDbAccountType(dbType: string): Account['accountType'] {
  switch (dbType) {
    case 'cash':
      return 'cash_wallet';
    case 'upi_wallet':
    case 'credit_card':
      return 'other';
    default:
      return 'savings';
  }
}

export async function fetchMobileLedgerFromSupabase(): Promise<{
  accounts: Account[];
  transactions: Transaction[];
}> {
  const { data: userRes } = await mobileSupabase.auth.getUser();
  if (!userRes.user) return { accounts: [], transactions: [] };

  const [accRes, txRes] = await Promise.all([
    mobileSupabase
      .from('financial_accounts')
      .select('*')
      .eq('is_archived', false)
      .order('created_at', { ascending: true }),
    mobileSupabase
      .from('transactions')
      .select('*, categories(name, color)')
      .order('occurred_at', { ascending: false })
      .limit(200),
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
    openingBalancePaise: Number(a.opening_balance_paise ?? 0),
    balancePaise: Number(a.opening_balance_paise ?? 0),
    isArchived: Boolean(a.is_archived),
  }));

  const computedAccounts = rawAccounts.map((acc) => {
    let bal = acc.openingBalancePaise;
    for (const tx of transactions) {
      if (tx.status !== 'posted') continue;
      if (tx.accountId === acc.id) {
        if (tx.transactionType === 'income' || tx.transactionType === 'refund') {
          bal += tx.amountPaise;
        } else if (tx.transactionType === 'expense' || tx.transactionType === 'transfer') {
          bal -= tx.amountPaise;
        }
      }
      if (tx.toAccountId === acc.id && tx.transactionType === 'transfer') {
        bal += tx.amountPaise;
      }
    }
    return { ...acc, balancePaise: bal };
  });

  return {
    accounts: computedAccounts,
    transactions,
  };
}

export async function pushTransactionToSupabase(tx: Transaction): Promise<string | null> {
  const { data: userRes } = await mobileSupabase.auth.getUser();
  const user = userRes.user;
  if (!user) return null;

  // Ensure an active account exists
  const { data: accs } = await mobileSupabase
    .from('financial_accounts')
    .select('id, account_type')
    .eq('user_id', user.id)
    .eq('is_archived', false)
    .order('created_at', { ascending: true });

  let accountId =
    tx.paymentMethod === 'cash'
      ? accs?.find((a) => a.account_type === 'cash')?.id ?? accs?.[0]?.id
      : accs?.find((a) => a.account_type !== 'cash')?.id ?? accs?.[0]?.id;

  if (!accountId) {
    const { data: created, error } = await mobileSupabase
      .from('financial_accounts')
      .insert({
        user_id: user.id,
        name: tx.paymentMethod === 'cash' ? 'Cash in Hand' : 'Primary Bank / UPI',
        account_type: tx.paymentMethod === 'cash' ? 'cash' : 'bank',
        opening_balance_paise: 0,
      })
      .select('id')
      .single();
    if (error || !created) return null;
    accountId = created.id;
  }

  const kind = tx.transactionType === 'income' || tx.transactionType === 'refund' ? 'income' : 'expense';
  const { data: cats } = await mobileSupabase
    .from('categories')
    .select('id, name')
    .eq('kind', kind);

  const matchedCat =
    cats?.find((c) => c.name.toLowerCase() === tx.categoryName.toLowerCase()) ??
    cats?.find((c) => c.name.toLowerCase() === 'other');

  const idempotencyKey = `s23-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const { data: txId, error: rpcError } = await mobileSupabase.rpc('record_atomic_transaction', {
    p_account_id: accountId,
    p_to_account_id: null,
    p_transaction_type: tx.transactionType,
    p_amount_paise: tx.amountPaise,
    p_payment_method: tx.paymentMethod,
    p_merchant_or_counterparty: tx.merchantOrCounterparty,
    p_notes: tx.notes ?? null,
    p_idempotency_key: idempotencyKey,
    p_occurred_at: tx.occurredAt,
  });

  if (rpcError || !txId) return null;

  await mobileSupabase
    .from('transactions')
    .update({
      category_id: matchedCat?.id ?? null,
      source: tx.source,
      status: tx.status,
    })
    .eq('id', txId);

  return String(txId);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateTransactionInSupabase(tx: Transaction): Promise<void> {
  if (!UUID_REGEX.test(tx.id)) return;
  const { data: userRes } = await mobileSupabase.auth.getUser();
  if (!userRes.user) return;

  const kind = tx.transactionType === 'income' || tx.transactionType === 'refund' ? 'income' : 'expense';
  const { data: cats } = await mobileSupabase
    .from('categories')
    .select('id, name')
    .eq('kind', kind);

  const matchedCat =
    cats?.find((c) => c.name.toLowerCase() === tx.categoryName.toLowerCase()) ??
    cats?.find((c) => c.name.toLowerCase() === 'other');

  await mobileSupabase
    .from('transactions')
    .update({
      transaction_type: tx.transactionType,
      amount_paise: tx.amountPaise,
      payment_method: tx.paymentMethod,
      merchant_or_counterparty: tx.merchantOrCounterparty,
      notes: tx.notes ?? null,
      category_id: matchedCat?.id ?? null,
    })
    .eq('id', tx.id)
    .eq('user_id', userRes.user.id);
}

export async function reverseTransactionInSupabase(id: string): Promise<void> {
  if (!UUID_REGEX.test(id)) return;
  const { data: userRes } = await mobileSupabase.auth.getUser();
  if (!userRes.user) return;

  await mobileSupabase.rpc('reverse_transaction_atomic', {
    p_transaction_id: id,
    p_reason: 'Reversed from mobile app',
  });
}
