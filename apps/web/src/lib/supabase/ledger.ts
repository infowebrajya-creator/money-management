import type {
  Account,
  AccountType,
  Category,
  PaymentMethod,
  Transaction,
} from '@mymoney/shared-types';
import type { PendingDetectedTransaction } from '@mymoney/transaction-engine';
import { computeAllAccountBalances } from '@mymoney/business-logic';
import { SAMPLE_CATEGORIES } from '@mymoney/ui';
import { createSupabaseBrowserClient, isSupabaseConfigured } from './client';

export function toDbAccountType(
  accountType: AccountType,
): 'bank' | 'cash' | 'upi_wallet' | 'credit_card' {
  switch (accountType) {
    case 'cash_wallet':
      return 'cash';
    case 'other':
      return 'upi_wallet';
    default:
      return 'bank';
  }
}

export function fromDbAccountType(dbType: string): AccountType {
  switch (dbType) {
    case 'cash':
      return 'cash_wallet';
    case 'upi_wallet':
    case 'credit_card':
      return 'other';
    case 'bank':
      return 'savings';
    case 'savings':
    case 'current':
    case 'salary':
    case 'cash_wallet':
    case 'fixed_deposit':
    case 'other':
      return dbType;
    default:
      return 'savings';
  }
}

export interface LedgerSnapshot {
  authenticated: boolean;
  userId: string | null;
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
  pendingImports: PendingDetectedTransaction[];
}

export async function loadLedgerSnapshot(): Promise<LedgerSnapshot> {
  if (!isSupabaseConfigured()) {
    return {
      authenticated: false,
      userId: null,
      accounts: [],
      transactions: [],
      categories: SAMPLE_CATEGORIES,
      pendingImports: [],
    };
  }

  const supabase = createSupabaseBrowserClient();
  const { data: userRes } = await supabase.auth.getUser();
  const user = userRes.user;
  if (!user) {
    return {
      authenticated: false,
      userId: null,
      accounts: [],
      transactions: [],
      categories: SAMPLE_CATEGORIES,
      pendingImports: [],
    };
  }

  const [accRes, txRes, catRes, impRes] = await Promise.all([
    supabase
      .from('financial_accounts')
      .select('*, account_balances(current_balance_paise)')
      .order('created_at', { ascending: true }),
    supabase
      .from('transactions')
      .select('*, categories(name, color)')
      .order('occurred_at', { ascending: false })
      .limit(500),
    supabase.from('categories').select('*').order('name', { ascending: true }),
    supabase
      .from('imported_transactions')
      .select('*')
      .eq('match_status', 'pending')
      .order('occurred_at', { ascending: false })
      .limit(100),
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
    upiRefId: t.upi_ref_id ?? undefined,
    upiVpa: t.upi_vpa ?? undefined,
    merchantOrCounterparty: t.merchant_or_counterparty,
    notes: t.notes ?? undefined,
    occurredAt: t.occurred_at,
    status: t.status,
    source: t.source,
  }));

  const rawAccounts: Account[] = (accRes.data ?? []).map((a) => {
    const balanceRow = Array.isArray(a.account_balances)
      ? a.account_balances[0]
      : a.account_balances;
    const opening = Number(a.opening_balance_paise ?? 0);
    const cached =
      balanceRow && balanceRow.current_balance_paise != null
        ? Number(balanceRow.current_balance_paise)
        : opening;

    return {
      id: a.id,
      name: a.name,
      accountType: fromDbAccountType(a.account_type),
      institutionName: a.institution_name ?? undefined,
      maskedNumber: a.masked_number ?? undefined,
      upiId: a.upi_id ?? undefined,
      openingBalancePaise: opening,
      balancePaise: cached,
      isArchived: Boolean(a.is_archived),
    };
  });

  const accounts = computeAllAccountBalances(rawAccounts, transactions);

  const categories: Category[] =
    (catRes.data?.length ?? 0) > 0
      ? (catRes.data ?? []).map((c) => ({
          id: c.id,
          name: c.name,
          kind: c.kind,
          color: c.color ?? '#2855E8',
          icon: c.icon ?? 'circle',
        }))
      : SAMPLE_CATEGORIES;

  const pendingImports: PendingDetectedTransaction[] = (impRes.data ?? []).map((row) => ({
    id: row.id,
    paymentSource: row.raw_source_type === 'upi_notification' ? 'google_pay' : 'bank',
    direction: row.parsed_direction === 'credit' ? 'credit' : 'debit',
    amountPaise: Number(row.parsed_amount_paise),
    merchant: row.parsed_merchant ?? 'Unknown Merchant',
    referenceNumber: row.parsed_upi_ref ?? undefined,
    occurredAt: row.occurred_at,
    fingerprintHash: row.fingerprint_hash,
    confidenceScore: 95,
    status: 'pending',
  }));

  return {
    authenticated: true,
    userId: user.id,
    accounts,
    transactions,
    categories,
    pendingImports,
  };
}

export async function saveAccountToSupabase(
  input: {
    id?: string;
    name: string;
    accountType: AccountType;
    institutionName?: string;
    maskedNumber?: string;
    openingBalancePaise: number;
  },
  isEdit: boolean,
): Promise<Account> {
  const supabase = createSupabaseBrowserClient();
  const { data: userRes } = await supabase.auth.getUser();
  const user = userRes.user;
  if (!user) throw new Error('Sign in required to save accounts.');

  const dbPayload = {
    name: input.name.trim() || 'New Account',
    account_type: toDbAccountType(input.accountType),
    institution_name: input.institutionName?.trim() || null,
    masked_number: input.maskedNumber?.trim().slice(0, 4) || null,
    opening_balance_paise: input.openingBalancePaise,
  };

  if (isEdit && input.id) {
    const { data, error } = await supabase
      .from('financial_accounts')
      .update(dbPayload)
      .eq('id', input.id)
      .eq('user_id', user.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);

    return {
      id: data.id,
      name: data.name,
      accountType: fromDbAccountType(data.account_type),
      institutionName: data.institution_name ?? undefined,
      maskedNumber: data.masked_number ?? undefined,
      openingBalancePaise: Number(data.opening_balance_paise),
      balancePaise: Number(data.opening_balance_paise),
      isArchived: Boolean(data.is_archived),
    };
  }

  const { data, error } = await supabase
    .from('financial_accounts')
    .insert({ user_id: user.id, ...dbPayload })
    .select('*')
    .single();
  if (error) throw new Error(error.message);

  return {
    id: data.id,
    name: data.name,
    accountType: fromDbAccountType(data.account_type),
    institutionName: data.institution_name ?? undefined,
    maskedNumber: data.masked_number ?? undefined,
    openingBalancePaise: Number(data.opening_balance_paise),
    balancePaise: Number(data.opening_balance_paise),
    isArchived: Boolean(data.is_archived),
  };
}

export async function toggleArchiveAccountInSupabase(
  id: string,
  isArchived: boolean,
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase
    .from('financial_accounts')
    .update({ is_archived: isArchived })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function saveCategoryToSupabase(
  name: string,
  kind: 'income' | 'expense',
): Promise<Category> {
  const supabase = createSupabaseBrowserClient();
  const { data: userRes } = await supabase.auth.getUser();
  const user = userRes.user;
  if (!user) throw new Error('Sign in required to create categories.');

  const { data, error } = await supabase
    .from('categories')
    .insert({
      user_id: user.id,
      name: name.trim(),
      kind,
      color: '#2855E8',
      icon: 'tag',
      is_system: false,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);

  return {
    id: data.id,
    name: data.name,
    kind: data.kind,
    color: data.color,
    icon: data.icon,
  };
}

export async function saveTransactionToSupabase(
  tx: Transaction,
  isEdit: boolean,
): Promise<Transaction> {
  const supabase = createSupabaseBrowserClient();
  const { data: userRes } = await supabase.auth.getUser();
  const user = userRes.user;
  if (!user) throw new Error('Sign in required to save transactions.');

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const categoryUuid = tx.categoryId && uuidRegex.test(tx.categoryId) ? tx.categoryId : null;

  if (isEdit && uuidRegex.test(tx.id)) {
    const { data, error } = await supabase
      .from('transactions')
      .update({
        account_id: tx.accountId,
        category_id: categoryUuid,
        transaction_type: tx.transactionType,
        amount_paise: tx.amountPaise,
        payment_method: tx.paymentMethod,
        merchant_or_counterparty: tx.merchantOrCounterparty,
        notes: tx.notes ?? null,
        occurred_at: tx.occurredAt,
        status: tx.status,
      })
      .eq('id', tx.id)
      .eq('user_id', user.id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return { ...tx, id: data.id };
  }

  const idempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const { data: txId, error: rpcError } = await supabase.rpc('record_atomic_transaction', {
    p_account_id: tx.accountId,
    p_to_account_id: tx.toAccountId ?? null,
    p_transaction_type: tx.transactionType,
    p_amount_paise: tx.amountPaise,
    p_payment_method: tx.paymentMethod,
    p_merchant_or_counterparty: tx.merchantOrCounterparty,
    p_notes: tx.notes ?? null,
    p_idempotency_key: idempotencyKey,
    p_occurred_at: tx.occurredAt,
  });

  if (rpcError || !txId) {
    throw new Error(rpcError?.message ?? 'Failed to record transaction.');
  }

  if (categoryUuid || tx.status !== 'posted' || tx.source !== 'manual') {
    await supabase
      .from('transactions')
      .update({
        category_id: categoryUuid,
        status: tx.status,
        source: tx.source,
      })
      .eq('id', txId);
  }

  return { ...tx, id: String(txId) };
}

export async function deleteDraftInSupabase(id: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase
    .from('transactions')
    .delete()
    .eq('id', id)
    .eq('status', 'draft');
  if (error) throw new Error(error.message);
}

export async function reverseTransactionInSupabase(
  id: string,
  reason = 'User reversal',
): Promise<string> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.rpc('reverse_transaction_atomic', {
    p_transaction_id: id,
    p_reason: reason,
  });
  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to reverse transaction.');
  }
  return String(data);
}

export async function executeTransferInSupabase(params: {
  fromAccountId: string;
  toAccountId: string;
  amountPaise: number;
  paymentMethod: PaymentMethod;
  notes?: string;
}): Promise<string> {
  const supabase = createSupabaseBrowserClient();
  const { data, error } = await supabase.rpc('execute_transfer_atomic', {
    p_from_account_id: params.fromAccountId,
    p_to_account_id: params.toAccountId,
    p_amount_paise: params.amountPaise,
    p_payment_method: params.paymentMethod,
    p_notes: params.notes ?? null,
    p_idempotency_key: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    p_occurred_at: new Date().toISOString(),
  });
  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to execute transfer.');
  }
  return String(data);
}

export async function savePendingTagToSupabase(params: {
  item: PendingDetectedTransaction;
  categoryName: string;
  reason?: string;
}): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  const { data: userRes } = await supabase.auth.getUser();
  const user = userRes.user;
  if (!user) return; // Local preview mode when signed out

  // Ensure user has at least one active account
  let { data: accounts } = await supabase
    .from('financial_accounts')
    .select('id, account_type')
    .eq('user_id', user.id)
    .eq('is_archived', false)
    .order('created_at', { ascending: true });

  let accountId = accounts?.[0]?.id as string | undefined;
  if (!accountId) {
    const created = await saveAccountToSupabase(
      {
        name: 'Primary Bank / UPI',
        accountType: 'savings',
        openingBalancePaise: 0,
      },
      false,
    );
    accountId = created.id;
  }

  // Match category by name + kind
  const kind = params.item.direction === 'credit' ? 'income' : 'expense';
  const { data: cats } = await supabase
    .from('categories')
    .select('id, name, kind')
    .eq('kind', kind);
  const matchedCat =
    cats?.find((c) => c.name.toLowerCase() === params.categoryName.toLowerCase()) ??
    cats?.find((c) => c.name.toLowerCase() === 'other');

  await saveTransactionToSupabase(
    {
      id: `pending-${params.item.id}`,
      accountId,
      categoryId: matchedCat?.id,
      categoryName: matchedCat?.name ?? params.categoryName,
      transactionType: kind,
      amountPaise: params.item.amountPaise,
      paymentMethod: 'upi',
      merchantOrCounterparty: params.item.merchant,
      notes: params.reason,
      occurredAt: params.item.occurredAt,
      status: 'posted',
      source: 'upi_auto',
    },
    false,
  );

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(params.item.id)) {
    await supabase
      .from('imported_transactions')
      .update({ match_status: 'confirmed' })
      .eq('id', params.item.id);
  }
}

export async function dismissPendingImportInSupabase(id: string): Promise<void> {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id) || !isSupabaseConfigured()) return;
  const supabase = createSupabaseBrowserClient();
  await supabase
    .from('imported_transactions')
    .update({ match_status: 'dismissed' })
    .eq('id', id);
}
