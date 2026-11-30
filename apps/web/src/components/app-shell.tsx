'use client';

import React from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Banknote,
  Bot,
  FileSpreadsheet,
  Home,
  Landmark,
  LayoutDashboard,
  PieChart,
  Plus,
  ScanLine,
  Settings,
  Target,
  User,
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
  | 'transactions'
  | 'add-expense'
  | 'add-income'
  | 'accounts'
  | 'cash'
  | 'budgets'
  | 'savings'
  | 'analytics'
  | 'detection'
  | 'reports'
  | 'ai-assistant'
  | 'profile'
  | 'settings'
  | 'guide';

const WEB_NAV_ITEMS: { id: ScreenId; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'accounts', label: 'Accounts', icon: Landmark },
  { id: 'cash', label: 'Cash management', icon: Banknote },
  { id: 'budgets', label: 'Budgets', icon: PieChart },
  { id: 'savings', label: 'Savings & debts', icon: Target },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'detection', label: 'Auto-detect', icon: ScanLine },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'ai-assistant', label: 'Assistant', icon: Bot },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_NAV_ITEMS: { id: ScreenId; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; isAdd?: boolean }[] = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'add-expense', label: 'Add', icon: Plus, isAdd: true },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'profile', label: 'Profile', icon: User },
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
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col justify-between border-r border-[var(--mm-border)] bg-[var(--mm-surface)] px-3 py-5 lg:flex">
        <div className="space-y-6">
          <div className="px-2">
            <BrandLogo />
          </div>

          <nav aria-label="Web Navigation" className="space-y-1">
            {WEB_NAV_ITEMS.map((item) => {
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
      <div className="pb-24 lg:pb-12 lg:pl-60">
        <header className="sticky top-0 z-20 border-b border-[var(--mm-border)] bg-[var(--mm-bg)]/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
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
                Add expense
              </Button>
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 animate-fade-up">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--mm-border)] bg-[var(--mm-surface)]/95 px-2 py-1.5 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center">
          {MOBILE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeScreen === item.id;
            if (item.isAdd) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-label="Add transaction"
                  className="mx-auto flex h-9 w-11 items-center justify-center rounded-lg bg-[#2855E8] text-white transition-transform duration-150 active:scale-95"
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                </button>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] font-normal transition-colors duration-150 ${
                  active ? 'text-[var(--mm-text-primary)]' : 'text-[var(--mm-text-muted)]'
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.5} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
