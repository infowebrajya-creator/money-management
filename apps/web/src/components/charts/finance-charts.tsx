'use client';

import React, { useState } from 'react';
import { formatCompactINR, formatINR } from '@mymoney/ui';
import type { Paise } from '@mymoney/shared-types';

export interface CategorySlice {
  name: string;
  amountPaise: Paise;
  color: string;
}

export function ExpenseCategoryChart({ slices }: { slices: CategorySlice[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const total = slices.reduce((sum, s) => sum + s.amountPaise, 0);

  return (
    <div className="space-y-3">
      {slices.map((slice, idx) => {
        const pct = total > 0 ? Math.round((slice.amountPaise / total) * 100) : 0;
        const isActive = activeIndex === idx;
        return (
          <div
            key={slice.name}
            onMouseEnter={() => setActiveIndex(idx)}
            onMouseLeave={() => setActiveIndex(null)}
            className={`space-y-1.5 rounded-lg px-2 py-1.5 transition-colors duration-150 ${
              isActive ? 'bg-[var(--mm-surface-subtle)]' : ''
            }`}
          >
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: slice.color }} />
                <span className="font-normal text-[var(--mm-text-primary)]">{slice.name}</span>
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <span className="font-mono text-xs text-[var(--mm-text-muted)]">{pct}%</span>
                <span className="font-medium text-[var(--mm-text-primary)]">
                  {formatINR(slice.amountPaise, { showDecimals: false })}
                </span>
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--mm-surface-subtle)]">
              <div
                className="h-full rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ width: `${Math.max(4, pct)}%`, backgroundColor: slice.color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export interface MonthlyComparisonPoint {
  month: string;
  incomePaise: Paise;
  expensePaise: Paise;
}

export function IncomeExpenseChart({ data }: { data: MonthlyComparisonPoint[] }) {
  const maxVal = Math.max(...data.flatMap((d) => [d.incomePaise, d.expensePaise]), 1);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-[var(--mm-text-secondary)]">
        <span className="font-mono text-[var(--mm-text-muted)]">INR</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-[var(--mm-success)]" /> Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-[#3B6BFF]" /> Expenses
          </span>
        </div>
      </div>

      <div className="relative h-[260px] border-b border-[var(--mm-border)]">
        {/* Muted horizontal gridlines */}
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-6">
          {[1, 0.5, 0].map((ratio) => (
            <div key={ratio} className="flex items-center gap-2 border-t border-dashed border-[var(--mm-border)] pt-1">
              <span className="font-mono text-[10px] text-[var(--mm-text-muted)]">
                {formatCompactINR(Math.round(maxVal * ratio))}
              </span>
            </div>
          ))}
        </div>

        <div
          className="relative z-10 grid h-full items-end gap-3 pl-12 pb-2"
          style={{ gridTemplateColumns: `repeat(${Math.max(data.length, 1)}, minmax(0, 1fr))` }}
        >
          {data.map((point) => {
            const incomeH = Math.max(6, Math.round((point.incomePaise / maxVal) * 85));
            const expenseH = Math.max(6, Math.round((point.expensePaise / maxVal) * 85));
            return (
              <div key={point.month} className="group flex h-full flex-col items-center justify-end gap-2">
                <div className="flex h-full w-full items-end justify-center gap-1.5">
                  <div
                    title={`Income: ${formatINR(point.incomePaise, { showDecimals: false })}`}
                    style={{ height: `${incomeH}%` }}
                    className="w-3.5 rounded-t bg-[var(--mm-success)]/85 transition-opacity duration-150 group-hover:opacity-100 sm:w-5"
                  />
                  <div
                    title={`Expense: ${formatINR(point.expensePaise, { showDecimals: false })}`}
                    style={{ height: `${expenseH}%` }}
                    className="w-3.5 rounded-t bg-[#3B6BFF] transition-opacity duration-150 group-hover:opacity-100 sm:w-5"
                  />
                </div>
                <span className="font-mono text-[11px] text-[var(--mm-text-muted)]">{point.month}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
