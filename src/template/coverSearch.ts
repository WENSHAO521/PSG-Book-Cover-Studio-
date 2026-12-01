import { COVER_SERIES } from './masters/registry';
import { MASTER_SPECS } from './masters/spec';
import type { CoverMaster } from './masters/types';
import type { PickableMaster } from './coverTemplates';

/** 樣式中心的篩選：書系、色調、圖像類型與關鍵字。 */
export type CoverTone = 'light' | 'dark';
export type CoverArt = 'museum' | 'data' | 'type';
export type CoverCategory = 'all' | 'favorites' | 'recent' | CoverMaster['series'];

export interface CoverFilter {
  q?: string;
  category?: CoverCategory;
  tone?: CoverTone;
  art?: CoverArt;
}

export const TONE_LABEL: Record<CoverTone, string> = { light: '淺色紙底', dark: '深色底' };
export const ART_LABEL: Record<CoverArt, string> = { museum: '館藏圖像', data: '資料圖形', type: '純排印與幾何' };

function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}

export const toneOf = (m: CoverMaster): CoverTone => (luminance(m.swatch.paper) < 0.25 ? 'dark' : 'light');

/** 文衡的書法水印與可選封面圖算排印；新母版依登記的素材分類。 */
export const artOf = (m: CoverMaster): CoverArt =>
  m.assets.some((a) => a.startsWith('met-')) ? 'museum' : m.assets.some((a) => a.startsWith('data-')) ? 'data' : 'type';

/** 搜尋用的全文：編號、中英文名、ID、書系名稱與設計規格摘要。 */
export function searchText(m: CoverMaster): string {
  const series = COVER_SERIES.find((s) => s.id === m.series);
  const spec = MASTER_SPECS[m.id];
  return [String(m.no ?? '').padStart(2, '0'), m.name.zh, m.name.en, m.id, m.templateId ?? '', series?.zh, series?.en, spec?.layout, spec?.title, spec?.image, spec?.craft, ART_LABEL[artOf(m)], TONE_LABEL[toneOf(m)]]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

/** 依條件篩選；關鍵字以空白分開，全部符合才列出。收藏與最近使用照使用者的順序。 */
export function filterCovers(list: PickableMaster[], f: CoverFilter, favorites: string[] = [], recent: string[] = []): PickableMaster[] {
  const words = (f.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  let out = list;
  const cat = f.category ?? 'all';
  if (cat === 'favorites') out = favorites.map((id) => list.find((p) => p.templateId === id)).filter((p): p is PickableMaster => !!p);
  else if (cat === 'recent') out = recent.map((id) => list.find((p) => p.templateId === id)).filter((p): p is PickableMaster => !!p);
  else if (cat !== 'all') out = out.filter((p) => p.master.series === cat);
  if (f.tone) out = out.filter((p) => toneOf(p.master) === f.tone);
  if (f.art) out = out.filter((p) => artOf(p.master) === f.art);
  if (words.length) out = out.filter((p) => { const t = searchText(p.master); return words.every((w) => t.includes(w)); });
  return out;
}
