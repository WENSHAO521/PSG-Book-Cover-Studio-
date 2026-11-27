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
  { id: 'classic', name: '經典學術', note: '宋體正文、黑體標題，章名置中，書眉細線，適合專著', accent: '#8a1c1c', defaults: { ...base } },
  { id: 'modern', name: '現代學術', note: '細黑體阿拉伯章號、章名靠左接通欄細線，只用黑與深藍，適合當代人文社科', accent: '#1d4ed8', defaults: { ...base, chapterNumbering: 'arabic', folio: 'bottom-outer', marginOuter: 20, leading: 1.8 } },
  { id: 'literary', name: '文楷雅致', note: '霞鶩文楷正文，章名沉到版心三分之一，書眉置中無線，適合人文隨筆', accent: '#6b4f2a', defaults: { ...base, bodyFont: 'kai', headFont: 'kai', fontSize: 11, leading: 1.9, marginTop: 26, marginBottom: 28, folio: 'bottom-center', runningHead: 'chapter', parenFont: 'serif' } },
  { id: 'guji', name: '古雅版心', note: '書眉粗細雙線、魚尾頁碼、宋體重字章名上下細線，適合古典文獻與史學', accent: '#b4232a', defaults: { ...base, headFont: 'serif', leading: 1.85, chapterNumbering: 'cn', folio: 'top-outer', marginTop: 26, parenScale: 0.9 } },
  { id: 'journal', name: '學術論文集', note: '雙欄排版、章名橫跨兩欄，字小行密，適合論文集與年鑑', accent: '#0f766e', defaults: { ...base, columns: 2, fontSize: 9, leading: 1.65, marginTop: 20, marginBottom: 20, marginInner: 18, marginOuter: 15, chapterRecto: false, chapterNumbering: 'arabic', runningHead: 'both', folio: 'bottom-outer', parenScale: 0.95 } },
  { id: 'textbook', name: '大學教材', note: '主色大章號與粗線、節號與圖表說明用主色、重點淡底，適合教材與培訓手冊', accent: '#c2410c', defaults: { ...base, bodyFont: 'serif', fontSize: 10.5, leading: 1.8, headingNumbers: true, chapterNumbering: 'cn', marginOuter: 20 } },
  { id: 'western', name: '西文學術', note: 'Noto Serif 正文、Chapter 1 章號、小型大寫標題，適合英文或中英混排', accent: '#1f2937', defaults: { ...base, fontSize: 10.5, leading: 1.5, chapterNumbering: 'en', indent: true, folio: 'top-outer', runningHead: 'both', parenFont: 'none', quotes: 'curly' } },
  { id: 'airy', name: '疏朗大字', note: '12 點大字、寬行距與寬邊距，適合散文、通俗讀物與大字版', accent: '#334155', defaults: { ...base, fontSize: 12, leading: 2, marginTop: 26, marginBottom: 28, marginInner: 24, marginOuter: 22, folio: 'bottom-center', runningHead: 'chapter', chapterNumbering: 'cn' } },
  { id: 'mono', name: '黑白極簡', note: '全黑體、無飾線，大章名靠左，適合設計、藝術與當代議題', accent: '#111111', defaults: { ...base, bodyFont: 'sans', headFont: 'sans', fontSize: 10, leading: 1.8, chapterNumbering: 'arabic', runningHead: 'chapter', folio: 'bottom-outer', marginOuter: 22 } },
  { id: 'report', name: '政策研究', note: '深藍章首色帶、1.1 小標編號、表頭加色，適合智庫報告與白皮書', accent: '#1e3a5f', defaults: { ...base, chapterNumbering: 'arabic', headingNumbers: true, chapterRecto: false, fontSize: 10.5, leading: 1.7 } },
  { id: 'magazine', name: '雜誌與文集', note: '雙欄、粗黑大標與欄目標籤，適合文集、專欄合集與年度讀本', accent: '#dc2626', defaults: { ...base, columns: 2, bodyFont: 'serif', fontSize: 9.5, leading: 1.7, marginTop: 20, marginBottom: 22, marginInner: 18, marginOuter: 16, chapterRecto: false, chapterNumbering: 'arabic', runningHead: 'chapter', folio: 'bottom-outer' } },
  { id: 'legal', name: '法律與制度', note: '章節置中、第一節／一、自動編號，緊湊行距，適合法規彙編與制度匯編', accent: '#374151', defaults: { ...base, headFont: 'serif', fontSize: 10, leading: 1.65, headingNumbers: true, chapterNumbering: 'cn', noteNumbering: 'chapter', folio: 'bottom-center', parenFont: 'kai', parenScale: 0.95 } },
  { id: 'annals', name: '史書典藏', note: '朱印章號、宋體重字章名、雙細線，正文只用墨色，適合史學、方志與文獻整理', accent: '#9f1239', defaults: { ...base, headFont: 'serif', fontSize: 10.5, leading: 1.85, marginTop: 24, folio: 'top-outer', parenScale: 0.9 } },
  { id: 'ink', name: '水墨楷韻', note: '楷體章名沉到版心三分之一、下鈐一枚小朱點，適合書畫、哲學與傳統文化', accent: '#3f3f46', defaults: { ...base, headFont: 'kai', fontSize: 10.5, leading: 1.9, marginTop: 24, marginBottom: 26, runningHead: 'chapter', folio: 'bottom-center' } },
  { id: 'scroll', name: '書卷框線', note: '版心上下細線框、頁碼「— 12 —」，適合文學經典與再版書', accent: '#78350f', defaults: { ...base, fontSize: 10.5, leading: 1.85, marginTop: 26, marginBottom: 28, folio: 'bottom-center', runningHead: 'both' } },
  { id: 'thesis', name: '學位論文', note: '12 點宋體、第 1 章與 1.1 編號、黑體置中標題，適合碩博論文出版', accent: '#111827', defaults: { ...base, fontSize: 12, leading: 1.6, marginTop: 25, marginBottom: 25, marginInner: 28, marginOuter: 20, chapterNumbering: 'arabic', headingNumbers: true, noteNumbering: 'page', folio: 'bottom-center', runningHead: 'both' } },
  { id: 'kids', name: '少兒與科普', note: '大字黑體、圓角色塊章號、寬行距，適合少兒與科普讀物', accent: '#16a34a', defaults: { ...base, bodyFont: 'sans', headFont: 'sans', fontSize: 13, leading: 2, marginTop: 24, marginBottom: 26, marginInner: 22, marginOuter: 20, chapterNumbering: 'arabic', runningHead: 'none', folio: 'bottom-center', parenFont: 'kai' } },
  { id: 'poetry', name: '詩集雅韻', note: '詩行置中、不縮排、寬天地，適合詩集、歌詞與短章', accent: '#57534e', defaults: { ...base, bodyFont: 'kai', headFont: 'kai', fontSize: 11, leading: 2, justify: false, indent: false, marginTop: 30, marginBottom: 32, marginInner: 26, marginOuter: 24, chapterNumbering: 'none', runningHead: 'none', folio: 'bottom-center', parenFont: 'serif' } },
  { id: 'tech', name: '科技手冊', note: '黑體正文、等寬編號、深色程式碼區塊，適合技術書、工具書與操作手冊', accent: '#0369a1', defaults: { ...base, bodyFont: 'sans', headFont: 'sans', fontSize: 9.5, leading: 1.75, headingNumbers: true, chapterNumbering: 'arabic', chapterRecto: false, folio: 'bottom-outer', parenFont: 'serif' } },
  { id: 'nordic', name: '北歐留白', note: '細字章名、青色圓點、大量留白，適合生活、設計與隨筆', accent: '#0d9488', defaults: { ...base, headFont: 'sans', fontSize: 10, leading: 1.95, marginTop: 28, marginBottom: 30, marginInner: 24, marginOuter: 26, chapterNumbering: 'arabic', runningHead: 'chapter', folio: 'bottom-outer' } },
  // ---- 新增 16 套（2026-11） ----
  { id: 'compact', name: '高密度學術專著', note: '9.5 點緊湊版心、細分小標編號、書眉頁碼同列，適合大篇幅專著、工具書與資料密集型研究', accent: '#334155', defaults: { ...base, fontSize: 9.5, leading: 1.62, marginTop: 18, marginBottom: 19, marginInner: 19, marginOuter: 14, chapterRecto: false, headingNumbers: true, chapterNumbering: 'cn', folio: 'top-outer', parenScale: 0.95 } },
  { id: 'interdisciplinary', name: '跨學科研究', note: '黑體標題、阿拉伯章號色塊、寬切口留給圖表與旁註，適合跨學科、人工智能與社會科學交叉著作', accent: '#0e7490', defaults: { ...base, fontSize: 10, leading: 1.7, marginTop: 20, marginBottom: 22, marginInner: 20, marginOuter: 26, chapterNumbering: 'arabic', headingNumbers: true, folio: 'bottom-outer', latinFont: 'match' } },
  { id: 'annotated', name: '注釋型學術專著', note: '腳註優先：注文 8.5 點、長注跨頁、注號每章連續，正文寬天地，適合大量腳註與文獻考證', accent: '#7c2d12', defaults: { ...base, fontSize: 10.5, leading: 1.78, marginTop: 22, marginBottom: 20, marginInner: 22, marginOuter: 18, noteNumbering: 'chapter', chapterNumbering: 'cn', folio: 'bottom-outer' } },
  { id: 'governance', name: '公共治理', note: '宋體標題、左側章號線、編章節三級編號，適合公共行政、公共管理與治理研究', accent: '#1e40af', defaults: { ...base, headFont: 'serif', fontSize: 10.5, leading: 1.72, chapterNumbering: 'cn', headingNumbers: true, runningHead: 'both', folio: 'bottom-outer' } },
  { id: 'economics', name: '經濟與管理', note: '黑體小標、1.1 編號、表格數字等寬對齊，適合經濟學、管理學與實證研究', accent: '#166534', defaults: { ...base, fontSize: 10, leading: 1.66, marginOuter: 17, chapterNumbering: 'arabic', headingNumbers: true, chapterRecto: false, folio: 'bottom-outer' } },
  { id: 'thinktank', name: '智庫與研究報告', note: '黑體正文、整寬章首色帶、引文排成重點摘要框，可選雙色，適合智庫報告、白皮書與政策評估', accent: '#9a3412', defaults: { ...base, bodyFont: 'sans', headFont: 'sans', fontSize: 10, leading: 1.72, marginTop: 20, marginBottom: 22, marginInner: 20, marginOuter: 20, chapterNumbering: 'arabic', headingNumbers: true, chapterRecto: false, runningHead: 'chapter', folio: 'bottom-outer', parenFont: 'none' } },
  { id: 'british', name: '英式經典學術', note: '傳統宋體與襯線西文、天頭窄地腳寬的經典比例、章號字距疏朗、書眉頁碼同列，取英國學術出版的排印原理', accent: '#1f2937', defaults: { ...base, headFont: 'serif', fontSize: 10.5, leading: 1.62, marginTop: 19, marginBottom: 29, marginInner: 19, marginOuter: 27, chapterNumbering: 'cn', runningHead: 'both', folio: 'top-outer', quotes: 'auto' } },
  { id: 'american', name: '美式研究學術', note: '大號阿拉伯章號靠左、黑體小標、頁碼置中，閱讀節奏明快，適合現代研究型著作與實證研究', accent: '#9f1239', defaults: { ...base, fontSize: 10.5, leading: 1.68, marginTop: 22, marginBottom: 24, marginInner: 22, marginOuter: 20, chapterNumbering: 'arabic', folio: 'bottom-center' } },
  { id: 'german', name: '德式理性排印', note: '2:3 理性版心、地腳最寬、標題一律靠左、只用細線，適合理論與哲學著作', accent: '#111827', defaults: { ...base, fontSize: 10, leading: 1.7, marginTop: 20, marginBottom: 32, marginInner: 18, marginOuter: 26, chapterNumbering: 'arabic', runningHead: 'chapter', folio: 'bottom-outer' } },
  { id: 'swiss', name: '瑞士網格', note: '全黑體、雙欄模組網格、超大粗章名靠左、數字為唯一裝飾，適合資料密集型出版物', accent: '#dc2626', defaults: { ...base, bodyFont: 'sans', headFont: 'sans', fontSize: 9.5, leading: 1.6, columns: 2, marginTop: 18, marginBottom: 22, marginInner: 18, marginOuter: 16, chapterNumbering: 'arabic', chapterRecto: false, runningHead: 'chapter', folio: 'bottom-outer', parenFont: 'none' } },
  { id: 'japanese', name: '日式精細組版', note: '宋體標題、節名佔三行縮三字、四周等距的文字網格、書眉極細，取日文書籍組版的節奏，適合日本與東亞研究', accent: '#b91c1c', defaults: { ...base, headFont: 'serif', fontSize: 10, leading: 1.75, marginTop: 22, marginBottom: 22, marginInner: 20, marginOuter: 20, chapterNumbering: 'cn', runningHead: 'chapter', folio: 'bottom-outer', quotes: 'corner' } },
  { id: 'critical', name: '文獻考據', note: '原文（引文區塊）楷體加框、校勘記與注釋每章連續編號、行距寬鬆，適合史料整理、古典文獻與文本研究', accent: '#78350f', defaults: { ...base, headFont: 'serif', fontSize: 10.5, leading: 1.85, marginTop: 24, marginInner: 22, marginOuter: 20, noteNumbering: 'chapter', chapterNumbering: 'cn', folio: 'top-outer', parenScale: 0.9 } },
  { id: 'science', name: '科學與工程', note: '黑體大章號、1.1 編號、等寬程式碼、圖表編號加色，適合數學、工程與實驗研究', accent: '#1d4ed8', defaults: { ...base, fontSize: 10, leading: 1.66, chapterNumbering: 'arabic', headingNumbers: true, chapterRecto: false, folio: 'bottom-outer', parenFont: 'none' } },
  { id: 'medical', name: '醫學與健康科學', note: '章首主色線、節名主色加細線、表頭加色、注號每章連續，適合醫學、臨床與公共衛生著作', accent: '#0f766e', defaults: { ...base, fontSize: 10, leading: 1.66, marginOuter: 18, chapterNumbering: 'arabic', headingNumbers: true, noteNumbering: 'chapter', chapterRecto: false, folio: 'bottom-outer' } },
  { id: 'v-classic', name: '直排經典', note: '直排宋體、右翻，章名大字直書，書眉直排在切口，適合文史哲專著與台港出版', accent: '#8a1c1c', defaults: { ...vbase } },
  { id: 'v-guji', name: '直排古籍', note: '四周雙邊版框、宋體重字章名、頁碼加六角括號，適合古籍點校、文言與方志', accent: '#a61b29', defaults: { ...vbase, fontSize: 11, leading: 1.9, marginTop: 26, marginBottom: 24, marginInner: 22, marginOuter: 22, runningHead: 'chapter', folio: 'bottom-center', chapterNumbering: 'cn', parenScale: 0.9 } },
  { id: 'v-literary', name: '直排文學', note: '霞鶩文楷正文、寬行距、章首留白，適合散文、小說與隨筆', accent: '#6b4f2a', defaults: { ...vbase, bodyFont: 'kai', headFont: 'kai', fontSize: 11, leading: 2, marginTop: 26, marginBottom: 24, runningHead: 'both', parenFont: 'serif' } },
  { id: 'v-poetry', name: '直排詩詞', note: '楷體大字、不縮排、詩行之間空一行，適合詩詞、對聯與短章', accent: '#57534e', defaults: { ...vbase, bodyFont: 'kai', headFont: 'kai', fontSize: 12, leading: 2.1, justify: false, indent: false, marginTop: 30, marginBottom: 28, marginInner: 24, marginOuter: 24, chapterNumbering: 'none', runningHead: 'none', folio: 'bottom-center', parenFont: 'serif' } },
  { id: 'v-academic', name: '直排學術專著', note: '直排宋體、小標編號、注號每章連續、書眉左書名右章名，適合直排的現代學術著作', accent: '#1f2937', defaults: { ...vbase, fontSize: 10.5, leading: 1.8, headingNumbers: true, noteNumbering: 'chapter', runningHead: 'both', folio: 'bottom-outer' } },
  { id: 'v-commentary', name: '直排經典注疏', note: '大字正文、引文區塊排成小一號的注疏、寬行距，適合經典原文與傳統注疏，可用 {{夾注:…}} 排雙行夾注', accent: '#7f1d1d', defaults: { ...vbase, fontSize: 12, leading: 2, marginTop: 26, marginBottom: 24, marginInner: 22, marginOuter: 24, runningHead: 'chapter', folio: 'bottom-center', chapterNumbering: 'cn', parenScale: 0.85 } },
];

export const DEFAULT_INTERIOR_TEMPLATE = 'classic';
export const interiorTemplate = (id: string) => INTERIOR_TEMPLATES.find((t) => t.id === id) ?? INTERIOR_TEMPLATES[0]!;
