import { useSyncExternalStore } from 'react';

/** 介面主題。紙張預覽（封面、內文書頁、版權頁）不受影響，沿用自身的出版設計色。 */
export type Theme = 'system' | 'light' | 'dark';
export const THEME_LABEL: Record<Theme, string> = { system: '跟隨系統', light: '亮色', dark: '深色' };
const KEY = 'qjyw.theme';

export function loadTheme(): Theme {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(t: Theme) {
  const root = document.documentElement;
  if (t === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
}

export const nextTheme = (t: Theme): Theme => (t === 'system' ? 'light' : t === 'light' ? 'dark' : 'system');

// All mounted controls and the command dialog share one preference.
let currentTheme = loadTheme();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const getTheme = () => currentTheme;

function setTheme(theme: Theme) {
  currentTheme = theme;
  applyTheme(theme);
  try {
    if (theme === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // Storage may be unavailable; the current session still works.
  }
  listeners.forEach(listener => listener());
}

export function useTheme(): [Theme, (t: Theme) => void] {
  return [useSyncExternalStore(subscribe, getTheme, getTheme), setTheme];
}
