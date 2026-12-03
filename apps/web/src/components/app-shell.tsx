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

const CORE_NAV_ITEMS: {
  id: ScreenId;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'dashboard', label: 'Home', mobileLabel: 'Home', icon: Home },
  { id: 'pos', label: 'Quick POS', mobileLabel: 'POS', icon: LayoutGrid },
  { id: 'transactions', label: 'Transactions', mobileLabel: 'History', icon: ArrowLeftRight },
  { id: 'cash', label: 'Cash', mobileLabel: 'Cash', icon: Wallet },
  { id: 'budgets', label: 'Budgets', mobileLabel: 'Budgets', icon: PieChart },
  { id: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: Settings },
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
            {CORE_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors duration-150 ${
                    active
                      ? 'bg-[var(--mm-surface-subtle)] font-medium text-[var(--mm-text-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                      : 'font-normal text-[var(--mm-text-secondary)] hover:bg-[var(--mm-surface-subtle)]/60 hover:text-[var(--mm-text-primary)]'
                  }`}
                >
                  <span className="flex w-5 shrink-0 items-center justify-center">
                    <Icon className="h-4 w-4 text-[var(--mm-text-muted)]" strokeWidth={1.5} />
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
        <header className="sticky top-0 z-20 border-b border-[var(--mm-border)] bg-[var(--mm-bg)]/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <div className="lg:hidden">
                <BrandLogo compact />
              </div>
              <div className="flex items-baseline gap-3">
                <h1 className="text-lg font-medium tracking-tight sm:text-xl">{title}</h1>
                {subtitle && (
                  <span className="hidden text-xs text-[var(--mm-text-muted)] md:inline">{subtitle}</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => onNavigate('add-income')} className="hidden sm:inline-flex">
                Add income
              </Button>
              <Button variant="primary" size="sm" onClick={() => onNavigate('add-expense')}>
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} /> Add expense
              </Button>
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8 animate-fade-up">{children}</main>
      </div>

      {/* Mobile Bottom Navigation — Single Clean Row */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--mm-border)] bg-[var(--mm-surface)]/95 px-1.5 py-1.5 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-6 items-center">
          {CORE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition-colors duration-150 ${
                  active ? 'text-[#3B6BFF]' : 'text-[var(--mm-text-muted)]'
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.5} />
                <span className="truncate">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
