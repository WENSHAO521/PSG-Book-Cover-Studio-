/**
 * 正文模板的排印規格（毫米、點）：樣張庫與組版引擎共用的唯一來源。
 * 參考板 A–E 六款。
 */

export type FontRole = 'serif' | 'serif-light' | 'sans' | 'kai';

export interface MasterSpec {
  id: string;
  /** 成品尺寸 寬×高 mm */
  trim: [number, number];
  /** 天頭、地腳、訂口、切口 mm（奇偶頁鏡像） */
  m: { t: number; b: number; i: number; o: number };
  body: { font: FontRole; size: number; lead: number };
  head: FontRole;
  /** 欄：1 單欄；2 雙欄；side 正文＋切口旁註欄；aside 主欄＋案例側欄 */
  cols: 1 | 2 | 'side' | 'aside';
  /** 旁註／側欄寬 mm（cols 為 side / aside 時） */
  sideW?: number;
  gutter?: number;
  color: '黑白' | '雙色' | '彩色';
  accent: string;
  accent2?: string;
  ink: string;
  folio: 'bottom-outer' | 'bottom-center' | 'top-outer';
  rh: 'rule' | 'quiet' | 'grid' | 'none';
  toc: 'leaders' | 'grid' | 'quiet' | 'chart';
  book: string;
  chapter: { label: string; num: string; title: string; titleLines?: string[]; en?: string; abstract?: string; epigraph?: string };
  sections: [string, string, string];
  /** 設計決策紀錄：概念圖無法辨識之處依出版規則補充 */
  decisions: string[];
  /** 研究參照（排印原理，不複製） */
  refs: string[];
  /** 常規母版用的章首構圖參數（特色母版各自寫在 main.ts） */
  layout?: Layout;
  /** 側欄方塊標題（cols 為 aside 時） */
  asideTitle?: string;
  /** 專業圖文對頁左頁：chart 統計圖；art 插畫圖版（指定 ARTS 編號） */
  figure?: { kind: 'chart' } | { kind: 'art'; art: string; caption: string; h: number };
  /** 額外的 CSS class，用於標題、書眉等細部 */
  tone?: string;
}

export type LayoutKind = 'bottom-art' | 'band' | 'giant' | 'object' | 'split' | 'dark' | 'corner' | 'circle' | 'disc' | 'english' | 'top-art' | 'torii';
export interface Layout {
  kind: LayoutKind;
  /** 插畫編號（ARTS） */
  art?: string;
  /** 插畫高（mm），或色帶寬 */
  size?: number;
  /** 色帶內容：純色或插畫 */
  band?: 'solid' | 'art';
  /** 色帶內反白直書文字 */
  bandText?: string;
  /** 大數字樣式 */
  numFont?: 'serif' | 'sans' | 'light';
  /** 深色章首頁（滿版底色，文字反白） */
  dark?: boolean;
}

export const SPECS: Record<string, MasterSpec> = {
  'psg-sujian': {
    id: 'psg-sujian', trim: [155, 230], m: { t: 22, b: 33, i: 18, o: 27 },
    body: { font: 'serif', size: 10, lead: 18.5 }, head: 'serif', cols: 1, color: '雙色',
    accent: '#b0322a', ink: '#1e1d1b', folio: 'bottom-outer', rh: 'quiet', toc: 'quiet',
    book: '啟蒙與近代思想', chapter: { label: '第一章', num: '一', title: '思想的連續與斷裂' },
    sections: ['一　問題的提出', '思想史的方法', ''],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '參考板 A：只靠字、比例和一點顏色。切口 27、地腳 33 mm，大於訂口 18 mm，版心偏向訂口與天頭（岩波文庫、Harvard 專著的經典比例）。',
      '書眉居中、無線、疏排；章首正文下沉約三分之一頁，章號小字朱色、章名大字墨色，分兩級。',
      '全書唯一的顏色是一點朱紅：章號、注號與章首短線，去色後仍成立。',
    ],
    refs: ['岩波文庫的居中小書名與大留白', 'Belknap Press / Harvard UP 學術專著的寬切口版心'],
  },
  'psg-plain': {
    id: 'psg-plain', trim: [152, 229], m: { t: 20, b: 30, i: 18, o: 25 },
    body: { font: 'serif', size: 10.5, lead: 15.5 }, head: 'serif', cols: 1, color: '雙色',
    accent: '#8c2a22', ink: '#1c1b19', folio: 'bottom-outer', rh: 'quiet', toc: 'quiet', tone: 'latin',
    book: 'The Society of the Spectacle', chapter: { label: 'Chapter', num: '1', title: 'Separation Perfected', en: 'Chapter One' },
    sections: ['The Image and the Real', 'Appearance', ''],
    layout: { kind: 'english' },
    decisions: [
      '參考板 A 的英文版：6×9 英寸（152×229 mm），切口與地腳大於訂口。',
      '書眉小型大寫、疏排；章號「Chapter One」斜體朱色，章名大號正體；頁碼舊式數字。',
    ],
    refs: ['Zone Books、Harvard UP 的純字排英文學術書', 'Bringhurst《The Elements of Typographic Style》的頁面比例'],
  },
  'psg-congshu': {
    id: 'psg-congshu', trim: [170, 240], m: { t: 22, b: 25, i: 23, o: 21 },
    body: { font: 'serif', size: 10.5, lead: 18 }, head: 'serif', cols: 1, color: '雙色',
    accent: '#2e5e3e', ink: '#1d211e', folio: 'top-outer', rh: 'rule', toc: 'leaders',
    book: '漢譯學術名著', chapter: { label: '第一章', num: '一', title: '國家的起源' },
    sections: ['第一節　自然狀態', '一、問題', '（一）文本'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '參考板 B：一套顏色規則管整個書系。書系色（預設 Loeb 希臘綠，可在配色改）只落在書口色標、章號、編號與注號。',
      '整個書系同一版心、同一頁眉、同一注釋格式：頁碼與書眉同列頁頂（Loeb 古典叢書做法），頁下注以細線分隔。',
      '章首頁書口一條書系色標，位置固定，整排上架時對齊。',
    ],
    refs: ['Loeb Classical Library 的固定版心與頁頂頁碼', '商務印書館漢譯世界學術名著叢書的分科色碼'],
  },
  'psg-guya': {
    id: 'psg-guya', trim: [148, 210], m: { t: 20, b: 18, i: 18, o: 18 },
    body: { font: 'serif', size: 10.5, lead: 21 }, head: 'kai', cols: 1, color: '雙色',
    accent: '#b23a2a', ink: '#1f1d1a', folio: 'bottom-outer', rh: 'rule', toc: 'leaders',
    book: '隋唐制度淵源略論稿', chapter: { label: '第一章', num: '一', title: '禮儀' },
    sections: ['第一節　敘論', '一、問題', '（一）文本'],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '參考板 C：預設由右至左直排，32 開（148×210）。書眉移到書口外側直排，章名在上方留白中，朱色雙細線為記。',
      '章名用楷體如題簽；正文宋體；注號朱色。仿 1937 年《清華學報》與中華書局直排學術書。',
      '也可改橫排：橫排時章名居中、朱色雙直線在章名兩側。',
    ],
    refs: ['《清華學報》1937 年直排學術論文的版面', '中華書局、上海古籍出版社直排整理本'],
  },
  'psg-tuban': {
    id: 'psg-tuban', trim: [185, 260], m: { t: 22, b: 26, i: 22, o: 20 },
    body: { font: 'serif', size: 10.5, lead: 18.5 }, head: 'serif', cols: 1, color: '彩色',
    accent: '#3d5866', ink: '#1b1d1e', folio: 'bottom-outer', rh: 'quiet', toc: 'quiet',
    book: '海港與城市', chapter: { label: '第一章', num: '一', title: '港口的形成' },
    sections: ['第一節　海圖與航線', '一、口岸', ''],
    layout: { kind: 'top-art', art: 'D06-tuban-plate', size: 0 },
    decisions: [
      '參考板 D：一張好圖就是論點。章首上半頁一幅公版名畫（大都會博物館 CC0），章名落在下方空白，不疊框不加底。',
      '圖可換成自己的圖、可關閉；關閉後章名仍落在同一位置。',
      '正文單欄；圖說小字黑體，圖版可跨頁。',
    ],
    refs: ['みすず書房的窗口構圖與小書名', '香港中文大學出版社以時代圖像滿版的歷史書'],
  },
  'psg-pangzhu': {
    id: 'psg-pangzhu', trim: [185, 260], m: { t: 20, b: 24, i: 18, o: 14 },
    body: { font: 'serif', size: 10, lead: 17 }, head: 'sans', cols: 'side', sideW: 44, gutter: 6, color: '雙色',
    accent: '#d9542b', accent2: '#2b2b2b', ink: '#151515', folio: 'top-outer', rh: 'grid', toc: 'grid',
    book: '南方的想像', chapter: { label: '第一章', num: '1', title: '城市與邊界' },
    sections: ['1.1　問題', '1.1.1　範圍', ''],
    layout: { kind: 'giant', size: 0 },
    decisions: [
      '參考板 E：網格＋寬側注。版心靠訂口，切口留 44 mm 側欄放注釋、圖說；有注時自動排成旁註。',
      '標題用黑體粗體；章首一個巨大的章號與橙色方塊，顏色取自配色。',
      '書眉與頁碼在頁頂側欄。',
    ],
    refs: ['MIT Press、Yale UP 設計類圖書的側注版式', 'Open Book Publishers 的旁註與網格'],
  },
};
