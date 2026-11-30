/**
 * Mobile Navigation Structure (Expo Router)
 * Tabs: Home | Transactions | Add | Analytics | Profile
 * Auth/Onboarding Stack: /auth/splash, /auth/welcome, /auth/login, /auth/register, /auth/onboarding
 *
 * Uses shared design tokens from @mymoney/ui (brandColors, lightTheme, darkTheme).
 */
export const MOBILE_TAB_ROUTES = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'transactions', title: 'Transactions', icon: 'swap-horizontal' },
  { name: 'add', title: 'Add', icon: 'plus-circle', isPrimaryAction: true },
  { name: 'analytics', title: 'Analytics', icon: 'bar-chart-2' },
  { name: 'profile', title: 'Profile', icon: 'user' },
] as const;

export const MOBILE_AUTH_ROUTES = [
  'auth/splash',
  'auth/welcome',
  'auth/login',
  'auth/register',
  'auth/onboarding',
] as const;
