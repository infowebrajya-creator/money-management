import type { Paise } from '@mymoney/shared-types';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formats integer paise into Indian Rupee string (e.g., 1250050 -> "₹12,500.50").
 */
export function formatINR(paise: Paise, options?: { showDecimals?: boolean; showSign?: boolean }): string {
  const showDecimals = options?.showDecimals ?? true;
  const showSign = options?.showSign ?? false;
  const rupees = paise / 100;
  const absFormatted = showDecimals
    ? inrFormatter.format(Math.abs(rupees))
    : inrWholeFormatter.format(Math.abs(Math.round(rupees)));

  if (paise < 0) return `-${absFormatted}`;
  if (showSign && paise > 0) return `+${absFormatted}`;
  return absFormatted;
}

/**
 * Compact Indian currency formatting (e.g., ₹1.25L, ₹42.5K).
 */
export function formatCompactINR(paise: Paise): string {
  const rupees = Math.abs(paise) / 100;
  const sign = paise < 0 ? '-' : '';
  if (rupees >= 10_000_000) return `${sign}₹${(rupees / 10_000_000).toFixed(2)}Cr`;
  if (rupees >= 100_000) return `${sign}₹${(rupees / 100_000).toFixed(2)}L`;
  if (rupees >= 1_000) return `${sign}₹${(rupees / 1_000).toFixed(1)}K`;
  return `${sign}${inrWholeFormatter.format(Math.round(rupees))}`;
}

export function formatISTDate(isoString: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(isoString));
}

export function formatISTTime(isoString: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(isoString));
}
