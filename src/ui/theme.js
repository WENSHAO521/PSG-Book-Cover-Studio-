import { useEffect, useState } from 'react';
export const THEME_LABEL = { system: '跟隨系統', light: '亮色', dark: '深色' };
const KEY = 'qjyw.theme';
export function loadTheme() {
    try {
        const t = localStorage.getItem(KEY);
        return t === 'light' || t === 'dark' ? t : 'system';
    }
    catch {
        return 'system';
    }
}
export function applyTheme(t) {
    const root = document.documentElement;
    if (t === 'system')
        root.removeAttribute('data-theme');
    else
        root.setAttribute('data-theme', t);
}
export const nextTheme = (t) => (t === 'system' ? 'light' : t === 'light' ? 'dark' : 'system');
export function useTheme() {
    const [theme, setTheme] = useState(loadTheme);
    useEffect(() => {
        applyTheme(theme);
        try {
            if (theme === 'system')
                localStorage.removeItem(KEY);
            else
                localStorage.setItem(KEY, theme);
        }
        catch {
            // 無痕視窗等情況存不了，只影響下次開啟
        }
    }, [theme]);
    return [theme, setTheme];
}
