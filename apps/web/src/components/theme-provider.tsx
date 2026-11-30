'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

type Theme = 'light' | 'dark';
export type DarkPreset = 'obsidian-gold' | 'oled-cobalt' | 'graphite-emerald';

interface ThemeContextValue {
  theme: Theme;
  darkPreset: DarkPreset;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  setDarkPreset: (preset: DarkPreset) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  darkPreset: 'oled-cobalt',
  toggleTheme: () => {},
  setTheme: () => {},
  setDarkPreset: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('dark');
  const [darkPreset, setDarkPresetState] = useState<DarkPreset>('oled-cobalt');

  useEffect(() => {
    const saved = window.localStorage.getItem('mymoney-theme') as Theme | null;
    const savedPreset = window.localStorage.getItem('mymoney-dark-preset') as DarkPreset | null;
    const initialTheme: Theme = saved === 'light' || saved === 'dark' ? saved : 'dark';
    const initialPreset: DarkPreset =
      savedPreset === 'obsidian-gold' || savedPreset === 'oled-cobalt' || savedPreset === 'graphite-emerald'
        ? savedPreset
        : 'oled-cobalt';

    setThemeState(initialTheme);
    setDarkPresetState(initialPreset);
    document.documentElement.classList.toggle('dark', initialTheme === 'dark');
    document.documentElement.setAttribute('data-dark-preset', initialPreset);
  }, []);

  const setTheme = (next: Theme) => {
    setThemeState(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    window.localStorage.setItem('mymoney-theme', next);
  };

  const setDarkPreset = (preset: DarkPreset) => {
    setDarkPresetState(preset);
    document.documentElement.setAttribute('data-dark-preset', preset);
    window.localStorage.setItem('mymoney-dark-preset', preset);
    if (theme !== 'dark') setTheme('dark');
  };

  const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light');

  return (
    <ThemeContext.Provider value={{ theme, darkPreset, toggleTheme, setTheme, setDarkPreset }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] px-3 py-2 text-xs font-medium text-[var(--mm-text-primary)] transition-colors hover:bg-[var(--mm-surface-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2855E8] ${className}`}
    >
      {theme === 'light' ? <Moon className="h-4 w-4 text-[#697386]" /> : <Sun className="h-4 w-4 text-[#C9A45C]" />}
      <span className="hidden sm:inline">{theme === 'light' ? 'Dark' : 'Light'}</span>
    </button>
  );
}
