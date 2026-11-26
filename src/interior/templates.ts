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
};

export const INTERIOR_TEMPLATES: InteriorTemplate[] = [
  { id: 'classic', name: '學術經典', note: '宋體正文、黑體標題，章名置中，書眉細線，適合專著', accent: '#8a1c1c', defaults: { ...base } },
  { id: 'modern', name: '現代簡約', note: '大號阿拉伯章號靠左，色條標題，留白多', accent: '#1d4ed8', defaults: { ...base, chapterNumbering: 'arabic', folio: 'bottom-outer', marginOuter: 20, leading: 1.8 } },
  { id: 'literary', name: '文楷雅致', note: '霞鶩文楷正文，章首下沉，花飾分隔，適合人文隨筆', accent: '#6b4f2a', defaults: { ...base, bodyFont: 'kai', headFont: 'kai', fontSize: 11, leading: 1.9, marginTop: 26, marginBottom: 28, folio: 'bottom-center', runningHead: 'chapter' } },
  { id: 'guji', name: '古雅版心', note: '書眉粗細雙線、朱色章名、魚尾頁碼，適合古典文獻與史學', accent: '#b4232a', defaults: { ...base, headFont: 'serif', leading: 1.85, chapterNumbering: 'cn', folio: 'top-outer', marginTop: 26 } },
  { id: 'journal', name: '期刊雙欄', note: '雙欄排版、章名橫跨兩欄，字小行密，適合論文集與年鑑', accent: '#0f766e', defaults: { ...base, columns: 2, fontSize: 9, leading: 1.65, marginTop: 20, marginBottom: 20, marginInner: 18, marginOuter: 15, chapterRecto: false, chapterNumbering: 'arabic', runningHead: 'both', folio: 'bottom-outer' } },
  { id: 'textbook', name: '教材講義', note: '色塊章首、編號小標、圖表說明加色，適合教材與培訓手冊', accent: '#c2410c', defaults: { ...base, bodyFont: 'serif', fontSize: 10.5, leading: 1.8, headingNumbers: true, chapterNumbering: 'cn', marginOuter: 20 } },
  { id: 'western', name: '西文學術', note: 'Noto Serif 正文、Chapter 1 章號、小型大寫標題，適合英文或中英混排', accent: '#1f2937', defaults: { ...base, fontSize: 10.5, leading: 1.5, chapterNumbering: 'en', indent: true, folio: 'top-outer', runningHead: 'both' } },
  { id: 'airy', name: '疏朗大字', note: '12 點大字、寬行距與寬邊距，適合散文、通俗讀物與大字版', accent: '#334155', defaults: { ...base, fontSize: 12, leading: 2, marginTop: 26, marginBottom: 28, marginInner: 24, marginOuter: 22, folio: 'bottom-center', runningHead: 'chapter', chapterNumbering: 'cn' } },
];

export const DEFAULT_INTERIOR_TEMPLATE = 'classic';
export const interiorTemplate = (id: string) => INTERIOR_TEMPLATES.find((t) => t.id === id) ?? INTERIOR_TEMPLATES[0]!;
