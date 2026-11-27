import { INTERIOR_TEMPLATES, type InteriorTemplate } from './templates';
import { CATALOG, ENGLISH_MASTERS, LEGACY_TO_MASTER, openingOf, SERIES, SPECS, type SeriesId } from './masters';

/** 母版的七個系列（「全部模板」只是總覽，不算一類）。 */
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
  /** 母版編號 1–48 */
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
  'psg-wenheng': ['學術專著', '哲學', '社會科學'],
  'psg-yunzhang': ['古典文化', '歷史', '禮制研究'],
  'psg-shuyuan': ['注釋型專著', '文獻考證', '經學'],
  'psg-jinshi': ['大篇幅專著', '工具書', '金石考古'],
  'psg-jingshi': ['公共政策', '法律', '制度研究'],
  'psg-gezhi': ['理論', '哲學', '科學史'],
  'psg-boya-research': ['研究型專著', '人文社科'],
  'psg-xueyuan': ['碩博論文出版', '學位論文'],
  'psg-jingwei': ['當代人文社科', '跨學科研究'],
  'psg-lixing': ['現代思想', '理論', '設計'],
  'psg-shuju': ['論文集', '資料密集型研究', '統計'],
  'psg-guancha': ['智庫報告', '白皮書', '觀察報告'],
  'psg-lunzheng': ['公共治理', '政治學', '論證型著作'],
  'psg-celue': ['戰略研究', '管理學', '政策評估'],
  'psg-pinggu': ['評估報告', '經濟學', '實證研究'],
  'psg-moxing': ['經濟模型', '工程', '數學'],
  'psg-qingxu': ['隨筆', '散文', '文學'],
  'psg-modian': ['哲學', '宗教', '書畫'],
  'psg-yaji': ['詩文集', '藝文', '文化隨筆'],
  'psg-cangshu': ['文學經典', '再版', '收藏版'],
  'psg-fengwu': ['方志', '地方文化', '民俗'],
  'psg-boya-humanities': ['精品人文', '生活', '設計'],
  'psg-shiyi': ['詩集', '詞', '短章'],
  'psg-shilun': ['史學', '史論', '人物傳記'],
  'psg-collegiate': ['英文學術著作', '英文書'],
  'psg-english-humanities': ['人文學術', '中英混排', '歷史'],
  'psg-english-theory': ['理論', '哲學', '中英混排'],
  'psg-modern-academic': ['研究型著作', '實證研究', '跨學科研究'],
  'psg-comparative': ['比較研究', '雙欄', '中英對照'],
  'psg-global-studies': ['全球研究', '國際關係', '區域研究'],
  'psg-interdisciplinary': ['跨學科研究', '人工智能', '社會科學'],
  'psg-international': ['國際期刊', '論文集', '雙欄'],
  'psg-hexu': ['日本研究', '東亞研究', '直排學術'],
  'psg-dongya': ['東亞研究', '日本文學', '漢學'],
  'psg-fengya': ['精品人文', '隨筆', '小開本'],
  'psg-chosonhak': ['韓國研究', '朝鮮學', '東亞研究'],
  'psg-yanxiu': ['大學教材', '培訓手冊', '研修讀本'],
  'psg-keji': ['技術書', '科學與工程', '醫學'],
  'psg-shengtai': ['科普', '生態', '少兒讀物'],
  'psg-zonghe': ['文集', '專欄', '年度讀本'],
  'psg-ink-landscape': ['書畫', '傳統文化', '哲學'],
  'psg-huizhou': ['建築史', '地方文化', '徽學'],
  'psg-dunhuang': ['敦煌學', '藝術史', '文物研究'],
  'psg-maritime': ['海洋史', '航海', '國際貿易'],
  'psg-cosmic': ['天文', '科技', '科普'],
  'psg-urban': ['城市研究', '社會學', '公共治理'],
  'psg-creative-arts': ['藝術', '文創', '展覽圖錄'],
  'psg-natural-sciences': ['自然科學', '植物學', '圖譜'],
};

const zh = ['簡體中文', '繁體中文'];
const COLOR: Record<string, ColorMode> = { 黑白: 'mono', 雙色: 'duo', 彩色: 'color' };

export const TEMPLATE_META: Record<string, TemplateMeta> = Object.fromEntries(
  CATALOG.map((c) => {
    const s = SPECS[c.id]!;
    const art = openingOf(c.id)?.art;
    const meta: TemplateMeta = {
      version: 1,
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
