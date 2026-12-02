'use client';

import React, { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { PendingDetectedTransaction } from '@mymoney/transaction-engine';
import { formatINR } from '@mymoney/ui';
import { Badge, Button, Card, Input } from '../ui/primitives';

const QUICK_CATEGORIES = [
  'Food',
  'Groceries',
  'Petrol',
  'Transportation',
  'Shopping',
  'Bills',
  'Personal',
  'Other',
];

export interface ConfirmedTagResult {
  item: PendingDetectedTransaction;
  categoryName: string;
  reason?: string;
}

/**
 * 1-Tap Quick Tag Sheet shown right after a Google Pay / PhonePe payment.
 * Pre-fills amount & merchant, asks where you spent it (1-tap chips) and optional reason.
 */
export function QuickTagSheet({
  item,
  onSave,
  onDismiss,
}: {
  item: PendingDetectedTransaction;
  onSave: (result: ConfirmedTagResult) => void;
  onDismiss: () => void;
}) {
  const [categoryName, setCategoryName] = useState('Food');
  const [reason, setReason] = useState('');

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center">
      <Card className="w-full max-w-md space-y-5 animate-fade-up" padding="p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Badge tone="blue">
                {item.paymentSource === 'google_pay'
                  ? 'Google Pay'
                  : item.paymentSource === 'phonepe'
                    ? 'PhonePe'
                    : 'Bank Alert'}
              </Badge>
              <Badge tone={item.direction === 'credit' ? 'success' : 'expense'}>
                {item.direction === 'credit' ? 'Received' : 'Paid'}
              </Badge>
            </div>
            <div className="mt-2 tabular-nums text-3xl font-medium">
              {formatINR(item.amountPaise, { showDecimals: false })}
            </div>
            <p className="text-sm text-[var(--mm-text-secondary)]">{item.merchant}</p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close"
            className="rounded-lg p-1.5 text-[var(--mm-text-muted)] hover:bg-[var(--mm-surface-subtle)]"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="space-y-2">
          <span className="block text-xs text-[var(--mm-text-secondary)]">Where did you spend it?</span>
          <div className="flex flex-wrap gap-2">
            {QUICK_CATEGORIES.map((cat) => {
              const selected = categoryName === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryName(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    selected
                      ? 'bg-[#2855E8] text-white'
                      : 'bg-[var(--mm-surface-subtle)] text-[var(--mm-text-secondary)] hover:text-[var(--mm-text-primary)]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <Input
          label="Reason (optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Lunch with team, bike petrol"
        />

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onDismiss}>
            Ignore
          </Button>
          <Button
            variant="primary"
            onClick={() =>
              onSave({
                item,
                categoryName,
                reason: reason.trim() || undefined,
              })
            }
          >
            <Check className="h-4 w-4" strokeWidth={1.5} /> Save
          </Button>
        </div>
      </Card>
    </div>
  );
}
