import { create } from 'zustand';
import { coverTemplateDef, pickableOf } from '../template/coverTemplates';

/**
 * 封面母版的收藏與最近使用（存在這台電腦的瀏覽器，不進專案檔）。
 * 存的是書稿用的 ID（文衡存 classic，其餘存 pcm- ID）；退役模板不收。
 */
const KEY = 'qjyw.coverMasters';
const RECENT_MAX = 8;

interface Saved { favorites: string[]; recent: string[] }

/** 只留選擇器上有的 ID（pcm-wenheng 換成 classic），重複的只留一個。 */
export function cleanIds(x: unknown): string[] {
  const ids = (Array.isArray(x) ? x : []).filter((s): s is string => typeof s === 'string').map((s) => coverTemplateDef(s).id);
  return [...new Set(ids.filter((id) => pickableOf(id)))];
}

function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    return { favorites: cleanIds(v.favorites), recent: cleanIds(v.recent) };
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

interface CoverPrefs extends Saved {
  toggleFavorite: (id: string) => void;
  used: (id: string) => void;
}

export const useCoverPrefs = create<CoverPrefs>((set, get) => ({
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

/** 沒有最近使用時顯示的常用母版（各書系各取一款代表）。 */
export const COMMON_COVERS = ['classic', 'pcm-a-sujian', 'pcm-b-jingdian', 'pcm-c-tiqian', 'pcm-d-changtian', 'pcm-e-qihao'];
