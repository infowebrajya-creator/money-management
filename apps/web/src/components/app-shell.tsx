'use client';

import React from 'react';
import {
  ArrowLeftRight,
  Home,
  LayoutGrid,
  PieChart,
  Plus,
  Settings,
  Wallet,
} from 'lucide-react';
import { BrandLogo, Button } from './ui/primitives';
import { ThemeToggle } from './theme-provider';

export type ScreenId =
  | 'splash'
  | 'welcome'
  | 'login'
  | 'register'
  | 'onboarding'
  | 'dashboard'
  | 'pos'
  | 'transactions'
  | 'add-expense'
  | 'add-income'
  | 'accounts'
  | 'cash'
  | 'budgets'
  | 'profile'
  | 'settings'
  | 'guide';

const SIDEBAR_NAV_ITEMS: {
  id: ScreenId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'pos', label: 'Quick POS', icon: LayoutGrid },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'cash', label: 'Cash & Accounts', icon: Wallet },
  { id: 'budgets', label: 'Budgets', icon: PieChart },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_TAB_ITEMS: {
  id: ScreenId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'pos', label: 'POS', icon: LayoutGrid },
  { id: 'transactions', label: 'History', icon: ArrowLeftRight },
  { id: 'cash', label: 'Cash', icon: Wallet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  activeScreen,
  onNavigate,
  title,
  subtitle,
  children,
}: {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[var(--mm-bg)] text-[var(--mm-text-primary)]">
      {/* Desktop Sidebar — 4 Simple Core Tabs */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col justify-between border-r border-[var(--mm-border)] bg-[var(--mm-surface)] px-3 py-5 lg:flex">
        <div className="space-y-6">
          <div className="px-2">
            <BrandLogo />
          </div>

          <nav aria-label="Main Navigation" className="space-y-1">
            {SIDEBAR_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`flex h-9 w-full items-center gap-2.5 rounded-xl px-2.5 text-sm transition-colors duration-150 ${
                    active
                      ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                      : 'font-normal text-[var(--mm-text-secondary)] hover:bg-[var(--mm-surface-subtle)]/60 hover:text-[var(--mm-text-primary)]'
                  }`}
                >
                  <span className="flex w-5 shrink-0 items-center justify-center">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-[var(--mm-border)] pt-3">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className={`flex h-11 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm transition-colors duration-150 ${
              activeScreen === 'profile'
                ? 'bg-[var(--mm-surface-subtle)] text-[var(--mm-text-primary)]'
                : 'text-[var(--mm-text-secondary)] hover:bg-[var(--mm-surface-subtle)]/60'
            }`}
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--mm-surface-subtle)] text-xs font-medium text-[var(--mm-text-primary)]">
              AR
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-sm font-medium text-[var(--mm-text-primary)]">Aryan Rajput</div>
              <div className="truncate text-xs text-[var(--mm-text-muted)]">INR &middot; Asia/Kolkata</div>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="pb-24 lg:pb-12 lg:pl-56">
        <header className="sticky top-0 z-20 border-b border-[var(--mm-border)] bg-[var(--mm-surface)]/80 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <div className="lg:hidden">
                <BrandLogo compact />
              </div>
              <div className="flex items-baseline gap-3">
                <h1 className="text-[22px] font-bold tracking-tight sm:text-xl">{title}</h1>
                {subtitle && (
                  <span className="hidden text-xs text-[var(--mm-text-muted)] md:inline">{subtitle}</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => onNavigate('add-income')} className="hidden sm:inline-flex">
                Add income
              </Button>
              <Button variant="primary" size="sm" onClick={() => onNavigate('pos')}>
                <Plus className="h-3.5 w-3.5" strokeWidth={2} /> Quick POS
              </Button>
              <ThemeToggle />
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                aria-label="Profile"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--mm-surface-subtle)] text-[11px] font-semibold text-[#007AFF] dark:text-[#0A84FF] lg:hidden"
              >
                AR
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 py-5 sm:px-6 lg:px-8 animate-fade-up">{children}</main>
      </div>

      {/* Apple iOS Style Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--mm-border)] bg-[var(--mm-surface)]/85 px-2 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center">
          {MOBILE_TAB_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium transition-colors duration-150 ${
                  active ? 'text-[#007AFF] dark:text-[#0A84FF]' : 'text-[var(--mm-text-muted)]'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2 : 1.6} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
