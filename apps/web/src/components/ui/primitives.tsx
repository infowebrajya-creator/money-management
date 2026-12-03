'use client';

import React from 'react';
import { formatINR } from '@mymoney/ui';
import type { Paise, TransactionType } from '@mymoney/shared-types';

export function BrandLogo({ compact = false }: { compact?: boolean; inverted?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--mm-border)] bg-[var(--mm-surface-subtle)]">
        <svg viewBox="0 0 32 32" className="h-4 w-4" fill="none" aria-hidden="true">
          <path d="M6 22V10L12.5 16.5L19 10V22" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M22 10H26.5M22 14H26.5M22 10C24.5 10 25.5 11.5 25.5 13C25.5 14.5 24.5 16 22 16L26 22" stroke="#C9A45C" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      {!compact && (
        <div className="flex items-baseline gap-1.5">
          <span className="text-base font-semibold tracking-tight text-[var(--mm-text-primary)]">
            My Money
          </span>
          <span className="text-xs font-normal text-[var(--mm-text-muted)]">WebRajya</span>
        </div>
      )}
    </div>
  );
}

export function Card({
  children,
  className = '',
  padding = 'p-5',
}: {
  children: React.ReactNode;
  className?: string;
  padding?: string;
}) {
  return (
    <div
      className={`rounded-[20px] border border-[var(--mm-border)] bg-[var(--mm-surface)] shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none transition-colors duration-150 ${padding} ${className}`}
    >
      {children}
    </div>
  );
}

type ButtonVariant = 'primary' | 'navy' | 'gold' | 'outline' | 'ghost' | 'danger';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-[#007AFF] dark:bg-[#0A84FF] text-white hover:opacity-90',
    navy: 'bg-[var(--mm-text-primary)] text-[var(--mm-bg)] hover:opacity-90',
    gold: 'bg-[#FF9500] text-white hover:opacity-90 font-medium',
    outline: 'border border-[var(--mm-border)] bg-[var(--mm-surface-subtle)]/70 text-[var(--mm-text-primary)] hover:bg-[var(--mm-surface-subtle)]',
    ghost: 'bg-transparent text-[var(--mm-text-secondary)] hover:bg-[var(--mm-surface-subtle)] hover:text-[var(--mm-text-primary)]',
    danger: 'bg-[var(--mm-expense)] text-white hover:opacity-90',
  };
  const sizes = {
    sm: 'h-8 px-3.5 text-xs rounded-full',
    md: 'h-9 px-4 text-sm rounded-xl',
    lg: 'h-11 px-5 text-sm rounded-2xl',
  };

  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 font-medium transition-[background-color,opacity,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2855E8] ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'success' | 'expense' | 'blue' | 'gold';
}) {
  const tones = {
    neutral: 'bg-[var(--mm-surface-subtle)] text-[var(--mm-text-secondary)]',
    success: 'bg-[#16A34A]/10 text-[var(--mm-success)]',
    expense: 'bg-[#E05252]/10 text-[var(--mm-expense)]',
    blue: 'bg-[#2855E8]/12 text-[#6B8FF7]',
    gold: 'bg-[#C9A45C]/14 text-[#C9A45C]',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-normal ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function AmountDisplay({
  paise,
  type,
  showDecimals = false,
  className = '',
}: {
  paise: Paise;
  type?: TransactionType;
  showDecimals?: boolean;
  className?: string;
}) {
  const isIncome = type === 'income' || type === 'refund';
  const isExpense = type === 'expense';
  const color = isIncome
    ? 'text-[var(--mm-success)]'
    : isExpense
      ? 'text-[var(--mm-expense)]'
      : 'text-[var(--mm-text-primary)]';

  const prefix = isIncome ? '+' : isExpense ? '-' : '';
  return (
    <span className={`tabular-nums font-medium ${color} ${className}`}>
      {prefix}
      {formatINR(Math.abs(paise), { showDecimals })}
    </span>
  );
}

export function Input({
  label,
  hint,
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-normal text-[var(--mm-text-secondary)]">{label}</span>}
      <input
        {...props}
        className={`h-9 w-full rounded-lg border border-[var(--mm-border)] bg-[var(--mm-surface-subtle)] px-3 text-sm text-[var(--mm-text-primary)] placeholder:text-[var(--mm-text-muted)] focus:border-[#2855E8] focus:outline-none ${className}`}
      />
      {hint && <span className="block text-xs text-[var(--mm-text-muted)]">{hint}</span>}
    </label>
  );
}

export function Select({
  label,
  children,
  className = '',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-normal text-[var(--mm-text-secondary)]">{label}</span>}
      <select
        {...props}
        className={`h-9 w-full rounded-lg border border-[var(--mm-border)] bg-[var(--mm-surface-subtle)] px-3 text-sm text-[var(--mm-text-primary)] focus:border-[#2855E8] focus:outline-none ${className}`}
      >
        {children}
      </select>
    </label>
  );
}
