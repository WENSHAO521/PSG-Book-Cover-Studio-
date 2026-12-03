import { create } from 'zustand';
import { resolveTemplateId } from '../interior/templates';

/** 正文模板的收藏與最近使用（存在這台電腦的瀏覽器，不進專案檔）。 */
const KEY = 'qjyw.templates';
const RECENT_MAX = 8;

interface Saved { favorites: string[]; recent: string[] }
function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    // 舊模板 ID 換成對應的新母版，重複的只留一個
    const ids = (x: unknown) => [...new Set((Array.isArray(x) ? x : []).map(resolveTemplateId).filter((s): s is string => !!s))];
    return { favorites: ids(v.favorites), recent: ids(v.recent) };
  } catch {
    return { favorites: [], recent: [] };
  }
}
function save(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 存不了只影響下次開啟
  }
}

interface TemplatePrefs extends Saved {
  toggleFavorite: (id: string) => void;
  used: (id: string) => void;
}

export const useTemplatePrefs = create<TemplatePrefs>((set, get) => ({
  ...load(),
  toggleFavorite: (id) => {
    const { favorites, recent } = get();
    const next = favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id];
    set({ favorites: next });
    save({ favorites: next, recent });
  },
  used: (id) => {
    const { favorites, recent } = get();
    const next = [id, ...recent.filter((x) => x !== id)].slice(0, RECENT_MAX);
    set({ recent: next });
    save({ favorites, recent: next });
  },
}));

/** 沒有最近使用時顯示的常用模板。 */
export const COMMON_TEMPLATES = ['psg-cn-gb', 'psg-tw-wenku', 'psg-fr-gallimard', 'psg-jp-bunko', 'psg-ch-swiss', 'psg-se-nordic'];
