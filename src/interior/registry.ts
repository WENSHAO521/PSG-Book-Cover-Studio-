import { INTERIOR_TEMPLATES, type InteriorTemplate } from './templates';

/** 正文模板的七大出版分類（「全部模板」只是總覽，不算一類）。 */
export const TEMPLATE_CATEGORIES = [
  { id: 'academic', name: '學術專著' },
  { id: 'policy', name: '政策與社會科學' },
  { id: 'international', name: '國際學術排印' },
  { id: 'humanities', name: '人文與歷史' },
  { id: 'textbook', name: '教材與科技' },
  { id: 'literary', name: '文學與精品出版' },
  { id: 'vertical', name: '東亞直排出版' },
] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number]['id'];

export type ColorMode = 'mono' | 'duo' | 'color';
export const COLOR_LABEL: Record<ColorMode, string> = { mono: '黑白', duo: '雙色', color: '彩色' };

/** 模板能力：只列排版引擎真的會照做的項目。 */
export type TemplateFeature = 'footnotes' | 'endnotes' | 'tables' | 'figures' | 'code' | 'two-column' | 'vertical' | 'index' | 'bibliography' | 'headingNumbers';

export interface TemplateMeta {
  /** 模板版本：外觀規則改了就加一，舊書稿記住當時的版本 */
  version: number;
  nameEn: string;
  category: TemplateCategory;
  /** 適用出版類型 */
  kinds: string[];
  color: ColorMode;
  /** 語言適用範圍 */
  langs: string[];
  /** 建議開本（毫米） */
  trims: [number, number][];
  /** 這套模板是 2026-11 新增（其餘 24 套是原有模板，ID 不變） */
  added?: boolean;
}

const zh = ['簡體中文', '繁體中文'];
const zhEn = [...zh, '英文'];
const T16: [number, number] = [170, 240];
const T32: [number, number] = [148, 210];
const B5: [number, number] = [176, 250];
const A4: [number, number] = [210, 297];
const T185: [number, number] = [185, 260];

export const TEMPLATE_META: Record<string, TemplateMeta> = {
  // A 學術專著
  classic: { version: 1, nameEn: 'Academic Classic', category: 'academic', kinds: ['學術專著', '哲學', '社會科學'], color: 'mono', langs: zh, trims: [T16, B5] },
  modern: { version: 1, nameEn: 'Academic Modern', category: 'academic', kinds: ['學術專著', '跨學科研究'], color: 'duo', langs: zh, trims: [T16, B5] },
  western: { version: 1, nameEn: 'Western Academic', category: 'academic', kinds: ['英文學術著作', '中西混排'], color: 'mono', langs: ['英文', ...zh], trims: [[156, 234], T16] },
  thesis: { version: 1, nameEn: 'Dissertation', category: 'academic', kinds: ['碩博論文出版'], color: 'mono', langs: zh, trims: [T16, A4] },
  journal: { version: 1, nameEn: 'Collected Research', category: 'academic', kinds: ['論文集', '會議論文集', '研究年鑑'], color: 'duo', langs: zhEn, trims: [T185, A4] },
  compact: { version: 1, nameEn: 'Compact Scholarship', category: 'academic', kinds: ['大篇幅專著', '工具書', '資料密集型研究'], color: 'mono', langs: zh, trims: [T16, T185], added: true },
  interdisciplinary: { version: 1, nameEn: 'Interdisciplinary Studies', category: 'academic', kinds: ['跨學科研究', '人工智能', '社會科學'], color: 'duo', langs: zhEn, trims: [T16, B5], added: true },
  annotated: { version: 1, nameEn: 'Annotated Scholarship', category: 'academic', kinds: ['考證', '注釋型專著'], color: 'mono', langs: zh, trims: [T16, B5], added: true },
  // B 政策與社會科學
  report: { version: 1, nameEn: 'Policy Studies', category: 'policy', kinds: ['公共政策', '國家治理', '發展戰略'], color: 'duo', langs: zh, trims: [T16, B5] },
  legal: { version: 1, nameEn: 'Law and Institutions', category: 'policy', kinds: ['法律', '制度研究', '法規彙編'], color: 'mono', langs: zh, trims: [T16, T32] },
  governance: { version: 1, nameEn: 'Public Governance', category: 'policy', kinds: ['公共行政', '公共管理'], color: 'duo', langs: zh, trims: [T16, B5], added: true },
  economics: { version: 1, nameEn: 'Economics and Management', category: 'policy', kinds: ['經濟學', '管理學', '實證研究'], color: 'duo', langs: zhEn, trims: [T16, B5], added: true },
  thinktank: { version: 1, nameEn: 'Think Tank Report', category: 'policy', kinds: ['智庫報告', '白皮書', '政策評估'], color: 'color', langs: zhEn, trims: [A4, T185], added: true },
  // C 國際學術排印（排印取向，不是任何國家或出版社的官方標準）
  british: { version: 1, nameEn: 'British Academic', category: 'international', kinds: ['人文學術', '歷史'], color: 'mono', langs: zhEn, trims: [[156, 234], T16], added: true },
  american: { version: 1, nameEn: 'American Academic', category: 'international', kinds: ['研究型著作', '實證研究'], color: 'duo', langs: zhEn, trims: [[152, 229], T16], added: true },
  german: { version: 1, nameEn: 'German Academic', category: 'international', kinds: ['理論', '哲學'], color: 'mono', langs: [...zhEn, '德文'], trims: [[155, 230], T16], added: true },
  swiss: { version: 1, nameEn: 'Swiss Editorial', category: 'international', kinds: ['資料密集型出版物', '設計'], color: 'duo', langs: zhEn, trims: [T185, A4], added: true },
  japanese: { version: 1, nameEn: 'Japanese Typography', category: 'international', kinds: ['日本研究', '東亞研究'], color: 'mono', langs: [...zh, '日文'], trims: [[148, 210], [128, 188]], added: true },
  // D 人文與歷史
  guji: { version: 1, nameEn: 'Classical Typography', category: 'humanities', kinds: ['古典文化', '歷史', '傳統學術'], color: 'duo', langs: zh, trims: [T16, T32] },
  annals: { version: 1, nameEn: 'Historical Collection', category: 'humanities', kinds: ['歷史研究', '方志', '人物傳記'], color: 'duo', langs: zh, trims: [T16, B5] },
  ink: { version: 1, nameEn: 'Ink and Humanities', category: 'humanities', kinds: ['哲學', '宗教', '書畫'], color: 'mono', langs: zh, trims: [T16, T32] },
  scroll: { version: 1, nameEn: 'Heritage Edition', category: 'humanities', kinds: ['文學經典', '古典思想', '再版'], color: 'duo', langs: zh, trims: [T32, T16] },
  critical: { version: 1, nameEn: 'Critical Edition', category: 'humanities', kinds: ['史料整理', '古典文獻', '文本研究'], color: 'mono', langs: zh, trims: [T16, B5], added: true },
  // E 教材與科技
  textbook: { version: 1, nameEn: 'University Textbook', category: 'textbook', kinds: ['大學教材', '培訓手冊'], color: 'color', langs: zh, trims: [T185, T16] },
  tech: { version: 1, nameEn: 'Technical Handbook', category: 'textbook', kinds: ['技術書', '工具書', '操作手冊'], color: 'duo', langs: zhEn, trims: [T185, T16] },
  kids: { version: 1, nameEn: 'Popular Science', category: 'textbook', kinds: ['少兒讀物', '科普'], color: 'color', langs: zh, trims: [T185, [210, 210]] },
  science: { version: 1, nameEn: 'Science and Engineering', category: 'textbook', kinds: ['數學', '工程', '實驗研究'], color: 'duo', langs: zhEn, trims: [T185, T16], added: true },
  medical: { version: 1, nameEn: 'Medical and Health Sciences', category: 'textbook', kinds: ['醫學', '臨床', '公共衛生'], color: 'duo', langs: zhEn, trims: [T185, A4], added: true },
  // F 文學與精品出版
  literary: { version: 1, nameEn: 'Literary Elegance', category: 'literary', kinds: ['隨筆', '散文', '文化著作'], color: 'mono', langs: zh, trims: [T32, [140, 203]] },
  airy: { version: 1, nameEn: 'Spacious Reading', category: 'literary', kinds: ['大字版', '通俗讀物'], color: 'mono', langs: zh, trims: [T16, T32] },
  mono: { version: 1, nameEn: 'Monochrome Minimal', category: 'literary', kinds: ['現代思想', '設計'], color: 'mono', langs: zhEn, trims: [T32, T16] },
  magazine: { version: 1, nameEn: 'Editorial Collection', category: 'literary', kinds: ['文集', '專欄', '年度讀本'], color: 'color', langs: zh, trims: [T185, A4] },
  poetry: { version: 1, nameEn: 'Poetry Edition', category: 'literary', kinds: ['詩集', '歌詞'], color: 'mono', langs: zh, trims: [T32, [130, 184]] },
  nordic: { version: 1, nameEn: 'Nordic Edition', category: 'literary', kinds: ['精品人文', '精裝', '收藏版'], color: 'duo', langs: zh, trims: [T32, T16] },
  // G 東亞直排出版
  'v-classic': { version: 1, nameEn: 'Vertical Classic', category: 'vertical', kinds: ['文史哲專著'], color: 'mono', langs: ['繁體中文', '日文'], trims: [T16, T32] },
  'v-guji': { version: 1, nameEn: 'Vertical Antiquarian', category: 'vertical', kinds: ['古籍', '方志', '點校本'], color: 'duo', langs: ['繁體中文'], trims: [T16, T32] },
  'v-literary': { version: 1, nameEn: 'Vertical Literature', category: 'vertical', kinds: ['小說', '散文'], color: 'mono', langs: ['繁體中文', '日文'], trims: [T32, [128, 188]] },
  'v-poetry': { version: 1, nameEn: 'Vertical Poetry', category: 'vertical', kinds: ['古詩', '詞', '對聯'], color: 'mono', langs: ['繁體中文'], trims: [T32] },
  'v-academic': { version: 1, nameEn: 'Vertical Academic', category: 'vertical', kinds: ['直排學術專著'], color: 'mono', langs: ['繁體中文', '日文'], trims: [T16, B5], added: true },
  'v-commentary': { version: 1, nameEn: 'Vertical Commentary', category: 'vertical', kinds: ['經典原文', '傳統注疏'], color: 'duo', langs: ['繁體中文'], trims: [T16, T32], added: true },
};

/** 原有 24 套模板的 ID：書稿用 ID 記住模板，這些 ID 永遠保留。 */
export const LEGACY_TEMPLATE_IDS = [
  'classic', 'modern', 'literary', 'guji', 'journal', 'textbook', 'western', 'airy', 'mono', 'report', 'magazine', 'legal', 'annals',
  'ink', 'scroll', 'thesis', 'kids', 'poetry', 'tech', 'nordic', 'v-classic', 'v-guji', 'v-literary', 'v-poetry',
] as const;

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
    out = out.filter((t) => [t.id, t.name, t.nameEn, t.note, cat(t.category), ...t.kinds].some((s) => norm(s).includes(q)));
  }
  return out;
}
