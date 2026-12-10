import { Icon } from './fields';
import { THEME_LABEL, nextTheme, useTheme } from './theme';

/** Shared global interface control; never modifies the publication palette. */
export function ThemeSwitcher() {
  const [theme, setTheme] = useTheme();
  return (
    <button type="button" className="icon-btn theme-switcher" aria-label={`切換介面主題（目前：${THEME_LABEL[theme]}）`} title={`目前：${THEME_LABEL[theme]}；切換至${THEME_LABEL[nextTheme(theme)]}`} onClick={() => setTheme(nextTheme(theme))}>
      <Icon name={theme === 'system' ? 'monitor' : theme === 'light' ? 'sun' : 'moon'} />
    </button>
  );
}
