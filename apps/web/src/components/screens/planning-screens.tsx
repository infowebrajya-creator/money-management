'use client';

import React, { useState } from 'react';
import { BookOpen, ChevronRight, Lock, Shield } from 'lucide-react';
import { darkThemePresets, SAMPLE_USER } from '@mymoney/ui';
import { Badge, Button, Card } from '../ui/primitives';
import { ThemeToggle, useTheme, type DarkPreset } from '../theme-provider';
import { AndroidApkDownloadCard } from './android-apk-card';
import type { ScreenId } from '../app-shell';

export function ProfileScreen({ onNavigate }: { onNavigate: (s: ScreenId) => void }) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--mm-surface-subtle)] text-lg font-medium text-[#C9A45C]">
            AR
          </div>
          <div>
            <h2 className="text-lg font-medium">{SAMPLE_USER.fullName}</h2>
            <p className="text-sm text-[var(--mm-text-secondary)]">{SAMPLE_USER.email}</p>
            <div className="mt-2 flex gap-2">
              <Badge tone="blue">{SAMPLE_USER.currencyCode}</Badge>
              <Badge tone="neutral">{SAMPLE_USER.timezone}</Badge>
            </div>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => onNavigate('login')}>
          Sign in / Switch account
        </Button>
      </Card>

      <Card className="space-y-3">
        <h3 className="text-sm font-medium text-[var(--mm-text-secondary)]">Account summary</h3>
        <div className="flex justify-between text-sm">
          <span className="text-[var(--mm-text-secondary)]">Data isolation</span>
          <span className="font-medium text-[var(--mm-success)]">Row-level security</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-[var(--mm-text-secondary)]">Onboarding</span>
          <button type="button" onClick={() => onNavigate('guide')} className="font-medium text-[#3B6BFF] hover:underline">
            Open setup guide
          </button>
        </div>
      </Card>
    </div>
  );
}

export function SettingsScreen({ onNavigate }: { onNavigate: (s: ScreenId) => void }) {
  const { darkPreset, setDarkPreset } = useTheme();
  const [autoUpi, setAutoUpi] = useState(SAMPLE_USER.autoDetectUpi);
  const [alerts, setAlerts] = useState(SAMPLE_USER.monthlyBudgetAlert);
  const [bioLock, setBioLock] = useState(SAMPLE_USER.biometricLock);

  const ToggleRow = ({ label, desc, checked, onChange }: { label: string; desc: string; checked: boolean; onChange: () => void }) => (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <div className="text-sm font-medium">{label}</div>
        <div className="text-xs text-[var(--mm-text-secondary)]">{desc}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onChange}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-150 ${checked ? 'bg-[#2855E8]' : 'bg-[var(--mm-surface-subtle)]'}`}
      >
        <span className={`mt-0.5 inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-150 ${checked ? 'translate-x-5.5' : 'translate-x-0.5'}`} />
      </button>
    </div>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Setup Guide Entry Point in Settings */}
      <Card className="flex items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--mm-surface-subtle)] text-[#3B6BFF]">
            <BookOpen className="h-4 w-4" strokeWidth={1.5} />
          </div>
          <div>
            <h3 className="text-sm font-medium">New account &amp; production setup guide</h3>
            <p className="text-xs text-[var(--mm-text-secondary)]">
              Step-by-step instructions to connect Supabase, add your accounts, and enable Samsung S23 UPI detection
            </p>
          </div>
        </div>
        <Button variant="primary" size="sm" onClick={() => onNavigate('guide')}>
          Open guide <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} />
        </Button>
      </Card>

      <AndroidApkDownloadCard />

      {/* Quick Shortcuts to Accounts, Cash & Budgets */}
      <Card className="divide-y divide-[var(--mm-border)]">
        <button type="button" onClick={() => onNavigate('accounts')} className="flex w-full items-center justify-between py-2.5 text-left text-sm hover:opacity-80">
          <span className="font-medium">Bank accounts</span>
          <ChevronRight className="h-4 w-4 text-[var(--mm-text-muted)]" strokeWidth={1.5} />
        </button>
        <button type="button" onClick={() => onNavigate('cash')} className="flex w-full items-center justify-between py-2.5 text-left text-sm hover:opacity-80">
          <span className="font-medium">Cash in hand ledger</span>
          <ChevronRight className="h-4 w-4 text-[var(--mm-text-muted)]" strokeWidth={1.5} />
        </button>
        <button type="button" onClick={() => onNavigate('budgets')} className="flex w-full items-center justify-between py-2.5 text-left text-sm hover:opacity-80">
          <span className="font-medium">Monthly budgets</span>
          <ChevronRight className="h-4 w-4 text-[var(--mm-text-muted)]" strokeWidth={1.5} />
        </button>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium">Appearance</h3>
            <p className="text-xs text-[var(--mm-text-secondary)]">Choose light mode or a dark black theme</p>
          </div>
          <ThemeToggle />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(Object.entries(darkThemePresets) as [DarkPreset, (typeof darkThemePresets)[DarkPreset]][]).map(([id, preset]) => {
            const active = darkPreset === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setDarkPreset(id)}
                className={`rounded-xl border p-3 text-left transition-colors duration-150 ${
                  active ? 'border-[#C9A45C] ring-1 ring-[#C9A45C]' : 'border-[var(--mm-border)] hover:border-[var(--mm-text-secondary)]'
                }`}
                style={{ backgroundColor: preset.bgSurface }}
              >
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: preset.accent }} />
                  <span className="text-xs font-medium text-white">{preset.label}</span>
                </div>
                <p className="mt-1 text-[11px] text-[#94A3B8]">{preset.description}</p>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="divide-y divide-[var(--mm-border)]">
        <ToggleRow
          label="PhonePe & Google Pay detection"
          desc="Stage incoming PhonePe, GPay, and bank notifications for one-tap confirmation"
          checked={autoUpi}
          onChange={() => setAutoUpi(!autoUpi)}
        />
        <ToggleRow
          label="Budget threshold alerts"
          desc="Notify when category spending crosses 80% of monthly limit"
          checked={alerts}
          onChange={() => setAlerts(!alerts)}
        />
        <ToggleRow
          label="Biometric app lock"
          desc="Require fingerprint on Samsung Galaxy S23 resume"
          checked={bioLock}
          onChange={() => setBioLock(!bioLock)}
        />
      </Card>

      <Card className="flex items-start gap-3">
        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[var(--mm-success)]" strokeWidth={1.5} />
        <div className="text-xs text-[var(--mm-text-secondary)]">
          <strong className="mb-0.5 block font-medium text-[var(--mm-text-primary)]">Security &amp; auditability</strong>
          All financial records use integer paise, unique UUIDs, and row-level user isolation. <Lock className="inline h-3 w-3" /> Service keys are never exposed in client apps.
        </div>
      </Card>
    </div>
  );
}
