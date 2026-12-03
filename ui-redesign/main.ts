// 介面 2.0 樣張：只載入這一頁用到的字重，並提供亮色／深色／跟隨系統切換。
import '@fontsource/noto-sans-tc/400.css';
import '@fontsource/noto-sans-tc/500.css';
import '@fontsource/noto-sans-sc/400.css';
import '@fontsource/noto-sans-sc/500.css';
import '@fontsource/noto-serif-tc/500.css';
import '@fontsource/noto-serif-tc/600.css';
import '@fontsource/ibm-plex-mono/400.css';

const KEY = 'psg-ui2-theme';
type Theme = 'light' | 'dark' | 'system';

function apply(t: Theme) {
  if (t === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  document.querySelectorAll<HTMLButtonElement>('[data-theme-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === t)));
}

let saved: Theme = 'system';
try { saved = (localStorage.getItem(KEY) as Theme | null) ?? 'system'; } catch { /* 私密視窗 */ }
apply(saved);

document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-theme-set]');
  if (!b) return;
  const t = b.dataset.themeSet as Theme;
  apply(t);
  try { localStorage.setItem(KEY, t); } catch { /* 忽略 */ }
});

// 樣張內的分段與分頁只做示意：點了換選中狀態
document.addEventListener('click', (e) => {
  const seg = (e.target as Element).closest<HTMLButtonElement>('.seg button');
  if (seg) seg.parentElement!.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === seg)));
  const tab = (e.target as Element).closest<HTMLButtonElement>('.tabs button');
  if (tab) tab.parentElement!.querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x === tab)));
});
