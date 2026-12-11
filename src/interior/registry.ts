import { INTERIOR_TEMPLATES, type InteriorTemplate } from './templates';
import { CATALOG, ENGLISH_MASTERS, LEGACY_TO_MASTER, openingOf, SERIES, SPECS, type SeriesId } from './masters';

/** 東亞學術、歐美人文、現代網格三類（「全部模板」只是總覽，不算一類）。 */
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
  'psg-cn-gb': ['政策讀本', '輔導讀物', '黨政理論', '經濟', '多冊叢書'],
  'psg-tw-wenku': ['人文學術', '思想史', '文史哲', '考據'],
  'psg-jp-bunko': ['直排學術', '東亞研究', '文學', '古籍整理'],
  'psg-kr-essay': ['人文隨筆', '藝術', '文化研究', '圖文書'],
  'psg-uk-penguin': ['古典學', '文學研究', '歷史', '譯著'],
  'psg-us-chicago': ['政策分析', '智庫報告', '社會科學', '研究報告'],
  'psg-de-bauhaus': ['設計', '建築', '工程', '技術'],
  'psg-fr-gallimard': ['文學', '哲學', '散文', '思想史'],
  'psg-ch-swiss': ['設計', '科技', '跨學科研究', '教材'],
  'psg-se-nordic': ['生態', '生活', '教育', '科普'],
  'psg-cn-songya': ['生活史', '藝術普及', '圖文書', '名畫賞析'],
  'psg-cn-guji': ['古籍整理', '影刻', '詩文集', '線裝書'],
  'psg-cn-yian': ['中醫醫案', '臨床經驗', '中醫教材', '醫學讀物'],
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

