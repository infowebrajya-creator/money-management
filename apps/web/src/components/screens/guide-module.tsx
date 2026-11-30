'use client';

import React from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, Database, Smartphone, UserPlus, Wallet } from 'lucide-react';
import { Button, Card } from '../ui/primitives';
import type { ScreenId } from '../app-shell';

const SETUP_STEPS = [
  {
    step: '01',
    icon: Database,
    title: 'Connect Supabase database (Mumbai ap-south-1)',
    details: [
      'Create a Supabase project at supabase.com in the ap-south-1 (Mumbai) region.',
      'Push all 8 SQL migrations: supabase link --project-ref <ref> && supabase db push.',
      'Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to Vercel Environment Variables (and apps/web/.env.local for local dev).',
    ],
    actionLabel: null as string | null,
    targetScreen: null as ScreenId | null,
  },
  {
    step: '02',
    icon: UserPlus,
    title: 'Create your new account & verify email',
    details: [
      'Register with aaryanrajputofficial@gmail.com and verify your email via the callback link.',
      'PostgreSQL automatically creates your isolated profiles and user_settings rows via trigger.',
    ],
    actionLabel: 'Open registration',
    targetScreen: 'register' as ScreenId,
  },
  {
    step: '03',
    icon: Wallet,
    title: 'Add your bank accounts & physical cash balance',
    details: [
      'Add your savings/salary bank accounts with their current opening balance in INR.',
      'Add a Physical Cash Wallet for cash-in-hand tracking. Bank-to-cash ATM withdrawals never inflate expenses.',
    ],
    actionLabel: 'Add accounts',
    targetScreen: 'accounts' as ScreenId,
  },
  {
    step: '04',
    icon: CheckCircle2,
    title: 'Set monthly budgets & savings goals',
    details: [
      'Configure category budgets (Food, Petrol, Groceries, Rent) with 80% spending alerts.',
      'Create savings goals and track any borrowed or lent money.',
    ],
    actionLabel: 'Open budgets',
    targetScreen: 'budgets' as ScreenId,
  },
  {
    step: '05',
    icon: Smartphone,
    title: 'Set up Samsung Galaxy S23 (PhonePe & Google Pay)',
    details: [
      'Build the Android app on your S23: npx expo prebuild --platform android && npx expo run:android.',
      'On your S23: Settings → Apps → Special access → Notification access → My Money (On).',
      'On your S23: Settings → Apps → My Money → Battery → Unrestricted (prevents One UI sleep).',
    ],
    actionLabel: 'Open auto-detect',
    targetScreen: 'detection' as ScreenId,
  },
];

export function GuideModule({ onNavigate }: { onNavigate: (s: ScreenId) => void }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BookOpen className="h-4 w-4 text-[#3B6BFF]" strokeWidth={1.5} />
          <div>
            <h2 className="text-base font-medium">New Account &amp; Production Setup Guide</h2>
            <p className="text-xs text-[var(--mm-text-muted)]">Aryan Rajput · aaryanrajputofficial@gmail.com</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => onNavigate('settings')}>
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} /> Back to settings
        </Button>
      </div>

      <div className="space-y-4">
        {SETUP_STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.step} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--mm-surface-subtle)] font-mono text-xs font-medium text-[#3B6BFF]">
                    {item.step}
                  </div>
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-[var(--mm-text-muted)]" strokeWidth={1.5} />
                    <h3 className="text-sm font-medium">{item.title}</h3>
                  </div>
                </div>
                {item.actionLabel && item.targetScreen && (
                  <Button size="sm" variant="outline" onClick={() => onNavigate(item.targetScreen!)}>
                    {item.actionLabel}
                  </Button>
                )}
              </div>
              <ul className="space-y-1.5 pl-11 text-xs text-[var(--mm-text-secondary)]">
                {item.details.map((line) => (
                  <li key={line} className="list-disc">
                    {line}
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
