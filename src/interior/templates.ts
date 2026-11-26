import type { InteriorLayout } from '../core/types';

/** 內文版式模板：外觀由 interior.css 的 .tpl-<id> 決定，數值設定是套用模板時的預設值，之後可逐項調整。 */
export interface InteriorTemplate {
  id: string;
  name: string;
  note: string;
  /** 強調色（章號、飾線） */
  accent: string;
  defaults: Omit<InteriorLayout, 'template' | 'script'>;
}

const base: InteriorTemplate['defaults'] = {
  bodyFont: 'serif',
  headFont: 'sans',
  fontSize: 10.5,
  leading: 1.75,
  marginTop: 22,
  marginBottom: 24,
  marginInner: 22,
  marginOuter: 18,
  columns: 1,
  chapterRecto: true,
  chapterNumbering: 'cn',
  headingNumbers: false,
  noteNumbering: 'page',
  runningHead: 'both',
  folio: 'bottom-outer',
  justify: true,
  indent: true,
  floatFigures: true,
  direction: 'horizontal',
  punct: true,
  quotes: 'auto',
  autospace: true,
  latinFont: 'match',
  parenFont: 'kai',
  parenScale: 1,
};

/** 直排模板的共同預設：宋體、書眉在切口、正文從奇數頁（左頁）起。 */
const vbase: InteriorTemplate['defaults'] = { ...base, direction: 'vertical', headFont: 'serif', leading: 1.8, marginTop: 24, marginBottom: 22, marginInner: 20, marginOuter: 22, runningHead: 'chapter', folio: 'bottom-outer' };

export const INTERIOR_TEMPLATES: InteriorTemplate[] = [
  { id: 'classic', name: '學術經典', note: '宋體正文、黑體標題，章名置中，書眉細線，適合專著', accent: '#8a1c1c', defaults: { ...base } },
  { id: 'modern', name: '現代簡約', note: '大號阿拉伯章號靠左，色條標題，留白多', accent: '#1d4ed8', defaults: { ...base, chapterNumbering: 'arabic', folio: 'bottom-outer', marginOuter: 20, leading: 1.8 } },
  { id: 'literary', name: '文楷雅致', note: '霞鶩文楷正文，章首下沉，花飾分隔，適合人文隨筆', accent: '#6b4f2a', defaults: { ...base, bodyFont: 'kai', headFont: 'kai', fontSize: 11, leading: 1.9, marginTop: 26, marginBottom: 28, folio: 'bottom-center', runningHead: 'chapter', parenFont: 'serif' } },
  { id: 'guji', name: '古雅版心', note: '書眉粗細雙線、朱色章名、魚尾頁碼，適合古典文獻與史學', accent: '#b4232a', defaults: { ...base, headFont: 'serif', leading: 1.85, chapterNumbering: 'cn', folio: 'top-outer', marginTop: 26, parenScale: 0.9 } },
  { id: 'journal', name: '期刊雙欄', note: '雙欄排版、章名橫跨兩欄，字小行密，適合論文集與年鑑', accent: '#0f766e', defaults: { ...base, columns: 2, fontSize: 9, leading: 1.65, marginTop: 20, marginBottom: 20, marginInner: 18, marginOuter: 15, chapterRecto: false, chapterNumbering: 'arabic', runningHead: 'both', folio: 'bottom-outer', parenScale: 0.95 } },
  { id: 'textbook', name: '教材講義', note: '色塊章首、編號小標、圖表說明加色，適合教材與培訓手冊', accent: '#c2410c', defaults: { ...base, bodyFont: 'serif', fontSize: 10.5, leading: 1.8, headingNumbers: true, chapterNumbering: 'cn', marginOuter: 20 } },
  { id: 'western', name: '西文學術', note: 'Noto Serif 正文、Chapter 1 章號、小型大寫標題，適合英文或中英混排', accent: '#1f2937', defaults: { ...base, fontSize: 10.5, leading: 1.5, chapterNumbering: 'en', indent: true, folio: 'top-outer', runningHead: 'both', parenFont: 'none', quotes: 'curly' } },
  { id: 'airy', name: '疏朗大字', note: '12 點大字、寬行距與寬邊距，適合散文、通俗讀物與大字版', accent: '#334155', defaults: { ...base, fontSize: 12, leading: 2, marginTop: 26, marginBottom: 28, marginInner: 24, marginOuter: 22, folio: 'bottom-center', runningHead: 'chapter', chapterNumbering: 'cn' } },
  { id: 'mono', name: '黑白極簡', note: '全黑體、無飾線，大章名靠左，適合設計、藝術與當代議題', accent: '#111111', defaults: { ...base, bodyFont: 'sans', headFont: 'sans', fontSize: 10, leading: 1.8, chapterNumbering: 'arabic', runningHead: 'chapter', folio: 'bottom-outer', marginOuter: 22 } },
  { id: 'report', name: '政策報告', note: '深藍章首色帶、1.1 小標編號、表頭加色，適合智庫報告與白皮書', accent: '#1e3a5f', defaults: { ...base, chapterNumbering: 'arabic', headingNumbers: true, chapterRecto: false, fontSize: 10.5, leading: 1.7 } },
  { id: 'magazine', name: '雜誌專欄', note: '雙欄、粗黑大標與欄目標籤，適合文集、專欄合集與年度讀本', accent: '#dc2626', defaults: { ...base, columns: 2, bodyFont: 'serif', fontSize: 9.5, leading: 1.7, marginTop: 20, marginBottom: 22, marginInner: 18, marginOuter: 16, chapterRecto: false, chapterNumbering: 'arabic', runningHead: 'chapter', folio: 'bottom-outer' } },
  { id: 'legal', name: '法規條文', note: '章節置中、第一節／一、自動編號，緊湊行距，適合法規彙編與制度匯編', accent: '#374151', defaults: { ...base, headFont: 'serif', fontSize: 10, leading: 1.65, headingNumbers: true, chapterNumbering: 'cn', noteNumbering: 'chapter', folio: 'bottom-center', parenFont: 'kai', parenScale: 0.95 } },
  { id: 'annals', name: '史書典藏', note: '方印章號、雙框章名、朱墨兩色，適合史學、方志與文獻整理', accent: '#9f1239', defaults: { ...base, headFont: 'serif', fontSize: 10.5, leading: 1.85, marginTop: 24, folio: 'top-outer', parenScale: 0.9 } },
  { id: 'ink', name: '水墨楷韻', note: '楷體標題、淡墨暈染章首，適合書畫、哲學與傳統文化', accent: '#3f3f46', defaults: { ...base, headFont: 'kai', fontSize: 10.5, leading: 1.9, marginTop: 24, marginBottom: 26, runningHead: 'chapter', folio: 'bottom-center' } },
  { id: 'scroll', name: '書卷框線', note: '版心上下細線框、頁碼「— 12 —」，適合文學經典與再版書', accent: '#78350f', defaults: { ...base, fontSize: 10.5, leading: 1.85, marginTop: 26, marginBottom: 28, folio: 'bottom-center', runningHead: 'both' } },
  { id: 'thesis', name: '學位論文', note: '12 點宋體、第 1 章與 1.1 編號、黑體置中標題，適合碩博論文出版', accent: '#111827', defaults: { ...base, fontSize: 12, leading: 1.6, marginTop: 25, marginBottom: 25, marginInner: 28, marginOuter: 20, chapterNumbering: 'arabic', headingNumbers: true, noteNumbering: 'page', folio: 'bottom-center', runningHead: 'both' } },
  { id: 'kids', name: '童趣圓潤', note: '大字黑體、圓角色塊章號、寬行距，適合少兒與科普讀物', accent: '#16a34a', defaults: { ...base, bodyFont: 'sans', headFont: 'sans', fontSize: 13, leading: 2, marginTop: 24, marginBottom: 26, marginInner: 22, marginOuter: 20, chapterNumbering: 'arabic', runningHead: 'none', folio: 'bottom-center', parenFont: 'kai' } },
  { id: 'poetry', name: '詩集置中', note: '詩行置中、不縮排、寬天地，適合詩集、歌詞與短章', accent: '#57534e', defaults: { ...base, bodyFont: 'kai', headFont: 'kai', fontSize: 11, leading: 2, justify: false, indent: false, marginTop: 30, marginBottom: 32, marginInner: 26, marginOuter: 24, chapterNumbering: 'none', runningHead: 'none', folio: 'bottom-center', parenFont: 'serif' } },
  { id: 'tech', name: '科技手冊', note: '黑體正文、等寬編號、深色程式碼區塊，適合技術書、工具書與操作手冊', accent: '#0369a1', defaults: { ...base, bodyFont: 'sans', headFont: 'sans', fontSize: 9.5, leading: 1.75, headingNumbers: true, chapterNumbering: 'arabic', chapterRecto: false, folio: 'bottom-outer', parenFont: 'serif' } },
  { id: 'nordic', name: '北歐留白', note: '細字章名、青色圓點、大量留白，適合生活、設計與隨筆', accent: '#0d9488', defaults: { ...base, headFont: 'sans', fontSize: 10, leading: 1.95, marginTop: 28, marginBottom: 30, marginInner: 24, marginOuter: 26, chapterNumbering: 'arabic', runningHead: 'chapter', folio: 'bottom-outer' } },
  { id: 'v-classic', name: '直排經典', note: '直排宋體、右翻，章名大字直書，書眉直排在切口，適合文史哲專著與台港出版', accent: '#8a1c1c', defaults: { ...vbase } },
  { id: 'v-guji', name: '直排古籍', note: '四周雙邊版框、朱色章名、頁碼加六角括號，適合古籍點校、文言與方志', accent: '#a61b29', defaults: { ...vbase, fontSize: 11, leading: 1.9, marginTop: 26, marginBottom: 24, marginInner: 22, marginOuter: 22, runningHead: 'chapter', folio: 'bottom-center', chapterNumbering: 'cn', parenScale: 0.9 } },
  { id: 'v-literary', name: '直排文學', note: '霞鶩文楷正文、寬行距、章首留白，適合散文、小說與隨筆', accent: '#6b4f2a', defaults: { ...vbase, bodyFont: 'kai', headFont: 'kai', fontSize: 11, leading: 2, marginTop: 26, marginBottom: 24, runningHead: 'both', parenFont: 'serif' } },
  { id: 'v-poetry', name: '直排詩詞', note: '楷體大字、不縮排、詩行之間空一行，適合詩詞、對聯與短章', accent: '#57534e', defaults: { ...vbase, bodyFont: 'kai', headFont: 'kai', fontSize: 12, leading: 2.1, justify: false, indent: false, marginTop: 30, marginBottom: 28, marginInner: 24, marginOuter: 24, chapterNumbering: 'none', runningHead: 'none', folio: 'bottom-center', parenFont: 'serif' } },
];

export const DEFAULT_INTERIOR_TEMPLATE = 'classic';
export const interiorTemplate = (id: string) => INTERIOR_TEMPLATES.find((t) => t.id === id) ?? INTERIOR_TEMPLATES[0]!;
