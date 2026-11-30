'use client';

import React, { useState } from 'react';
import { Lock, Shield } from 'lucide-react';
import { darkThemePresets, SAMPLE_USER } from '@mymoney/ui';
import { Badge, Card } from '../ui/primitives';
import { ThemeToggle, useTheme, type DarkPreset } from '../theme-provider';

export function ProfileScreen() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card className="flex items-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--mm-surface-subtle)] text-lg font-medium text-[#C9A45C]">
          AS
        </div>
        <div>
          <h2 className="text-lg font-medium">{SAMPLE_USER.fullName}</h2>
          <p className="text-sm text-[var(--mm-text-secondary)]">{SAMPLE_USER.email} &middot; {SAMPLE_USER.phone}</p>
          <div className="mt-2 flex gap-2">
            <Badge tone="blue">{SAMPLE_USER.currencyCode}</Badge>
            <Badge tone="neutral">{SAMPLE_USER.timezone}</Badge>
          </div>
        </div>
      </Card>

      <Card className="space-y-3">
        <h3 className="text-sm font-medium text-[var(--mm-text-secondary)]">Account summary</h3>
        <div className="flex justify-between text-sm">
          <span className="text-[var(--mm-text-secondary)]">Linked accounts</span>
          <span className="font-medium">4 active</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-[var(--mm-text-secondary)]">Data isolation</span>
          <span className="font-medium text-[var(--mm-success)]">Row-level security</span>
        </div>
      </Card>
    </div>
  );
}

export function SettingsScreen() {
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
