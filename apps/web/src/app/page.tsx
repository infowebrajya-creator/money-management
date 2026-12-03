'use client';

import React, { useState } from 'react';
import { AppShell, type ScreenId } from '@/components/app-shell';
import {
  LoginScreen,
  OnboardingScreen,
  RegisterScreen,
  SplashScreen,
  WelcomeScreen,
} from '@/components/screens/auth-screens';
import { DashboardScreen } from '@/components/screens/dashboard-screen';
import { PosQuickEntryModule } from '@/components/screens/pos-module';
import { TransactionsWorkspace } from '@/components/screens/transactions-module';
import { AccountsAndCashModule } from '@/components/screens/accounts-cash-screens';
import {
  ProfileScreen,
  SettingsScreen,
} from '@/components/screens/planning-screens';
import { BudgetsModule } from '@/components/screens/planning-modules';
import { GuideModule } from '@/components/screens/guide-module';

const SCREEN_META: Record<ScreenId, { title: string; subtitle: string }> = {
  splash: { title: 'My Money', subtitle: 'Your Money. Your Control. Your Clarity.' },
  welcome: { title: 'Welcome', subtitle: 'Personal Finance for India' },
  login: { title: 'Sign In', subtitle: 'Access your My Money ledger' },
  register: { title: 'Create Account', subtitle: 'INR · Asia/Kolkata' },
  onboarding: { title: 'Setup', subtitle: 'Configure accounts and monthly targets' },
  dashboard: { title: 'Dashboard', subtitle: 'Overview of balances, cashflow, and budgets' },
  pos: { title: 'Quick POS', subtitle: 'Tap a square tile to record Food, Rent, Electricity, or Income' },
  transactions: { title: 'Transactions', subtitle: 'All posted expenses, income, transfers & refunds' },
  'add-expense': { title: 'Add Expense', subtitle: 'Record an expense in INR' },
  'add-income': { title: 'Add Income', subtitle: 'Record income or expense refund' },
  accounts: { title: 'Accounts', subtitle: 'Bank accounts, UPI wallets & physical cash' },
  cash: { title: 'Cash Management', subtitle: 'Physical cash in hand & ATM withdrawals' },
  budgets: { title: 'Budgets', subtitle: 'Monthly category limits in IST' },
  profile: { title: 'Profile', subtitle: 'Personal details & account status' },
  settings: { title: 'Settings', subtitle: 'Theme, profile, setup guide & preferences' },
  guide: { title: 'Setup Guide', subtitle: 'Step-by-step online setup guide' },
};

export default function HomePage() {
  const [screen, setScreen] = useState<ScreenId>('dashboard');

  if (screen === 'splash') return <SplashScreen onNavigate={setScreen} />;
  if (screen === 'welcome') return <WelcomeScreen onNavigate={setScreen} />;
  if (screen === 'login') return <LoginScreen onNavigate={setScreen} />;
  if (screen === 'register') return <RegisterScreen onNavigate={setScreen} />;
  if (screen === 'onboarding') return <OnboardingScreen onNavigate={setScreen} />;

  const meta = SCREEN_META[screen];

  return (
    <AppShell activeScreen={screen} onNavigate={setScreen} title={meta.title} subtitle={meta.subtitle}>
      {screen === 'dashboard' && <DashboardScreen onNavigate={setScreen} />}
      {screen === 'pos' && <PosQuickEntryModule />}
      {(screen === 'transactions' || screen === 'add-expense' || screen === 'add-income') && (
        <TransactionsWorkspace screen={screen} onNavigate={setScreen} />
      )}
      {screen === 'accounts' && <AccountsAndCashModule mode="accounts" />}
      {screen === 'cash' && <AccountsAndCashModule mode="cash" />}
      {screen === 'budgets' && <BudgetsModule />}
      {screen === 'profile' && <ProfileScreen onNavigate={setScreen} />}
      {screen === 'settings' && <SettingsScreen onNavigate={setScreen} />}
      {screen === 'guide' && <GuideModule onNavigate={setScreen} />}
    </AppShell>
  );
}
