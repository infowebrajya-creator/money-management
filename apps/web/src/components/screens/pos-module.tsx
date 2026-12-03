'use client';

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Car,
  Check,
  Circle,
  Cpu,
  Film,
  Fuel,
  Heart,
  Home,
  Laptop,
  RotateCcw,
  ShoppingBag,
  Smartphone,
  Tag,
  Utensils,
  X,
  Zap,
} from 'lucide-react';
import type { Account, Category, PaymentMethod, Transaction } from '@mymoney/shared-types';
import { formatINR } from '@mymoney/ui';
import {
  loadLedgerSnapshot,
  saveAccountToSupabase,
  saveTransactionToSupabase,
} from '@/lib/supabase/ledger';
import { Badge, Button, Card, Input } from '../ui/primitives';

interface PosTile {
  name: string;
  color: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const EXPENSE_TILES: PosTile[] = [
  { name: 'Food', color: '#2855E8', icon: Utensils },
  { name: 'Groceries', color: '#16A36A', icon: ShoppingBag },
  { name: 'Petrol', color: '#C9A45C', icon: Fuel },
  { name: 'Electricity', color: '#F59E0B', icon: Zap },
  { name: 'Rent', color: '#E05252', icon: Home },
  { name: 'Electronics', color: '#0EA5E9', icon: Cpu },
  { name: 'Transportation', color: '#38BDF8', icon: Car },
  { name: 'Shopping', color: '#8B5CF6', icon: Tag },
  { name: 'Mobile', color: '#6366F1', icon: Smartphone },
  { name: 'Healthcare', color: '#EF4444', icon: Heart },
  { name: 'Entertainment', color: '#A855F7', icon: Film },
  { name: 'Education', color: '#3B82F6', icon: BookOpen },
  { name: 'Other', color: '#697386', icon: Circle },
];

const INCOME_TILES: PosTile[] = [
  { name: 'Salary', color: '#16A36A', icon: Briefcase },
  { name: 'Freelancing', color: '#2855E8', icon: Laptop },
  { name: 'Business', color: '#C9A45C', icon: Tag },
  { name: 'Refunds', color: '#6366F1', icon: RotateCcw },
  { name: 'Other', color: '#697386', icon: Circle },
];

const QUICK_AMOUNTS = [50, 100, 200, 500, 1000];

export function PosQuickEntryModule() {
  const [mode, setMode] = useState<'expense' | 'income'>('expense');
  const [authenticated, setAuthenticated] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedTile, setSelectedTile] = useState<PosTile | null>(null);
  const [amountRupees, setAmountRupees] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [accountId, setAccountId] = useState('');
  const [merchant, setMerchant] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    void loadLedgerSnapshot().then((snap) => {
      setAuthenticated(snap.authenticated);
      setAccounts(snap.accounts);
      setCategories(snap.categories);
      if (snap.accounts[0]) setAccountId(snap.accounts[0].id);
    });
  }, []);

  const tiles = mode === 'expense' ? EXPENSE_TILES : INCOME_TILES;

  const openTile = (tile: PosTile) => {
    setSelectedTile(tile);
    setAmountRupees('');
    setMerchant('');
    setNotes('');
    setPaymentMethod(mode === 'income' ? 'bank_transfer' : 'upi');
    setFeedback(null);
  };

  const addQuickAmount = (delta: number) => {
    const current = Number(amountRupees) || 0;
    setAmountRupees(String(current + delta));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTile || saving) return;
    const rupees = Number(amountRupees);
    if (!rupees || rupees <= 0) {
      setFeedback({ type: 'err', text: 'Enter a valid amount in ₹.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const amountPaise = Math.round(rupees * 100);
      let targetAccountId = accountId;

      if (authenticated && !targetAccountId) {
        const created = await saveAccountToSupabase(
          {
            name: paymentMethod === 'cash' ? 'Cash in Hand' : 'Primary Bank / UPI',
            accountType: paymentMethod === 'cash' ? 'cash_wallet' : 'savings',
            openingBalancePaise: 0,
          },
          false,
        );
        setAccounts((prev) => [...prev, created]);
        setAccountId(created.id);
        targetAccountId = created.id;
      }

      const matchedCat = categories.find(
        (c) =>
          c.kind === mode &&
          c.name.toLowerCase() === selectedTile.name.toLowerCase(),
      );

      const tx: Transaction = {
        id: `pos-${Date.now()}`,
        accountId: targetAccountId || 'primary',
        categoryId: matchedCat?.id,
        categoryName: matchedCat?.name ?? selectedTile.name,
        categoryColor: matchedCat?.color ?? selectedTile.color,
        transactionType: mode,
        amountPaise,
        currencyCode: 'INR',
        paymentMethod,
        merchantOrCounterparty: merchant.trim() || selectedTile.name,
        notes: notes.trim() || undefined,
        occurredAt: new Date().toISOString(),
        status: 'posted',
        source: 'manual',
      };

      if (authenticated) {
        await saveTransactionToSupabase(tx, false);
      }

      setFeedback({
        type: 'ok',
        text: `Saved ${formatINR(amountPaise, { showDecimals: false })} under ${selectedTile.name}.`,
      });
      setSelectedTile(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save entry.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Expense/Income Toggle */}
      <Card className="flex flex-wrap items-center justify-between gap-3" padding="p-4">
        <div>
          <h2 className="text-base font-medium">Quick POS Entry</h2>
          <p className="text-xs text-[var(--mm-text-muted)]">
            Tap any square tile to record a payment in 2 seconds
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl bg-[var(--mm-surface-subtle)] p-1">
          <button
            type="button"
            onClick={() => setMode('expense')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'expense'
                ? 'bg-[#E05252] text-white'
                : 'text-[var(--mm-text-secondary)] hover:text-[var(--mm-text-primary)]'
            }`}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() => setMode('income')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'income'
                ? 'bg-[#16A36A] text-white'
                : 'text-[var(--mm-text-secondary)] hover:text-[var(--mm-text-primary)]'
            }`}
          >
            Income
          </button>
        </div>
      </Card>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-[#16A36A]/30 bg-[#16A36A]/10 text-[#16A36A]'
              : 'border-[#E05252]/30 bg-[#E05252]/10 text-[#E05252]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Square POS Tiles Grid */}
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.name}
              type="button"
              onClick={() => openTile(tile)}
              className="group flex aspect-square flex-col items-center justify-center gap-2.5 rounded-2xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-3 text-center transition-all duration-150 hover:border-[#2855E8] hover:bg-[var(--mm-surface-subtle)] active:scale-95"
            >
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105"
                style={{ backgroundColor: `${tile.color}20`, color: tile.color }}
              >
                <Icon className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <span className="line-clamp-1 text-xs font-medium text-[var(--mm-text-primary)]">
                {tile.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* POS Amount & Checkout Modal */}
      {selectedTile && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center">
          <Card className="w-full max-w-md space-y-4" padding="p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${selectedTile.color}20`, color: selectedTile.color }}
                >
                  <selectedTile.icon className="h-4 w-4" strokeWidth={1.75} />
                </div>
                <div>
                  <h3 className="text-base font-semibold">{selectedTile.name}</h3>
                  <Badge tone={mode === 'income' ? 'success' : 'expense'}>
                    {mode === 'income' ? 'Income' : 'Expense'}
                  </Badge>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTile(null)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-[var(--mm-text-muted)] hover:bg-[var(--mm-surface-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <Input
                label="Amount (₹ INR)"
                type="number"
                step="0.01"
                autoFocus
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                placeholder="0"
                className="text-2xl font-bold tabular-nums"
              />

              <div className="flex flex-wrap gap-1.5">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => addQuickAmount(amt)}
                    className="rounded-lg border border-[var(--mm-border)] bg-[var(--mm-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--mm-text-secondary)] hover:text-[var(--mm-text-primary)]"
                  >
                    +₹{amt}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs text-[var(--mm-text-secondary)]">Payment Method</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['upi', 'cash', 'bank_transfer'] as PaymentMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`rounded-xl border py-2 text-xs font-semibold transition-colors ${
                        paymentMethod === m
                          ? 'border-[#2855E8] bg-[#2855E8] text-white'
                          : 'border-[var(--mm-border)] bg-[var(--mm-surface-subtle)] text-[var(--mm-text-secondary)]'
                      }`}
                    >
                      {m === 'bank_transfer' ? 'Bank' : m.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {accounts.length > 0 && (
                <div className="space-y-1">
                  <span className="block text-xs text-[var(--mm-text-secondary)]">Account</span>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--mm-border)] bg-[var(--mm-bg)] px-3 py-2 text-sm text-[var(--mm-text-primary)]"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({formatINR(a.balancePaise, { showDecimals: false })})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Merchant / Where (optional)"
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  placeholder={`e.g. ${selectedTile.name}`}
                />
                <Input
                  label="Note (optional)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional reason"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" onClick={() => setSelectedTile(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  <Check className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Payment'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
