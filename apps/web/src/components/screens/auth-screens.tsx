'use client';

import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { BrandLogo, Button, Card, Input } from '../ui/primitives';
import { ThemeToggle } from '../theme-provider';
import type { ScreenId } from '../app-shell';

function AuthFrame({ children, onSkip }: { children: React.ReactNode; onSkip: () => void }) {
  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-[var(--mm-bg)] px-4 py-6 sm:px-6">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <BrandLogo />
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onSkip}>
            Open dashboard
          </Button>
          <ThemeToggle />
        </div>
      </div>
      <div className="mx-auto my-8 w-full max-w-md animate-fade-up">{children}</div>
      <p className="text-center text-xs text-[var(--mm-text-muted)]">
        My Money by WebRajya · India (INR · Asia/Kolkata)
      </p>
    </div>
  );
}

export function SplashScreen({ onNavigate }: { onNavigate: (s: ScreenId) => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--mm-bg)] px-6 text-center text-[var(--mm-text-primary)]">
      <div className="animate-fade-up flex flex-col items-center space-y-6">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--mm-border)] bg-[var(--mm-surface)]">
          <svg viewBox="0 0 32 32" className="h-8 w-8" fill="none" aria-hidden="true">
            <path d="M6 22V10L12.5 16.5L19 10V22" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M22 10H26.5M22 14H26.5M22 10C24.5 10 25.5 11.5 25.5 13C25.5 14.5 24.5 16 22 16L26 22" stroke="#C9A45C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-normal text-[var(--mm-text-muted)]">WebRajya</p>
          <h1 className="text-3xl font-medium tracking-tight">My Money</h1>
          <p className="text-sm text-[var(--mm-text-secondary)]">Your money. Your control. Your clarity.</p>
        </div>
        <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
          <Button variant="primary" size="lg" onClick={() => onNavigate('welcome')}>
            Continue <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Button>
          <Button variant="outline" size="lg" onClick={() => onNavigate('dashboard')}>
            Open dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}

export function WelcomeScreen({ onNavigate }: { onNavigate: (s: ScreenId) => void }) {
  const highlights = [
    { icon: Smartphone, title: 'Banks, cash & UPI unified', desc: 'Track every rupee across bank accounts, UPI wallets, and physical cash.' },
    { icon: ShieldCheck, title: 'Private & isolated ledger', desc: 'Row-level data isolation with integer-paise accounting precision.' },
  ];

  return (
    <AuthFrame onSkip={() => onNavigate('dashboard')}>
      <Card padding="p-6" className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-medium tracking-tight">Personal finance for India</h1>
          <p className="text-sm text-[var(--mm-text-secondary)]">
            Track income, expenses, cash in hand, budgets, and savings goals in one place.
          </p>
        </div>

        <div className="space-y-4">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--mm-surface-subtle)] text-[var(--mm-text-secondary)]">
                  <Icon className="h-4 w-4" strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="text-sm font-medium">{item.title}</h2>
                  <p className="text-xs text-[var(--mm-text-secondary)]">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-2.5 pt-1">
          <Button variant="primary" size="lg" className="w-full" onClick={() => onNavigate('register')}>
            Create account
          </Button>
          <Button variant="outline" size="lg" className="w-full" onClick={() => onNavigate('login')}>
            Sign in
          </Button>
        </div>
      </Card>
    </AuthFrame>
  );
}

export function LoginScreen({ onNavigate }: { onNavigate: (s: ScreenId) => void }) {
  return (
    <AuthFrame onSkip={() => onNavigate('dashboard')}>
      <Card padding="p-6" className="space-y-5">
        <div>
          <h1 className="text-2xl font-medium tracking-tight">Sign in to My Money</h1>
          <p className="mt-1 text-sm text-[var(--mm-text-secondary)]">Access your financial ledger</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onNavigate('dashboard');
          }}
          className="space-y-4"
        >
          <Input label="Email or mobile (+91)" type="text" placeholder="name@example.in" />
          <Input label="Password" type="password" placeholder="••••••••" />
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--mm-text-muted)]">
              <Lock className="h-3.5 w-3.5" strokeWidth={1.5} /> Encrypted session
            </span>
            <button type="button" className="font-medium text-[#3B6BFF] hover:underline">
              Use phone OTP
            </button>
          </div>
          <Button type="submit" variant="primary" size="lg" className="w-full">
            Sign in
          </Button>
        </form>
        <p className="text-center text-xs text-[var(--mm-text-secondary)]">
          New to My Money?{' '}
          <button type="button" onClick={() => onNavigate('register')} className="font-medium text-[#3B6BFF] hover:underline">
            Create an account
          </button>
        </p>
      </Card>
    </AuthFrame>
  );
}

export function RegisterScreen({ onNavigate }: { onNavigate: (s: ScreenId) => void }) {
  return (
    <AuthFrame onSkip={() => onNavigate('dashboard')}>
      <Card padding="p-6" className="space-y-5">
        <div>
          <h1 className="text-2xl font-medium tracking-tight">Create account</h1>
          <p className="mt-1 text-sm text-[var(--mm-text-secondary)]">Currency: INR · Timezone: Asia/Kolkata</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onNavigate('onboarding');
          }}
          className="space-y-4"
        >
          <Input label="Full name" type="text" placeholder="Aarav Sharma" />
          <Input label="Email address" type="email" placeholder="name@example.in" />
          <Input label="Mobile number" type="tel" placeholder="+91 98201 44510" />
          <Input label="Password" type="password" placeholder="Minimum 8 characters" />
          <Button type="submit" variant="primary" size="lg" className="w-full">
            Continue to setup
          </Button>
        </form>
        <p className="text-center text-xs text-[var(--mm-text-secondary)]">
          Already registered?{' '}
          <button type="button" onClick={() => onNavigate('login')} className="font-medium text-[#3B6BFF] hover:underline">
            Sign in
          </button>
        </p>
      </Card>
    </AuthFrame>
  );
}

export function OnboardingScreen({ onNavigate }: { onNavigate: (s: ScreenId) => void }) {
  const [step, setStep] = useState(1);

  return (
    <AuthFrame onSkip={() => onNavigate('dashboard')}>
      <Card padding="p-6" className="space-y-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--mm-text-secondary)]">
            <span>Account setup</span>
            <span className="font-mono">Step {step} of 3</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--mm-surface-subtle)]">
            <div className="h-full rounded-full bg-[#2855E8] transition-[width] duration-200" style={{ width: `${(step / 3) * 100}%` }} />
          </div>
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <h1 className="text-xl font-medium">Primary bank account</h1>
            <Input label="Account name" placeholder="HDFC Savings" />
            <Input label="Opening balance (₹)" type="number" placeholder="0" />
            <Input label="UPI ID (optional)" placeholder="name@okhdfcbank" />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h1 className="text-xl font-medium">Physical cash in hand</h1>
            <p className="text-xs text-[var(--mm-text-secondary)]">Track wallet cash separately from bank balances.</p>
            <Input label="Cash balance (₹)" type="number" placeholder="0" />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[var(--mm-success)]">
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
              <span className="text-xs font-medium">Ready to start</span>
            </div>
            <h1 className="text-xl font-medium">Monthly spending target</h1>
            <Input label="Monthly budget (₹)" type="number" placeholder="45000" />
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          {step > 1 ? (
            <Button variant="outline" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          ) : (
            <div />
          )}
          {step < 3 ? (
            <Button variant="primary" onClick={() => setStep(step + 1)}>
              Next <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          ) : (
            <Button variant="primary" onClick={() => onNavigate('dashboard')}>
              Open My Money
            </Button>
          )}
        </div>
      </Card>
    </AuthFrame>
  );
}
