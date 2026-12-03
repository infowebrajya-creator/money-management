'use client';

import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Car,
  ChevronLeft,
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
  Zap,
} from 'lucide-react';
import type { Account, Category, PaymentMethod, Transaction } from '@mymoney/shared-types';
import { formatINR } from '@mymoney/ui';
import {
  loadLedgerSnapshot,
  saveAccountToSupabase,
  saveTransactionToSupabase,
} from '@/lib/supabase/ledger';
import { Card } from '../ui/primitives';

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

const QUICK_AMOUNTS = [100, 250, 500];

export function PosQuickEntryModule() {
  const [mode, setMode] = useState<'expense' | 'income'>('expense');
  const [authenticated, setAuthenticated] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedTile, setSelectedTile] = useState<PosTile | null>(null);
  const [amountRupees, setAmountRupees] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [accountId, setAccountId] = useState('');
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
      setFeedback({ type: 'err', text: 'Enter an amount greater than ₹0.' });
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
        merchantOrCounterparty: selectedTile.name,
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
        text: `Saved ${formatINR(amountPaise, { showDecimals: false })} · ${selectedTile.name}`,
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

  // Dedicated minimal Apple Cash-style entry view when a tile is selected
  if (selectedTile) {
    const Icon = selectedTile.icon;
    const previewRupees = Number(amountRupees);
    const saveLabel =
      previewRupees > 0
        ? `Save ${formatINR(Math.round(previewRupees * 100), { showDecimals: false })}`
        : 'Save Payment';

    return (
      <div className="mx-auto max-w-md space-y-6 py-2 animate-fade-up">
        {/* Minimal Top Header */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSelectedTile(null)}
            className="inline-flex items-center gap-1 rounded-full py-1 pr-3 text-sm font-medium text-[#007AFF] dark:text-[#0A84FF] hover:opacity-80"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={2} />
            Back
          </button>

          <div className="flex items-center gap-2 rounded-full bg-[var(--mm-surface)] px-3.5 py-1.5 border border-[var(--mm-border)]">
            <span
              className="flex h-5 w-5 items-center justify-center rounded-full"
              style={{ backgroundColor: `${selectedTile.color}20`, color: selectedTile.color }}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={2} />
            </span>
            <span className="text-xs font-semibold">{selectedTile.name}</span>
          </div>

          <div className="w-14" />
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          {/* Hero Centered Amount */}
          <div className="py-6 text-center">
            <div className="inline-flex items-baseline justify-center gap-1">
              <span className="text-3xl font-semibold text-[var(--mm-text-muted)]">₹</span>
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={amountRupees}
                onChange={(e) => {
                  const clean = e.target.value.replace(/[^0-9.]/g, '');
                  setAmountRupees(clean);
                }}
                placeholder="0"
                aria-label="Amount in rupees"
                className="w-44 bg-transparent text-center text-5xl font-bold tracking-tight tabular-nums text-[var(--mm-text-primary)] placeholder:text-[var(--mm-text-muted)]/50 focus:outline-none"
              />
            </div>

            <div className="mt-5 flex justify-center gap-2">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => addQuickAmount(amt)}
                  className="rounded-full border border-[var(--mm-border)] bg-[var(--mm-surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--mm-text-secondary)] transition-colors hover:border-[#007AFF]/40 active:scale-95"
                >
                  +₹{amt}
                </button>
              ))}
            </div>
          </div>

          {/* 1-Row Segmented Payment Method */}
          <div className="grid grid-cols-3 gap-1 rounded-full bg-[var(--mm-surface-subtle)] p-1">
            {(['upi', 'cash', 'bank_transfer'] as PaymentMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPaymentMethod(m)}
                className={`rounded-full py-2 text-xs font-semibold transition-all ${
                  paymentMethod === m
                    ? 'bg-[var(--mm-surface)] text-[var(--mm-text-primary)] shadow-sm'
                    : 'text-[var(--mm-text-muted)]'
                }`}
              >
                {m === 'bank_transfer' ? 'Bank' : m.toUpperCase()}
              </button>
            ))}
          </div>

          {accounts.length > 1 && (
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              aria-label="Account"
              className="w-full rounded-2xl border border-[var(--mm-border)] bg-[var(--mm-surface)] px-4 py-3 text-sm text-[var(--mm-text-primary)] focus:outline-none"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({formatINR(a.balancePaise, { showDecimals: false })})
                </option>
              ))}
            </select>
          )}

          {/* Single Minimal Note Input */}
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add a note (optional)"
            className="w-full rounded-2xl border border-[var(--mm-border)] bg-[var(--mm-surface)] px-4 py-3 text-center text-sm text-[var(--mm-text-primary)] placeholder:text-[var(--mm-text-muted)] focus:border-[#007AFF] focus:outline-none"
          />

          {feedback?.type === 'err' && (
            <p className="text-center text-xs text-[#FF3B30]">{feedback.text}</p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-full bg-[#007AFF] py-3.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 active:scale-[0.99] disabled:opacity-50 dark:bg-[#0A84FF]"
          >
            {saving ? 'Saving...' : saveLabel}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Apple Segmented Control */}
      <Card className="flex flex-wrap items-center justify-between gap-3" padding="p-4">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Quick POS</h2>
          <p className="text-xs text-[var(--mm-text-muted)]">
            Tap any tile to log a payment instantly
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-full bg-[var(--mm-surface-subtle)] p-1">
          <button
            type="button"
            onClick={() => setMode('expense')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
              mode === 'expense'
                ? 'bg-[var(--mm-surface)] text-[#FF3B30] shadow-sm dark:text-[#FF453A]'
                : 'text-[var(--mm-text-muted)] hover:text-[var(--mm-text-primary)]'
            }`}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() => setMode('income')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
              mode === 'income'
                ? 'bg-[var(--mm-surface)] text-[#34C759] shadow-sm dark:text-[#30D158]'
                : 'text-[var(--mm-text-muted)] hover:text-[var(--mm-text-primary)]'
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

      {/* Square POS Tiles Grid (Apple Squircle Style) */}
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.name}
              type="button"
              onClick={() => openTile(tile)}
              className="group flex aspect-square flex-col items-center justify-center gap-2.5 rounded-[22px] border border-[var(--mm-border)] bg-[var(--mm-surface)] p-3 text-center shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-all duration-150 hover:border-[#007AFF]/50 active:scale-95 dark:shadow-none"
            >
              <div
                className="flex h-12 w-12 items-center justify-center rounded-2xl transition-transform duration-150 group-hover:scale-105"
                style={{ backgroundColor: `${tile.color}1C`, color: tile.color }}
              >
                <Icon className="h-5 w-5" strokeWidth={1.85} />
              </div>
              <span className="line-clamp-1 text-xs font-semibold tracking-tight text-[var(--mm-text-primary)]">
                {tile.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
