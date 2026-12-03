'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  ThemeMode,
  applyThemeVariables,
  defaultBrandTheme,
  defaultDarkTheme,
  syncThemeFromLogo,
} from '@/config/theme';

const THEME_STORAGE_KEY = 'ayal_fms_theme_mode';

interface ThemeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'light',
  setMode: () => {},
  toggleTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('light');

  useEffect(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    const initialMode: ThemeMode =
      saved === 'dark' || saved === 'light'
        ? saved
        : window.matchMedia?.('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';

    setModeState(initialMode);
    applyThemeVariables(initialMode === 'dark' ? defaultDarkTheme : defaultBrandTheme, initialMode);
    syncThemeFromLogo('/images/ayal-logo.png', initialMode);
  }, []);

  const setMode = (nextMode: ThemeMode) => {
    setModeState(nextMode);
    localStorage.setItem(THEME_STORAGE_KEY, nextMode);
    applyThemeVariables(nextMode === 'dark' ? defaultDarkTheme : defaultBrandTheme, nextMode);
    syncThemeFromLogo('/images/ayal-logo.png', nextMode);
  };

  const toggleTheme = () => {
    setMode(mode === 'light' ? 'dark' : 'light');
  };

  return (
    <ThemeContext.Provider value={{ mode, setMode, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
