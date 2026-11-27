import { useEffect, useState } from 'react';

/** 介面主題。紙張預覽（封面、內文書頁、版權頁）不受影響，一律是白紙黑字。 */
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

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(loadTheme);
  useEffect(() => {
    applyTheme(theme);
    try {
      if (theme === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, theme);
    } catch {
      // 無痕視窗等情況存不了，只影響下次開啟
    }
  }, [theme]);
  return [theme, setTheme];
}
