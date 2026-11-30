/**
 * My Money Design System Tokens (WebRajya)
 * Primary Market: India (INR, Asia/Kolkata)
 */
export const brandColors = {
  deepNavy: '#101B33',
  royalBlue: '#2855E8',
  warmGold: '#C9A45C',
  white: '#FFFFFF',
  background: '#F5F7FB',
  primaryText: '#20242C',
  secondaryText: '#697386',
  success: '#16A36A',
  expense: '#E05252',
} as const;

export const lightTheme = {
  bgCanvas: brandColors.background,
  bgSurface: brandColors.white,
  bgElevated: '#FFFFFF',
  bgSubtle: '#EEF2F8',
  bgSidebar: brandColors.deepNavy,
  textPrimary: brandColors.primaryText,
  textSecondary: brandColors.secondaryText,
  textOnNavy: '#F8FAFC',
  border: '#E2E8F0',
  borderSubtle: '#EDF1F7',
  accentPrimary: brandColors.royalBlue,
  accentGold: brandColors.warmGold,
  success: brandColors.success,
  successSoft: '#E8F7F0',
  expense: brandColors.expense,
  expenseSoft: '#FDECEC',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
} as const;

export const darkTheme = {
  bgCanvas: '#050507',
  bgSurface: '#0D0F14',
  bgElevated: '#141720',
  bgSubtle: '#161922',
  bgSidebar: '#040507',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textOnNavy: '#F8FAFC',
  border: '#232734',
  borderSubtle: '#1A1D28',
  accentPrimary: '#C9A45C',
  accentGold: '#E0BE78',
  success: '#22C582',
  successSoft: 'rgba(22, 163, 106, 0.16)',
  expense: '#F06A6A',
  expenseSoft: 'rgba(224, 82, 82, 0.16)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
} as const;

export const darkThemePresets = {
  'obsidian-gold': {
    label: 'Obsidian & Gold',
    description: 'True OLED black with warm sovereign gold — private wealth aesthetic.',
    bgCanvas: '#050507',
    bgSurface: '#0D0F14',
    accent: '#C9A45C',
  },
  'oled-cobalt': {
    label: 'AMOLED Onyx & Cobalt',
    description: 'Pure #000000 black with electric cobalt blue — modern neobank aesthetic.',
    bgCanvas: '#000000',
    bgSurface: '#0A0D14',
    accent: '#3B6BFF',
  },
  'graphite-emerald': {
    label: 'Graphite & Emerald',
    description: 'Matte charcoal black with crisp emerald — minimalist quant aesthetic.',
    bgCanvas: '#07090A',
    bgSurface: '#0F1315',
    accent: '#10B981',
  },
} as const;

export const chartPalette = [
  brandColors.royalBlue,
  brandColors.warmGold,
  brandColors.success,
  '#6366F1',
  '#0EA5E9',
  brandColors.expense,
] as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  '3xl': 48,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
} as const;
