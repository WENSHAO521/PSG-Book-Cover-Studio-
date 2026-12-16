import { create } from 'zustand';
import type { Palette } from '../core/types';
import { cleanEdit, type ElemEdits } from '../cover/engine/edits';
import { coverMaster, upgradeMasterId } from '../template/masters';

/**
 * 自訂母版（Cover-08）：把一款新母版連同配色、逐元素調整與圖像層開關存成自己的版本，之後的書一鍵套用。
 * 存在這台電腦的瀏覽器（不進專案檔、不上傳）；書系範本仍可把整套書稿設定帶到新書。
 */
export interface CustomMaster {
  id: string;
  name: string;
  /** 依據的母版 ID（pcm-…） */
  base: string;
  palette: Palette;
  edits: ElemEdits;
  noArt: boolean;
  at: number;
}

const KEY = 'qjyw.coverCustom';
const HEX = /^#[0-9a-f]{6}$/i;
const PAL: (keyof Palette)[] = ['paper', 'ink', 'text', 'accent', 'band', 'price'];

export function cleanCustom(raw: unknown): CustomMaster | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const raw0 = typeof r.base === 'string' ? r.base : '';
  const base = upgradeMasterId(raw0) ?? raw0;
  const m = coverMaster(base);
  if (!m || m.renderer !== 'engine' || m.templateId || m.status !== 'active') return null;
  const pal = (r.palette ?? {}) as Record<string, unknown>;
  if (!PAL.every((k) => typeof pal[k] === 'string' && HEX.test(pal[k] as string))) return null;
  const edits: ElemEdits = {};
  for (const [k, v] of Object.entries((r.edits ?? {}) as Record<string, unknown>)) {
    const e = cleanEdit(v);
    if (!e) continue;
    // 面板裡的元素、母版畫的裝飾（deco:）與圖像層（art.）都存；替換上去的圖片（src）不存，免得把整張圖塞進瀏覽器存放區
    if (/^(front|back|spine|frontFlap|backFlap)\./.test(k) || /^deco:[\w-]+$/.test(k)) edits[k] = e;
    else if (/^art\.[\w-]+$/.test(k)) {
      const { src: _src, ...rest } = e;
      void _src;
      if (Object.keys(rest).length) edits[k] = rest;
    }
  }
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 40) : '';
  return {
    id: typeof r.id === 'string' && r.id ? r.id : Math.random().toString(36).slice(2),
    name: name || m.name.zh + '（自訂）',
    base,
    palette: Object.fromEntries(PAL.map((k) => [k, pal[k]])) as unknown as Palette,
    edits,
    noArt: r.noArt === true,
    at: typeof r.at === 'number' ? r.at : Date.now(),
  };
}

function load(): CustomMaster[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return (Array.isArray(v) ? v : []).map(cleanCustom).filter((x): x is CustomMaster => !!x);
  } catch {
    return [];
  }
}

function save(list: CustomMaster[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // 存不了只影響下次開啟
  }
}

interface CustomStore {
  list: CustomMaster[];
  /** 同名覆蓋 */
  add: (m: Omit<CustomMaster, 'id' | 'at'>) => CustomMaster | null;
  remove: (id: string) => void;
}

export const useCustomMasters = create<CustomStore>((set, get) => ({
  list: load(),
  add: (m) => {
    const prev = get().list.find((x) => x.name === m.name.trim());
    const c = cleanCustom({ ...m, id: prev?.id, at: Date.now() });
    if (!c) return null;
    const list = [c, ...get().list.filter((x) => x.id !== c.id)];
    set({ list });
    save(list);
    return c;
  },
  remove: (id) => {
    const list = get().list.filter((x) => x.id !== id);
    set({ list });
    save(list);
  },
}));
