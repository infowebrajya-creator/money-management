'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeftRight,
  Banknote,
  Building2,
  CheckCircle2,
  Edit3,
  History,
  Landmark,
  PiggyBank,
  Plus,
  Scale,
  Wallet,
} from 'lucide-react';
import {
  computeAllAccountBalances,
  computeCashLedgerSummary,
  computeReconciliationDeltaPaise,
  computeTotalBalancePaise,
} from '@mymoney/business-logic';
import type { Account, AccountType, Transaction } from '@mymoney/shared-types';
import { formatINR, formatISTDate, SAMPLE_ACCOUNTS, SAMPLE_TRANSACTIONS } from '@mymoney/ui';
import {
  executeTransferInSupabase,
  loadLedgerSnapshot,
  saveAccountToSupabase,
  toggleArchiveAccountInSupabase,
} from '@/lib/supabase/ledger';
import { AmountDisplay, Badge, Button, Card, Input, Select } from '../ui/primitives';

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  savings: 'Savings Account',
  current: 'Current Account',
  salary: 'Salary Account',
  cash_wallet: 'Cash Wallet',
  fixed_deposit: 'Fixed Deposit',
  other: 'Other Account',
};

function iconForAccountType(type: AccountType) {
  switch (type) {
    case 'cash_wallet':
      return Banknote;
    case 'fixed_deposit':
      return PiggyBank;
    case 'current':
      return Building2;
    case 'other':
      return Wallet;
    default:
      return Landmark;
  }
}

export function AccountsAndCashModule({ mode }: { mode: 'accounts' | 'cash' }) {
  const [authenticated, setAuthenticated] = useState(false);
  const [rawAccounts, setRawAccounts] = useState<Account[]>(SAMPLE_ACCOUNTS);
  const [transactions, setTransactions] = useState<Transaction[]>(SAMPLE_TRANSACTIONS);
  const [showArchived, setShowArchived] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    void loadLedgerSnapshot().then((snap) => {
      setAuthenticated(snap.authenticated);
      if (snap.authenticated) {
        setRawAccounts(snap.accounts);
        setTransactions(snap.transactions);
        const first = snap.accounts[0];
        const second = snap.accounts[1];
        if (first && second) {
          setTransferFromId(first.id);
          setTransferToId(second.id);
        } else if (first) {
          setTransferFromId(first.id);
          setTransferToId(first.id);
        }
      }
    });
  }, []);

  // Derived transaction-based balances (single source of truth)
  const accounts = useMemo(
    () => computeAllAccountBalances(rawAccounts, transactions),
    [rawAccounts, transactions],
  );
  const totalBalancePaise = useMemo(() => computeTotalBalancePaise(accounts), [accounts]);
  const cashAccount = useMemo(
    () => accounts.find((a) => a.accountType === 'cash_wallet') ?? accounts[0] ?? null,
    [accounts],
  );
  const cashSummary = useMemo(
    () =>
      cashAccount
        ? computeCashLedgerSummary(cashAccount, transactions)
        : {
            openingCashPaise: 0,
            cashReceivedPaise: 0,
            cashWithdrawalsInPaise: 0,
            cashExpensesPaise: 0,
            cashDepositsOutPaise: 0,
            cashAdjustmentsNetPaise: 0,
            currentCashPaise: 0,
          },
    [cashAccount, transactions],
  );

  // Modal / panel state
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [reconcileTarget, setReconcileTarget] = useState<Account | null>(null);
  const [actualRupees, setActualRupees] = useState('');
  const [transferAmountRupees, setTransferAmountRupees] = useState('5000');
  const [transferFromId, setTransferFromId] = useState('acc-hdfc');
  const [transferToId, setTransferToId] = useState('acc-cash');
  const [cashActionType, setCashActionType] = useState<'expense' | 'income' | 'withdrawal' | 'deposit' | 'adjustment'>('withdrawal');
  const [cashActionRupees, setCashActionRupees] = useState('5000');
  const [cashActionNote, setCashActionNote] = useState('');

  // Add/Edit Account Form
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<AccountType>('savings');
  const [formInstitution, setFormInstitution] = useState('');
  const [formMasked, setFormMasked] = useState('');
  const [formOpeningRupees, setFormOpeningRupees] = useState('0');

  const openAddModal = () => {
    setEditingAccount(null);
    setFormName('');
    setFormType('savings');
    setFormInstitution('');
    setFormMasked('');
    setFormOpeningRupees('0');
    setShowAddAccount(true);
  };

  const openEditModal = (acc: Account) => {
    setEditingAccount(acc);
    setFormName(acc.name);
    setFormType(acc.accountType);
    setFormInstitution(acc.institutionName ?? '');
    setFormMasked(acc.maskedNumber ?? '');
    setFormOpeningRupees(String(acc.openingBalancePaise / 100));
    setShowAddAccount(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const openingPaise = Math.round((Number(formOpeningRupees) || 0) * 100);
    try {
      if (authenticated) {
        const saved = await saveAccountToSupabase(
          {
            id: editingAccount?.id,
            name: formName.trim() || editingAccount?.name || 'New Account',
            accountType: formType,
            institutionName: formInstitution.trim() || undefined,
            maskedNumber: formMasked.trim().slice(0, 4) || undefined,
            openingBalancePaise: openingPaise,
          },
          Boolean(editingAccount),
        );
        if (editingAccount) {
          setRawAccounts((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
        } else {
          setRawAccounts((prev) => [...prev, saved]);
        }
      } else if (editingAccount) {
        setRawAccounts((prev) =>
          prev.map((a) =>
            a.id === editingAccount.id
              ? {
                  ...a,
                  name: formName.trim() || a.name,
                  accountType: formType,
                  institutionName: formInstitution.trim() || undefined,
                  maskedNumber: formMasked.trim().slice(0, 4) || undefined,
                  openingBalancePaise: openingPaise,
                }
              : a,
          ),
        );
      } else {
        const newAcc: Account = {
          id: `acc-${Date.now()}`,
          name: formName.trim() || 'New Account',
          accountType: formType,
          institutionName: formInstitution.trim() || undefined,
          maskedNumber: formMasked.trim().slice(0, 4) || undefined,
          openingBalancePaise: openingPaise,
          balancePaise: openingPaise,
        };
        setRawAccounts((prev) => [...prev, newAcc]);
      }
      setShowAddAccount(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save account.');
    }
  };

  const toggleArchive = async (id: string) => {
    setActionError(null);
    const current = rawAccounts.find((a) => a.id === id);
    const nextArchived = !current?.isArchived;
    try {
      if (authenticated) {
        await toggleArchiveAccountInSupabase(id, nextArchived);
      }
      setRawAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, isArchived: nextArchived } : a)));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update account.');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const amountPaise = Math.round((Number(transferAmountRupees) || 0) * 100);
    if (amountPaise <= 0 || transferFromId === transferToId) return;

    const fromAcc = accounts.find((a) => a.id === transferFromId);
    const toAcc = accounts.find((a) => a.id === transferToId);
    const paymentMethod = toAcc?.accountType === 'cash_wallet' ? 'cash' : 'bank_transfer';

    try {
      if (authenticated) {
        await executeTransferInSupabase({
          fromAccountId: transferFromId,
          toAccountId: transferToId,
          amountPaise,
          paymentMethod,
          notes: 'Atomic balance transfer (Total balance unchanged)',
        });
        const snap = await loadLedgerSnapshot();
        if (snap.authenticated) {
          setRawAccounts(snap.accounts);
          setTransactions(snap.transactions);
        }
        return;
      }

      const newTx: Transaction = {
        id: `tx-tr-${Date.now()}`,
        accountId: transferFromId,
        toAccountId: transferToId,
        categoryName: 'Self Transfer',
        transactionType: 'transfer',
        amountPaise,
        paymentMethod,
        merchantOrCounterparty: `${fromAcc?.name ?? 'Account'} → ${toAcc?.name ?? 'Account'}`,
        notes: 'Atomic balance transfer (Total balance unchanged)',
        occurredAt: new Date().toISOString(),
        status: 'posted',
        source: 'manual',
      };
      setTransactions((prev) => [newTx, ...prev]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to execute transfer.');
    }
  };

  const handleReconcile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconcileTarget) return;
    const actualPaise = Math.round((Number(actualRupees) || 0) * 100);
    const { deltaPaise, direction } = computeReconciliationDeltaPaise(reconcileTarget.balancePaise, actualPaise);

    if (direction !== 'matched') {
      const adjTx: Transaction = {
        id: `tx-rec-${Date.now()}`,
        accountId: reconcileTarget.id,
        categoryName: direction === 'surplus' ? 'Balance Adjustment (+)' : 'Balance Adjustment (-)',
        transactionType: 'adjustment',
        amountPaise: Math.abs(deltaPaise),
        paymentMethod: reconcileTarget.accountType === 'cash_wallet' ? 'cash' : 'other',
        merchantOrCounterparty: 'Balance Reconciliation',
        notes: direction === 'surplus' ? 'Reconciled surplus' : 'Reconciled shortage',
        occurredAt: new Date().toISOString(),
        status: 'posted',
        source: 'manual',
      };
      setTransactions((prev) => [adjTx, ...prev]);
    }
    setRawAccounts((prev) =>
      prev.map((a) => (a.id === reconcileTarget.id ? { ...a, lastReconciledAt: new Date().toISOString() } : a)),
    );
    setReconcileTarget(null);
  };

  const handleCashAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashAccount) return;
    const amountPaise = Math.round((Number(cashActionRupees) || 0) * 100);
    if (amountPaise <= 0) return;

    const bankAcc = accounts.find((a) => a.accountType === 'savings' || a.accountType === 'salary') ?? accounts[0];
    if (!bankAcc && (cashActionType === 'withdrawal' || cashActionType === 'deposit')) return;
    let newTx: Transaction;

    if (cashActionType === 'withdrawal' && bankAcc) {
      newTx = {
        id: `tx-cw-${Date.now()}`,
        accountId: bankAcc.id,
        toAccountId: cashAccount.id,
        categoryName: 'Self Transfer',
        transactionType: 'transfer',
        amountPaise,
        paymentMethod: 'cash',
        merchantOrCounterparty: `ATM Withdrawal (${bankAcc.name} → Cash)`,
        notes: cashActionNote || 'Bank -₹, Cash +₹ (Total unchanged)',
        occurredAt: new Date().toISOString(),
        status: 'posted',
        source: 'manual',
      };
    } else if (cashActionType === 'deposit' && bankAcc) {
      newTx = {
        id: `tx-cd-${Date.now()}`,
        accountId: cashAccount.id,
        toAccountId: bankAcc.id,
        categoryName: 'Self Transfer',
        transactionType: 'transfer',
        amountPaise,
        paymentMethod: 'cash',
        merchantOrCounterparty: `Cash Deposit (Cash → ${bankAcc.name})`,
        notes: cashActionNote || 'Cash -₹, Bank +₹ (Total unchanged)',
        occurredAt: new Date().toISOString(),
        status: 'posted',
        source: 'manual',
      };
    } else if (cashActionType === 'income') {
      newTx = {
        id: `tx-ci-${Date.now()}`,
        accountId: cashAccount.id,
        categoryName: 'Cash Received',
        transactionType: 'income',
        amountPaise,
        paymentMethod: 'cash',
        merchantOrCounterparty: cashActionNote || 'Cash Received',
        occurredAt: new Date().toISOString(),
        status: 'posted',
        source: 'manual',
      };
    } else if (cashActionType === 'adjustment') {
      newTx = {
        id: `tx-ca-${Date.now()}`,
        accountId: cashAccount.id,
        categoryName: 'Cash Shortage (-)',
        transactionType: 'adjustment',
        amountPaise,
        paymentMethod: 'cash',
        merchantOrCounterparty: 'Cash Adjustment',
        notes: cashActionNote || 'Manual cash adjustment',
        occurredAt: new Date().toISOString(),
        status: 'posted',
        source: 'manual',
      };
    } else {
      newTx = {
        id: `tx-ce-${Date.now()}`,
        accountId: cashAccount.id,
        categoryName: 'Food & Dining',
        transactionType: 'expense',
        amountPaise,
        paymentMethod: 'cash',
        merchantOrCounterparty: cashActionNote || 'Cash Expense',
        occurredAt: new Date().toISOString(),
        status: 'posted',
        source: 'manual',
      };
    }

    setTransactions((prev) => [newTx, ...prev]);
    setCashActionNote('');
  };

  const visibleAccounts = accounts.filter((a) => showArchived || !a.isArchived);
  const historyAccount = accounts.find((a) => a.id === selectedHistoryId);
  const historyTransactions = selectedHistoryId
    ? transactions.filter((t) => t.accountId === selectedHistoryId || t.toAccountId === selectedHistoryId)
    : [];
  const cashHistory = cashAccount
    ? transactions.filter((t) => t.accountId === cashAccount.id || t.toAccountId === cashAccount.id)
    : [];

  if (mode === 'cash') {
    return (
      <div className="space-y-6">
        {/* Cash Ledger Summary */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-[var(--mm-border)]">
            <span className="text-xs text-[var(--mm-text-secondary)]">Current cash in hand</span>
            <div className="mt-2 tabular-nums text-[28px] font-medium">{formatINR(cashSummary.currentCashPaise, { showDecimals: false })}</div>
            <p className="mt-1 text-xs text-[var(--mm-text-muted)]">Opening: {formatINR(cashSummary.openingCashPaise, { showDecimals: false })}</p>
          </Card>
          <Card>
            <span className="text-xs uppercase tracking-wider text-[var(--mm-text-secondary)]">Withdrawals + Received</span>
            <div className="mt-2 tabular-nums text-2xl font-bold text-[#16A36A]">
              +{formatINR(cashSummary.cashWithdrawalsInPaise + cashSummary.cashReceivedPaise, { showDecimals: false })}
            </div>
            <p className="mt-1 text-xs text-[var(--mm-text-secondary)]">
              ATM: {formatINR(cashSummary.cashWithdrawalsInPaise, { showDecimals: false })} &middot; Received: {formatINR(cashSummary.cashReceivedPaise, { showDecimals: false })}
            </p>
          </Card>
          <Card>
            <span className="text-xs uppercase tracking-wider text-[var(--mm-text-secondary)]">Expenses + Bank Deposits</span>
            <div className="mt-2 tabular-nums text-2xl font-bold text-[#E05252]">
              -{formatINR(cashSummary.cashExpensesPaise + cashSummary.cashDepositsOutPaise, { showDecimals: false })}
            </div>
            <p className="mt-1 text-xs text-[var(--mm-text-secondary)]">
              Spent: {formatINR(cashSummary.cashExpensesPaise, { showDecimals: false })} &middot; Deposited: {formatINR(cashSummary.cashDepositsOutPaise, { showDecimals: false })}
            </p>
          </Card>
          <Card className="flex flex-col justify-between">
            <div>
              <span className="text-xs uppercase tracking-wider text-[var(--mm-text-secondary)]">Daily Cash Reconciliation</span>
              <div className="mt-1 tabular-nums text-sm font-semibold">
                Adjustments: {formatINR(cashSummary.cashAdjustmentsNetPaise, { showSign: true })}
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={!cashAccount}
              onClick={() => {
                if (!cashAccount) return;
                setReconcileTarget(cashAccount);
                setActualRupees(String(cashAccount.balancePaise / 100));
              }}
            >
              <Scale className="h-4 w-4" /> Reconcile Cash
            </Button>
          </Card>
        </div>

        {/* Quick Cash Operations */}
        <Card>
          <h2 className="mb-3 text-base font-bold">Record Cash Movement</h2>
          <form onSubmit={handleCashAction} className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
            <Select label="Operation" value={cashActionType} onChange={(e) => setCashActionType(e.target.value as typeof cashActionType)}>
              <option value="withdrawal">Cash Withdrawal (Bank → Cash)</option>
              <option value="deposit">Cash Deposit (Cash → Bank)</option>
              <option value="expense">Cash Expense</option>
              <option value="income">Cash Received</option>
              <option value="adjustment">Cash Adjustment (-)</option>
            </Select>
            <Input label="Amount (₹)" type="number" step="0.01" value={cashActionRupees} onChange={(e) => setCashActionRupees(e.target.value)} />
            <Input label="Notes / Merchant" placeholder="e.g. ATM, Tea, Deposit" value={cashActionNote} onChange={(e) => setCashActionNote(e.target.value)} />
            <Button type="submit" variant="primary">Post to Cash Ledger</Button>
          </form>
        </Card>

        {/* Cash History */}
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold">Cash History</h2>
            <Badge tone="gold">Total Portfolio: {formatINR(totalBalancePaise, { showDecimals: false })}</Badge>
          </div>
          <div className="divide-y divide-[var(--mm-border)]">
            {cashHistory.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-semibold">{tx.merchantOrCounterparty}</p>
                  <p className="text-xs text-[var(--mm-text-secondary)]">
                    {formatISTDate(tx.occurredAt)} {tx.notes ? `· ${tx.notes}` : ''}
                  </p>
                </div>
                <AmountDisplay
                  paise={tx.amountPaise}
                  type={tx.toAccountId === cashAccount?.id ? 'income' : tx.transactionType === 'transfer' ? 'expense' : tx.transactionType}
                />
              </div>
            ))}
          </div>
        </Card>

        {reconcileTarget && (
          <Card className="border-[#2855E8]">
            <form onSubmit={handleReconcile} className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="flex-1">
                <h3 className="font-bold text-sm">Reconcile {reconcileTarget.name}</h3>
                <p className="text-xs text-[var(--mm-text-secondary)]">Book balance: {formatINR(reconcileTarget.balancePaise)}</p>
              </div>
              <Input label="Actual Counted Cash (₹)" type="number" step="0.01" value={actualRupees} onChange={(e) => setActualRupees(e.target.value)} />
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setReconcileTarget(null)}>Cancel</Button>
                <Button type="submit" variant="primary">Apply Reconciliation</Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--mm-text-secondary)]">Total Financial Balance</span>
          <div className="tabular-nums text-2xl font-bold">{formatINR(totalBalancePaise)}</div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowArchived(!showArchived)}>
            <Archive className="h-4 w-4" /> {showArchived ? 'Hide Archived' : 'Show Archived'}
          </Button>
          <Button variant="primary" size="sm" onClick={openAddModal}>
            <Plus className="h-4 w-4" /> Add Account
          </Button>
        </div>
      </div>

      {/* Accounts Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visibleAccounts.map((acc) => {
          const Icon = iconForAccountType(acc.accountType);
          return (
            <Card key={acc.id} className={`flex flex-col justify-between space-y-4 ${acc.isArchived ? 'opacity-60' : ''}`}>
              <div className="flex items-start justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--mm-surface-subtle)] text-[#2855E8]">
                  <Icon className="h-5 w-5" />
                </div>
                <Badge tone="neutral">{ACCOUNT_TYPE_LABELS[acc.accountType]}</Badge>
              </div>

              <div>
                <h3 className="font-bold text-base">{acc.name}</h3>
                <p className="text-xs text-[var(--mm-text-secondary)]">
                  {acc.institutionName ? `${acc.institutionName} ` : ''}
                  {acc.maskedNumber ? `•••• ${acc.maskedNumber}` : acc.upiId ?? 'Cash'}
                </p>
              </div>

              <div className="border-t border-[var(--mm-border)] pt-3">
                <div className="tabular-nums text-2xl font-bold">{formatINR(acc.balancePaise)}</div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => setSelectedHistoryId(acc.id)}>
                    <History className="h-3.5 w-3.5" /> History
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => openEditModal(acc)}>
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setReconcileTarget(acc);
                      setActualRupees(String(acc.balancePaise / 100));
                    }}
                  >
                    <Scale className="h-3.5 w-3.5" /> Reconcile
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => toggleArchive(acc.id)}>
                    {acc.isArchived ? 'Restore' : 'Archive'}
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Atomic Transfer Widget */}
      <Card>
        <div className="mb-3 flex items-center gap-2">
          <ArrowLeftRight className="h-4 w-4 text-[#2855E8]" />
          <h2 className="text-base font-bold">Atomic Transfer / Bank-to-Cash Withdrawal</h2>
        </div>
        <form onSubmit={handleTransfer} className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
          <Select label="From Account" value={transferFromId} onChange={(e) => setTransferFromId(e.target.value)}>
            {accounts.filter((a) => !a.isArchived).map((a) => (
              <option key={a.id} value={a.id}>{a.name} ({formatINR(a.balancePaise, { showDecimals: false })})</option>
            ))}
          </Select>
          <Select label="To Account" value={transferToId} onChange={(e) => setTransferToId(e.target.value)}>
            {accounts.filter((a) => !a.isArchived).map((a) => (
              <option key={a.id} value={a.id}>{a.name} ({formatINR(a.balancePaise, { showDecimals: false })})</option>
            ))}
          </Select>
          <Input label="Amount (₹)" type="number" step="0.01" value={transferAmountRupees} onChange={(e) => setTransferAmountRupees(e.target.value)} />
          <Button type="submit" variant="navy">Execute Transfer</Button>
        </form>
      </Card>

      {/* Add/Edit Account Modal Panel */}
      {showAddAccount && (
        <Card className="border-[#2855E8]">
          <h3 className="mb-4 text-base font-bold">{editingAccount ? 'Edit Account' : 'Add Financial Account'}</h3>
          <form onSubmit={handleSaveAccount} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Account Name" required value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="e.g. Axis Current" />
            <Select label="Account Type" value={formType} onChange={(e) => setFormType(e.target.value as AccountType)}>
              <option value="savings">Savings Account</option>
              <option value="current">Current Account</option>
              <option value="salary">Salary Account</option>
              <option value="cash_wallet">Cash Wallet</option>
              <option value="fixed_deposit">Fixed Deposit</option>
              <option value="other">Other Financial Account</option>
            </Select>
            <Input label="Institution (Optional)" value={formInstitution} onChange={(e) => setFormInstitution(e.target.value)} placeholder="HDFC / SBI / ICICI" />
            <Input label="Last 4 Digits (Optional)" maxLength={4} value={formMasked} onChange={(e) => setFormMasked(e.target.value)} placeholder="4821" />
            <Input label="Opening Balance (₹)" type="number" step="0.01" value={formOpeningRupees} onChange={(e) => setFormOpeningRupees(e.target.value)} />
            <div className="flex items-end justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowAddAccount(false)}>Cancel</Button>
              <Button type="submit" variant="primary">Save Account</Button>
            </div>
          </form>
        </Card>
      )}

      {/* Reconcile Panel */}
      {reconcileTarget && (
        <Card className="border-[#C9A45C]">
          <form onSubmit={handleReconcile} className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CheckCircle2 className="h-4 w-4 text-[#C9A45C]" /> Reconcile {reconcileTarget.name}
              </div>
              <p className="text-xs text-[var(--mm-text-secondary)]">Current book balance: {formatINR(reconcileTarget.balancePaise)}</p>
            </div>
            <Input label="Actual Bank / Wallet Balance (₹)" type="number" step="0.01" value={actualRupees} onChange={(e) => setActualRupees(e.target.value)} />
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setReconcileTarget(null)}>Cancel</Button>
              <Button type="submit" variant="gold">Reconcile</Button>
            </div>
          </form>
        </Card>
      )}

      {/* Account History Panel */}
      {historyAccount && (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-bold">{historyAccount.name} — Account History</h3>
            <Button variant="ghost" size="sm" onClick={() => setSelectedHistoryId(null)}>Close</Button>
          </div>
          <div className="divide-y divide-[var(--mm-border)]">
            {historyTransactions.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="text-sm font-semibold">{tx.merchantOrCounterparty}</p>
                  <p className="text-xs text-[var(--mm-text-secondary)]">{formatISTDate(tx.occurredAt)} &middot; {tx.transactionType}</p>
                </div>
                <AmountDisplay
                  paise={tx.amountPaise}
                  type={tx.toAccountId === historyAccount.id ? 'income' : tx.transactionType === 'transfer' ? 'expense' : tx.transactionType}
                />
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
