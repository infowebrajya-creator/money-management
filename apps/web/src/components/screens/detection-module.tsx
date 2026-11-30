'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  FileUp,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  importBankStatementCsv,
  matchDetectedTransaction,
  parsePaymentNotification,
  type PendingDetectedTransaction,
} from '@mymoney/transaction-engine';
import { formatINR, formatISTTime } from '@mymoney/ui';
import { Badge, Button, Card } from '../ui/primitives';

const INITIAL_INBOX: PendingDetectedTransaction[] = (() => {
  const phonepe = parsePaymentNotification('user-1', 'acc-hdfc', {
    packageName: 'com.phonepe.app',
    title: 'PhonePe',
    body: 'Paid ₹500 to Swiggy via UPI Ref 433198204999',
    receivedAt: '2026-11-27T13:05:00+05:30',
  });
  const bank = parsePaymentNotification('user-1', 'acc-hdfc', {
    packageName: 'com.hdfc.bank',
    title: 'HDFC Bank Alert',
    body: 'Rs. 500.00 debited from A/c **4821 to Swiggy UPI Ref 433198204999',
    receivedAt: '2026-11-27T13:05:30+05:30',
  });
  const list: PendingDetectedTransaction[] = [];
  if (phonepe) list.push(phonepe);
  if (bank) {
    const match = matchDetectedTransaction(bank, list);
    if (match) {
      bank.duplicateWarningOfId = match.matchedWithId;
      bank.duplicateReason = match.reason;
    }
    list.push(bank);
  }
  return list;
})();

export function DetectionModule() {
  const [inbox, setInbox] = useState<PendingDetectedTransaction[]>(INITIAL_INBOX);
  const [apps, setApps] = useState([
    { id: 'phonepe', name: 'PhonePe', pkg: 'com.phonepe.app', enabled: true },
    { id: 'gpay', name: 'Google Pay', pkg: 'com.google.android.apps.nbu.paisa.user', enabled: true },
    { id: 'bank', name: 'Bank Notifications', pkg: 'HDFC / ICICI / SBI / Axis', enabled: true },
  ]);
  const [notifPerm, setNotifPerm] = useState(true);
  const [csvText, setCsvText] = useState('date,description,debit,credit,ref\n2026-11-26,Blinkit Groceries,1845.00,0,433198204112\n2026-11-25,Salary Credit,0,125000.00,NEFT9910');
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const handleConfirm = (id: string) => {
    setInbox((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'confirmed' } : t)));
  };

  const handleReject = (id: string) => {
    setInbox((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'rejected' } : t)));
  };

  const handleImportCsv = () => {
    const res = importBankStatementCsv('user-1', 'acc-hdfc', csvText, inbox);
    setInbox((prev) => [...res.staged, ...prev]);
    setImportMsg(`Staged ${res.staged.length} rows (${res.duplicatesFlagged} duplicate warnings).`);
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-medium">Samsung Galaxy S23 &middot; PhonePe &amp; Google Pay</h2>
            <p className="text-xs text-[var(--mm-text-secondary)]">
              Parser, duplicate matcher, and CSV statement import are unit-tested. Live Android notification capture requires installing on your S23.
            </p>
          </div>
          <Badge tone="gold">Android S23 Ready to Build</Badge>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[var(--mm-text-muted)]" strokeWidth={1.5} />
            <h3 className="text-base font-medium">Connected payment apps</h3>
          </div>
          <div className="divide-y divide-[var(--mm-border)]">
            {apps.map((app) => (
              <div key={app.id} className="flex items-center justify-between py-2.5">
                <div>
                  <div className="text-sm font-medium">{app.name}</div>
                  <div className="font-mono text-[11px] text-[var(--mm-text-muted)]">{app.pkg}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={app.enabled}
                  onClick={() =>
                    setApps((prev) => prev.map((a) => (a.id === app.id ? { ...a, enabled: !a.enabled } : a)))
                  }
                  className={`inline-flex h-6 w-11 rounded-full transition-colors duration-150 ${app.enabled ? 'bg-[#2855E8]' : 'bg-[var(--mm-surface-subtle)]'}`}
                >
                  <span className={`mt-0.5 inline-block h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ${app.enabled ? 'translate-x-5.5' : 'translate-x-0.5'}`} />
                </button>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--mm-success)]" strokeWidth={1.5} />
            <h3 className="text-base font-medium">Samsung S23 permissions &amp; privacy</h3>
          </div>
          <div className="space-y-3 text-xs">
            <div className="flex items-start justify-between gap-3 rounded-xl bg-[var(--mm-surface-subtle)] p-3">
              <div>
                <div className="text-sm font-medium">Android Notification Access</div>
                <p className="text-[var(--mm-text-secondary)]">Reads only PhonePe, Google Pay, and Bank alerts. OTPs, UPI PINs, and passwords are dropped in memory.</p>
              </div>
              <Button size="sm" variant={notifPerm ? 'primary' : 'outline'} onClick={() => setNotifPerm(!notifPerm)}>
                {notifPerm ? 'Enabled' : 'Disabled'}
              </Button>
            </div>
            <div className="rounded-xl bg-[var(--mm-surface-subtle)] p-3 text-[var(--mm-text-secondary)]">
              <strong className="block font-medium text-[var(--mm-text-primary)]">One UI Battery Setting</strong>
              Set My Money battery usage to <strong>Unrestricted</strong> on your S23 so One UI keeps detection active.
            </div>
          </div>
        </Card>
      </div>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-medium">Detected transaction inbox</h3>
            <p className="text-xs text-[var(--mm-text-secondary)]">Review pending suggestions before posting</p>
          </div>
          <Badge tone="blue">{inbox.filter((i) => i.status === 'pending').length} pending</Badge>
        </div>

        <div className="divide-y divide-[var(--mm-border)]">
          {inbox.map((item) => (
            <div key={item.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{item.merchant}</span>
                  <Badge tone="neutral">{item.paymentSource.replace('_', ' ')}</Badge>
                  <Badge tone={item.direction === 'credit' ? 'success' : 'expense'}>{item.direction}</Badge>
                  <Badge tone="blue">{item.confidenceScore}% match</Badge>
                  {item.status !== 'pending' && <Badge tone={item.status === 'confirmed' ? 'success' : 'neutral'}>{item.status}</Badge>}
                </div>
                <p className="text-xs text-[var(--mm-text-muted)]">
                  {formatISTTime(item.occurredAt)} {item.referenceNumber ? `· Ref ${item.referenceNumber}` : ''}
                </p>
                {item.duplicateWarningOfId && (
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#C9A45C]/15 px-2.5 py-1 text-xs font-medium text-[#C9A45C]">
                    <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} /> Duplicate warning: likely matches {item.duplicateReason}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="tabular-nums text-sm font-medium">{formatINR(item.amountPaise, { showDecimals: false })}</span>
                {item.status === 'pending' && (
                  <>
                    <Button size="sm" variant="primary" onClick={() => handleConfirm(item.id)}>
                      <Check className="h-3.5 w-3.5" strokeWidth={1.5} /> Confirm
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleReject(item.id)}>
                      <X className="h-3.5 w-3.5" strokeWidth={1.5} /> Reject
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <FileUp className="h-4 w-4 text-[var(--mm-text-muted)]" strokeWidth={1.5} />
          <h3 className="text-base font-medium">Bank statement import (CSV)</h3>
        </div>
        <textarea
          rows={4}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          className="w-full rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface-subtle)] p-3 font-mono text-xs focus:border-[#2855E8] focus:outline-none"
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--mm-success)]">{importMsg ?? 'Runs cross-source duplicate detection before staging'}</span>
          <Button variant="navy" size="sm" onClick={handleImportCsv}>Import to inbox</Button>
        </div>
      </Card>
    </div>
  );
}
