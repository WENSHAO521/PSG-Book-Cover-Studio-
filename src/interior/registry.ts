import { INTERIOR_TEMPLATES, type InteriorTemplate } from './templates';
import { CATALOG, ENGLISH_MASTERS, LEGACY_TO_MASTER, openingOf, SERIES, SPECS, type SeriesId } from './masters';

/** 基礎盤＋參考板 A–E 五個方向（「全部模板」只是總覽，不算一類）。 */
export const TEMPLATE_CATEGORIES = SERIES.map((s) => ({ id: s.id, name: s.name }));
export type TemplateCategory = SeriesId;

export type ColorMode = 'mono' | 'duo' | 'color';
export const COLOR_LABEL: Record<ColorMode, string> = { mono: '黑白', duo: '雙色', color: '彩色' };

/** 模板能力：只列排版引擎真的會照做的項目。 */
export type TemplateFeature = 'footnotes' | 'endnotes' | 'tables' | 'figures' | 'code' | 'two-column' | 'vertical' | 'index' | 'bibliography' | 'headingNumbers' | 'art';

export interface TemplateMeta {
  /** 模板版本：外觀規則改了就加一 */
  version: number;
  nameEn: string;
  /** 副名（典雅雲山、中式典範…） */
  sub: string;
  /** 模板編號 1–7 */
  no: number;
  category: TemplateCategory;
  /** 適用出版類型 */
  kinds: string[];
  color: ColorMode;
  /** 語言適用範圍 */
  langs: string[];
  /** 建議開本（毫米） */
  trims: [number, number][];
  /** 章首插畫編號（沒有插畫的構圖為 undefined） */
  art?: string;
}

/** 各母版適用的出版類型（搜尋與卡片說明用） */
const KINDS: Record<string, string[]> = {
  'psg-sujian': ['人文學術', '思想史', '文學', '隨筆'],
  'psg-plain': ['英文學術著作', '英文書', '理論'],
  'psg-congshu': ['叢書', '譯叢', '論文集', '期刊', '教材'],
  'psg-guya': ['文史哲', '古籍整理', '直排學術', '東亞研究'],
  'psg-tuban': ['歷史', '藝術史', '文化地理', '圖文書'],
  'psg-pangzhu': ['社會科學', '設計', '科技', '教材', '跨學科研究'],
};

const zh = ['簡體中文', '繁體中文'];
const COLOR: Record<string, ColorMode> = { 黑白: 'mono', 雙色: 'duo', 彩色: 'color' };

export const TEMPLATE_META: Record<string, TemplateMeta> = Object.fromEntries(
  CATALOG.map((c) => {
    const s = SPECS[c.id]!;
    const art = openingOf(c.id)?.art;
    const meta: TemplateMeta = {
      version: 2,
      nameEn: c.en,
      sub: c.sub,
      no: c.no,
      category: c.series,
      kinds: KINDS[c.id] ?? [],
      color: COLOR[s.color] ?? 'mono',
      langs: ENGLISH_MASTERS.has(c.id) ? ['英文'] : /latin/.test(s.tone ?? '') ? [...zh, '英文'] : zh,
      trims: [s.trim],
      ...(art ? { art } : {}),
    };
    return [c.id, meta];
  }),
);

/** 2026-11 以前的 40 款舊模板 ID：書稿開啟時自動換成對應的新母版（LEGACY_TO_MASTER）。 */
export const LEGACY_TEMPLATE_IDS = Object.keys(LEGACY_TO_MASTER);

export interface TemplateInfo extends InteriorTemplate, TemplateMeta {
  direction: 'horizontal' | 'vertical';
  columns: 1 | 2;
  features: TemplateFeature[];
}

export function templateInfo(t: InteriorTemplate): TemplateInfo {
  const m = TEMPLATE_META[t.id]!;
  const d = t.defaults;
  const features: TemplateFeature[] = ['footnotes', 'endnotes', 'tables', 'figures', 'code', 'index', 'bibliography'];
  if (d.columns === 2) features.push('two-column');
  if (d.direction === 'vertical') features.push('vertical');
  if (d.headingNumbers) features.push('headingNumbers');
  if (m.art) features.push('art');
  return { ...t, ...m, direction: d.direction, columns: d.columns as 1 | 2, features };
}

export const TEMPLATE_REGISTRY: TemplateInfo[] = INTERIOR_TEMPLATES.map(templateInfo);

/** 樣式中心的篩選條件；空值表示不篩。 */
export interface TemplateFilter {
  q?: string;
  category?: TemplateCategory | 'all' | 'favorites' | 'recent';
  direction?: 'horizontal' | 'vertical';
  columns?: 1 | 2;
  color?: ColorMode;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');

/** 依分類、方向、欄數、色彩與關鍵詞篩選模板；收藏與最近使用依傳入的 ID 順序排列。 */
export function filterTemplates(list: TemplateInfo[], f: TemplateFilter, favorites: string[] = [], recent: string[] = []): TemplateInfo[] {
  let out = list;
  if (f.category === 'favorites') out = favorites.map((id) => list.find((t) => t.id === id)).filter((t): t is TemplateInfo => !!t);
  else if (f.category === 'recent') out = recent.map((id) => list.find((t) => t.id === id)).filter((t): t is TemplateInfo => !!t);
  else if (f.category && f.category !== 'all') out = out.filter((t) => t.category === f.category);
  if (f.direction) out = out.filter((t) => t.direction === f.direction);
  if (f.columns) out = out.filter((t) => t.columns === f.columns);
  if (f.color) out = out.filter((t) => t.color === f.color);
  const q = norm(f.q ?? '');
  if (q) {
    const cat = (id: TemplateCategory) => TEMPLATE_CATEGORIES.find((c) => c.id === id)!.name;
    out = out.filter((t) => [t.id, t.name, t.sub, t.nameEn, t.note, cat(t.category), ...t.kinds].some((s) => norm(s).includes(q)));
  }
  return out;
}
