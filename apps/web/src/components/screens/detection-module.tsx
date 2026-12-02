'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, BellRing, Check, ShieldCheck, Smartphone, X } from 'lucide-react';
import {
  matchDetectedTransaction,
  parsePaymentNotification,
  type PendingDetectedTransaction,
} from '@mymoney/transaction-engine';
import { formatINR, formatISTTime } from '@mymoney/ui';
import {
  dismissPendingImportInSupabase,
  loadLedgerSnapshot,
  savePendingTagToSupabase,
} from '@/lib/supabase/ledger';
import { Badge, Button, Card } from '../ui/primitives';
import { AndroidApkDownloadCard } from './android-apk-card';
import { QuickTagSheet, type ConfirmedTagResult } from './quick-tag-sheet';

interface TaggedEntry extends PendingDetectedTransaction {
  taggedCategory?: string;
  taggedReason?: string;
}

export function DetectionModule() {
  const [inbox, setInbox] = useState<TaggedEntry[]>([]);
  const [activeSheetItem, setActiveSheetItem] = useState<PendingDetectedTransaction | null>(null);
  const [gpayEnabled, setGpayEnabled] = useState(true);
  const [phonepeEnabled, setPhonepeEnabled] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    void loadLedgerSnapshot().then((snap) => {
      if (snap.pendingImports.length > 0) {
        setInbox(snap.pendingImports);
      }
    });
  }, []);

  const triggerTestPrompt = (app: 'google_pay' | 'phonepe') => {
    const parsed = parsePaymentNotification('user-aryan', 'primary', {
      packageName:
        app === 'google_pay' ? 'com.google.android.apps.nbu.paisa.user' : 'com.phonepe.app',
      title: app === 'google_pay' ? 'Google Pay' : 'PhonePe',
      body: app === 'google_pay' ? 'Paid ₹250 to Swiggy' : 'Paid ₹500 to IndianOil Petrol',
      receivedAt: new Date().toISOString(),
    });
    if (!parsed) return;

    const match = matchDetectedTransaction(parsed, inbox);
    if (match) {
      parsed.duplicateWarningOfId = match.matchedWithId;
      parsed.duplicateReason = match.reason;
    }

    setInbox((prev) => [parsed, ...prev]);
    setActiveSheetItem(parsed);
  };

  const handleSaveTag = async (res: ConfirmedTagResult) => {
    setSaveError(null);
    try {
      await savePendingTagToSupabase(res);
      setInbox((prev) =>
        prev.map((t) =>
          t.id === res.item.id
            ? {
                ...t,
                status: 'confirmed',
                taggedCategory: res.categoryName,
                taggedReason: res.reason,
              }
            : t,
        ),
      );
      setActiveSheetItem(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save transaction.');
    }
  };

  const handleReject = async (id: string) => {
    setSaveError(null);
    try {
      await dismissPendingImportInSupabase(id);
      setInbox((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'rejected' } : t)));
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to dismiss item.');
    }
  };

  const pendingCount = inbox.filter((i) => i.status === 'pending').length;

  return (
    <div className="space-y-6">
      {/* Payment Apps Status */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Smartphone className="h-4 w-4 text-[var(--mm-text-muted)]" strokeWidth={1.5} />
            <div>
              <div className="text-sm font-medium">Google Pay</div>
              <div className="text-xs text-[var(--mm-text-muted)]">Asks where &amp; why after payment</div>
            </div>
          </div>
          <Button size="sm" variant={gpayEnabled ? 'primary' : 'outline'} onClick={() => setGpayEnabled(!gpayEnabled)}>
            {gpayEnabled ? 'On' : 'Off'}
          </Button>
        </Card>

        <Card className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Smartphone className="h-4 w-4 text-[var(--mm-text-muted)]" strokeWidth={1.5} />
            <div>
              <div className="text-sm font-medium">PhonePe</div>
              <div className="text-xs text-[var(--mm-text-muted)]">Asks where &amp; why after payment</div>
            </div>
          </div>
          <Button size="sm" variant={phonepeEnabled ? 'primary' : 'outline'} onClick={() => setPhonepeEnabled(!phonepeEnabled)}>
            {phonepeEnabled ? 'On' : 'Off'}
          </Button>
        </Card>
      </div>

      {/* Pending Inbox */}
      {saveError && (
        <div className="rounded-xl border border-[#E05252]/30 bg-[#E05252]/10 px-4 py-2.5 text-xs text-[#E05252]">
          {saveError}
        </div>
      )}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-medium">Pending payments</h2>
            <p className="text-xs text-[var(--mm-text-muted)]">
              {pendingCount} waiting for category &amp; optional reason
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => triggerTestPrompt('google_pay')}>
              <BellRing className="h-3.5 w-3.5" strokeWidth={1.5} /> Preview GPay prompt
            </Button>
          </div>
        </div>

        {inbox.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--mm-border)] py-10 text-center text-xs text-[var(--mm-text-muted)]">
            No pending payments yet. When you pay with Google Pay or PhonePe on your Samsung S23, My Money will ask where you spent it.
          </div>
        ) : (
          <div className="divide-y divide-[var(--mm-border)]">
            {inbox.map((item) => (
              <div key={item.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{item.merchant}</span>
                    <Badge tone="neutral">
                      {item.paymentSource === 'google_pay'
                        ? 'Google Pay'
                        : item.paymentSource === 'phonepe'
                          ? 'PhonePe'
                          : 'Bank'}
                    </Badge>
                    {item.taggedCategory && <Badge tone="blue">{item.taggedCategory}</Badge>}
                    {item.status !== 'pending' && (
                      <Badge tone={item.status === 'confirmed' ? 'success' : 'neutral'}>
                        {item.status}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-[var(--mm-text-muted)]">
                    {formatISTTime(item.occurredAt)}
                    {item.taggedReason ? ` · ${item.taggedReason}` : ''}
                  </p>
                  {item.duplicateWarningOfId && (
                    <div className="inline-flex items-center gap-1.5 text-xs text-[#C9A45C]">
                      <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} /> Duplicate warning: matches {item.duplicateReason}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-sm font-medium">
                    {formatINR(item.amountPaise, { showDecimals: false })}
                  </span>
                  {item.status === 'pending' && (
                    <>
                      <Button size="sm" variant="primary" onClick={() => setActiveSheetItem(item)}>
                        <Check className="h-3.5 w-3.5" strokeWidth={1.5} /> Tag &amp; Save
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleReject(item.id)}>
                        <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <AndroidApkDownloadCard />

      <Card className="flex items-center gap-3 text-xs text-[var(--mm-text-secondary)]">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--mm-success)]" strokeWidth={1.5} />
        <span>OTPs, UPI PINs, and passwords are ignored in memory and never stored.</span>
      </Card>

      {activeSheetItem && (
        <QuickTagSheet
          item={activeSheetItem}
          onSave={handleSaveTag}
          onDismiss={() => setActiveSheetItem(null)}
        />
      )}
    </div>
  );
}
