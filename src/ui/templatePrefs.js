import { create } from 'zustand';
/** 正文模板的收藏與最近使用（存在這台電腦的瀏覽器，不進專案檔）。 */
const KEY = 'qjyw.templates';
const RECENT_MAX = 8;
function load() {
    try {
        const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
        const ids = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === 'string') : []);
        return { favorites: ids(v.favorites), recent: ids(v.recent) };
    }
    catch {
        return { favorites: [], recent: [] };
    }
}
function save(s) {
    try {
        localStorage.setItem(KEY, JSON.stringify(s));
    }
    catch {
        // 存不了只影響下次開啟
    }
}
export const useTemplatePrefs = create((set, get) => ({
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
export const COMMON_TEMPLATES = ['classic', 'modern', 'journal', 'report', 'literary', 'v-classic'];
