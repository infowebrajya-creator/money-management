'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  canDeleteTransaction,
  canEditTransaction,
  canReverseTransaction,
  computeIncomeExpenseSummary,
  filterTransactions,
} from '@mymoney/business-logic';
import { createTransactionValidator } from '@mymoney/validation';
import type {
  Account,
  AttachmentMeta,
  Category,
  PaymentMethod,
  Transaction,
  TransactionType,
} from '@mymoney/shared-types';
import {
  formatINR,
  formatISTDate,
  formatISTTime,
  SAMPLE_ACCOUNTS,
  SAMPLE_CATEGORIES,
  SAMPLE_TRANSACTIONS,
} from '@mymoney/ui';
import {
  deleteDraftInSupabase,
  loadLedgerSnapshot,
  reverseTransactionInSupabase,
  saveAccountToSupabase,
  saveCategoryToSupabase,
  saveTransactionToSupabase,
} from '@/lib/supabase/ledger';
import { AmountDisplay, Badge, Button, Card, Input, Select } from '../ui/primitives';
import { OfflineSyncStatusPanel } from './offline-sync-panel';
import type { ScreenId } from '../app-shell';

interface TransactionFormProps {
  mode: 'expense' | 'income';
  initialDraft?: Transaction | null;
  accounts: Account[];
  categories: Category[];
  onAddCategory: (cat: Category) => void;
  onSubmitTx: (tx: Transaction, isEdit: boolean) => void | Promise<void>;
  onCancel: () => void;
}

export function ReusableTransactionForm({
  mode,
  initialDraft,
  accounts,
  categories,
  onAddCategory,
  onSubmitTx,
  onCancel,
}: TransactionFormProps) {
  const isIncomeMode = mode === 'income';
  const [txType, setTxType] = useState<'expense' | 'income' | 'refund'>(
    initialDraft?.transactionType === 'refund'
      ? 'refund'
      : isIncomeMode
        ? 'income'
        : 'expense',
  );

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.kind === (txType === 'expense' ? 'expense' : 'income')),
    [categories, txType],
  );

  const [amountRupees, setAmountRupees] = useState(
    initialDraft ? String(initialDraft.amountPaise / 100) : '',
  );
  const [accountId, setAccountId] = useState(
    initialDraft?.accountId ?? accounts[0]?.id ?? 'auto-primary',
  );
  const [categoryId, setCategoryId] = useState(
    initialDraft?.categoryId ?? filteredCategories[0]?.id ?? '',
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    initialDraft?.paymentMethod ?? (isIncomeMode ? 'bank_transfer' : 'upi'),
  );
  const [merchant, setMerchant] = useState(
    initialDraft?.merchantOrCounterparty ?? '',
  );
  const [dateStr, setDateStr] = useState(
    initialDraft ? initialDraft.occurredAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
  );
  const [notes, setNotes] = useState(initialDraft?.notes ?? '');
  const [attachment, setAttachment] = useState<AttachmentMeta | undefined>(initialDraft?.attachment);
  const [status, setStatus] = useState<'draft' | 'posted'>(
    initialDraft?.status === 'draft' ? 'draft' : 'posted',
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [showNewCat, setShowNewCat] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachment({
      id: `att-${Date.now()}`,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
    });
  };

  const handleAddCustomCategory = () => {
    if (!newCatName.trim()) return;
    const cat: Category = {
      id: `cat-custom-${Date.now()}`,
      name: newCatName.trim(),
      kind: txType === 'expense' ? 'expense' : 'income',
      color: '#2855E8',
      icon: 'tag',
    };
    onAddCategory(cat);
    setCategoryId(cat.id);
    setNewCatName('');
    setShowNewCat(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = Math.round((Number(amountRupees) || 0) * 100);
    const ownedAccountIds =
      accounts.length > 0 ? accounts.map((a) => a.id) : ['auto-primary'];
    const validator = createTransactionValidator({
      ownedAccountIds,
      validCategories: categories,
    });

    const parsed = validator.safeParse({
      transactionType: txType,
      amountPaise,
      currencyCode: 'INR',
      accountId,
      categoryId,
      paymentMethod,
      merchantOrCounterparty: merchant,
      notes: notes.trim() || undefined,
      occurredAt: `${dateStr}T12:00:00+05:30`,
      status,
    });

    if (!parsed.success) {
      setErrors(parsed.error.issues.map((i) => i.message));
      return;
    }

    setErrors([]);
    const selectedCat = categories.find((c) => c.id === categoryId);
    const tx: Transaction = {
      id: initialDraft?.id ?? `tx-${Date.now()}`,
      accountId,
      categoryId,
      categoryName: selectedCat?.name ?? 'Other',
      categoryColor: selectedCat?.color,
      transactionType: txType,
      amountPaise,
      currencyCode: 'INR',
      paymentMethod,
      merchantOrCounterparty: merchant.trim(),
      notes: notes.trim() || undefined,
      attachment,
      occurredAt: `${dateStr}T12:00:00+05:30`,
      status,
      source: 'manual',
    };
    onSubmitTx(tx, Boolean(initialDraft));
  };

  return (
    <Card padding="p-6" className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold">
            {initialDraft
              ? initialDraft.status === 'draft'
                ? 'Edit Draft Transaction'
                : 'Edit Payment'
              : isIncomeMode
                ? 'Record Income / Refund'
                : 'Record Expense'}
          </h2>
          <p className="text-xs text-[var(--mm-text-secondary)]">
            Validated in integer paise (INR) &middot; Transfers excluded from income/expenses
          </p>
        </div>
        <Badge tone={txType === 'expense' ? 'expense' : txType === 'refund' ? 'blue' : 'success'}>
          {txType.toUpperCase()}
        </Badge>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Amount (INR ₹)"
            type="number"
            step="0.01"
            value={amountRupees}
            onChange={(e) => setAmountRupees(e.target.value)}
            className="text-xl font-bold tabular-nums"
          />
          <Input
            label="Date (IST)"
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
          />
        </div>

        {isIncomeMode && (
          <Select
            label="Classification"
            value={txType}
            onChange={(e) => setTxType(e.target.value as 'income' | 'refund')}
          >
            <option value="income">Personal Income</option>
            <option value="refund">Expense Refund (Distinct from Income)</option>
          </Select>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Select
              label="Category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {filteredCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
            <button
              type="button"
              onClick={() => setShowNewCat(!showNewCat)}
              className="mt-1 text-xs font-semibold text-[#2855E8] hover:underline"
            >
              + Add Custom Category
            </button>
          </div>

          <Select
            label={isIncomeMode ? 'Receiving Account' : 'Payment Account'}
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {accounts.length === 0 ? (
              <option value="auto-primary">Primary Bank / UPI (auto-created)</option>
            ) : (
              accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatINR(a.balancePaise, { showDecimals: false })})
                </option>
              ))
            )}
          </Select>
        </div>

        {showNewCat && (
          <div className="flex items-end gap-2 rounded-xl bg-[var(--mm-surface-subtle)] p-3">
            <div className="flex-1">
              <Input
                label="New Category Name"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="e.g. Pet Care"
              />
            </div>
            <Button type="button" size="sm" onClick={handleAddCustomCategory}>
              Add
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Payment Method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
          >
            <option value="upi">UPI (GPay / PhonePe / BHIM)</option>
            <option value="cash">Physical Cash</option>
            <option value="bank_transfer">Bank Transfer (IMPS/NEFT)</option>
            <option value="card">Debit / Credit Card</option>
            <option value="other">Other</option>
          </Select>
          <Input
            label={isIncomeMode ? 'Income Source / Payer' : 'Merchant / Paid To'}
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
          />
        </div>

        <Input
          label={isIncomeMode ? 'Description / Notes' : 'Notes (Optional)'}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Add description or UTR reference"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--mm-border)] p-3.5 text-xs">
          <span className="inline-flex items-center gap-2 text-[var(--mm-text-secondary)]">
            <Upload className="h-4 w-4" />
            {attachment ? `Attached: ${attachment.fileName}` : 'Attach receipt or document (optional)'}
          </span>
          <label className="cursor-pointer rounded-lg border border-[var(--mm-border)] bg-[var(--mm-surface)] px-3 py-1.5 font-semibold hover:bg-[var(--mm-surface-subtle)]">
            Choose File
            <input type="file" accept="image/*,application/pdf" onChange={handleFileChange} className="hidden" />
          </label>
        </div>

        <Select
          label="Posting Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as 'draft' | 'posted')}
        >
          <option value="posted">Post Immediately</option>
          <option value="draft">Save as Draft (Editable later)</option>
        </Select>

        {errors.length > 0 && (
          <div className="rounded-xl bg-[#E05252]/10 p-3 text-xs font-medium text-[#E05252]">
            {errors.map((err) => (
              <div key={err}>&bull; {err}</div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary">
            <Check className="h-4 w-4" /> {initialDraft ? 'Save Changes' : 'Save Transaction'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function TransactionsWorkspace({
  screen,
  onNavigate,
}: {
  screen: 'transactions' | 'add-expense' | 'add-income';
  onNavigate: (s: ScreenId) => void;
}) {
  const [authenticated, setAuthenticated] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>(SAMPLE_ACCOUNTS);
  const [transactions, setTransactions] = useState<Transaction[]>(SAMPLE_TRANSACTIONS);
  const [categories, setCategories] = useState<Category[]>(SAMPLE_CATEGORIES);
  const [editingDraft, setEditingDraft] = useState<Transaction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    void loadLedgerSnapshot().then((snap) => {
      setAuthenticated(snap.authenticated);
      if (snap.authenticated) {
        setAccounts(snap.accounts);
        setTransactions(snap.transactions);
        setCategories(snap.categories);
      }
    });
  }, []);

  // Filters
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [minRupees, setMinRupees] = useState('');
  const [maxRupees, setMaxRupees] = useState('');

  const filtered = useMemo(
    () =>
      filterTransactions(transactions, {
        search,
        transactionType: typeFilter,
        categoryId: categoryFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        minAmountPaise: minRupees ? Math.round(Number(minRupees) * 100) : undefined,
        maxAmountPaise: maxRupees ? Math.round(Number(maxRupees) * 100) : undefined,
      }),
    [transactions, search, typeFilter, categoryFilter, dateFrom, dateTo, minRupees, maxRupees],
  );

  const summary = useMemo(() => computeIncomeExpenseSummary(transactions), [transactions]);

  const handleSaveTx = async (tx: Transaction, isEdit: boolean) => {
    setActionError(null);
    try {
      let finalTx = tx;
      if (authenticated) {
        let targetAccountId = tx.accountId;
        if (targetAccountId === 'auto-primary' || !targetAccountId) {
          const createdAcc = await saveAccountToSupabase(
            {
              name: 'Primary Bank / UPI',
              accountType: 'savings',
              openingBalancePaise: 0,
            },
            false,
          );
          setAccounts((prev) => [...prev, createdAcc]);
          targetAccountId = createdAcc.id;
        }
        finalTx = await saveTransactionToSupabase({ ...tx, accountId: targetAccountId }, isEdit);
      }
      if (isEdit) {
        setTransactions((prev) => prev.map((t) => (t.id === finalTx.id ? finalTx : t)));
      } else {
        setTransactions((prev) => [finalTx, ...prev]);
      }
      setEditingDraft(null);
      onNavigate('transactions');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save transaction.');
    }
  };

  const handleDeleteDraft = async (id: string) => {
    setActionError(null);
    try {
      if (authenticated) {
        await deleteDraftInSupabase(id);
      }
      setTransactions((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete draft.');
    }
  };

  const handleReversePosted = async (id: string) => {
    setActionError(null);
    try {
      if (authenticated) {
        await reverseTransactionInSupabase(id);
        const snap = await loadLedgerSnapshot();
        if (snap.authenticated) {
          setAccounts(snap.accounts);
          setTransactions(snap.transactions);
        }
      } else {
        setTransactions((prev) =>
          prev.map((t) =>
            t.id === id ? { ...t, status: 'voided', notes: `${t.notes ? `${t.notes} · ` : ''}Reversed` } : t,
          ),
        );
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to reverse transaction.');
    }
  };

  const handleAddCategory = async (cat: Category) => {
    try {
      if (authenticated) {
        const saved = await saveCategoryToSupabase(cat.name, cat.kind);
        setCategories((prev) => [...prev, saved]);
        return;
      }
    } catch {
      // Fallback to local category
    }
    setCategories((prev) => [...prev, cat]);
  };

  if (screen === 'add-expense' || screen === 'add-income' || editingDraft) {
    return (
      <div className="space-y-4">
        {actionError && (
          <div className="mx-auto max-w-2xl rounded-xl border border-[#E05252]/30 bg-[#E05252]/10 px-4 py-2.5 text-xs text-[#E05252]">
            {actionError}
          </div>
        )}
        <ReusableTransactionForm
          mode={editingDraft ? (editingDraft.transactionType === 'income' || editingDraft.transactionType === 'refund' ? 'income' : 'expense') : screen === 'add-income' ? 'income' : 'expense'}
          initialDraft={editingDraft}
          accounts={accounts}
          categories={categories}
          onAddCategory={handleAddCategory}
          onSubmitTx={handleSaveTx}
          onCancel={() => {
            setEditingDraft(null);
            onNavigate('transactions');
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {actionError && (
        <div className="rounded-xl border border-[#E05252]/30 bg-[#E05252]/10 px-4 py-2.5 text-xs text-[#E05252]">
          {actionError}
        </div>
      )}
      <OfflineSyncStatusPanel />
      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <span className="text-xs font-semibold uppercase text-[var(--mm-text-secondary)]">Total Income</span>
          <div className="mt-1 tabular-nums text-2xl font-bold text-[#16A36A]">{formatINR(summary.incomePaise)}</div>
        </Card>
        <Card>
          <span className="text-xs font-semibold uppercase text-[var(--mm-text-secondary)]">Net Expenses (After Refunds)</span>
          <div className="mt-1 tabular-nums text-2xl font-bold text-[#E05252]">{formatINR(summary.netExpensePaise)}</div>
        </Card>
        <Card>
          <span className="text-xs font-semibold uppercase text-[var(--mm-text-secondary)]">Refunds Tracked</span>
          <div className="mt-1 tabular-nums text-2xl font-bold text-[#2855E8]">{formatINR(summary.refundPaise)}</div>
        </Card>
      </div>

      {/* Search & Filters */}
      <Card padding="p-4" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[var(--mm-text-secondary)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
              className="w-full rounded-xl border border-[var(--mm-border)] bg-[var(--mm-bg)] py-2 pl-10 pr-4 text-sm focus:border-[#2855E8] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'expense', 'income', 'refund', 'transfer'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize ${
                  typeFilter === t
                    ? 'bg-[#101B33] text-white dark:bg-[#2855E8]'
                    : 'bg-[var(--mm-surface-subtle)] text-[var(--mm-text-secondary)]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Select label="Category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.kind})</option>
            ))}
          </Select>
          <Input label="From Date" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <Input label="To Date" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            <Input label="Min ₹" type="number" value={minRupees} onChange={(e) => setMinRupees(e.target.value)} placeholder="0" />
            <Input label="Max ₹" type="number" value={maxRupees} onChange={(e) => setMaxRupees(e.target.value)} placeholder="Any" />
          </div>
        </div>
      </Card>

      {/* Transaction List */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="divide-y divide-[var(--mm-border)]">
          {filtered.map((tx) => (
            <div key={tx.id} className={`flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between ${tx.status === 'voided' ? 'opacity-50' : ''}`}>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm">{tx.merchantOrCounterparty}</span>
                  <Badge tone={tx.transactionType === 'income' ? 'success' : tx.transactionType === 'expense' ? 'expense' : tx.transactionType === 'refund' ? 'blue' : 'neutral'}>
                    {tx.transactionType}
                  </Badge>
                  {tx.status !== 'posted' && <Badge tone="gold">{tx.status}</Badge>}
                  {tx.attachment && (
                    <span className="inline-flex items-center gap-1 text-xs text-[#2855E8]">
                      <Paperclip className="h-3 w-3" /> {tx.attachment.fileName}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--mm-text-secondary)]">
                  {tx.categoryName} &middot; {formatISTDate(tx.occurredAt)} at {formatISTTime(tx.occurredAt)}
                  {tx.notes ? ` · ${tx.notes}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <AmountDisplay paise={tx.amountPaise} type={tx.transactionType} className="text-base" />
                {(canEditTransaction(tx) || (tx.status !== 'voided' && tx.transactionType !== 'transfer')) && (
                  <Button variant="outline" size="sm" onClick={() => setEditingDraft(tx)}>
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </Button>
                )}
                {canDeleteTransaction(tx) && (
                  <Button variant="ghost" size="sm" onClick={() => handleDeleteDraft(tx.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-[#E05252]" />
                  </Button>
                )}
                {canReverseTransaction(tx) && (
                  <Button variant="ghost" size="sm" title="Reverse / Void posted transaction" onClick={() => handleReversePosted(tx.id)}>
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => onNavigate('add-income')}>
          <Plus className="h-4 w-4" /> Add Income
        </Button>
        <Button variant="primary" onClick={() => onNavigate('add-expense')}>
          <Plus className="h-4 w-4" /> Add Expense
        </Button>
      </div>
    </div>
  );
}
