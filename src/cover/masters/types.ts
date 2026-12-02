import type { ReactNode } from 'react';
import type { Book } from '../../core/types';

/** 母版排版用的書稿文字；正式書稿由 src/cover/engine/text.ts 的 coverTextFromBook 轉換，欄位與文衡（Jacket）一一對應。 */
export interface CoverText {
  /** 完整主書名（第一行＋連接字＋第二行），書名欄自動縮字用 */
  title: string;
  /** 主書名第一行、連接字、第二行（書稿 titleLine1／titleConnector／titleLine2） */
  title1: string;
  connector: string;
  title2: string;
  /** 書脊書名；省略時用 title（書稿可另填較短的書脊書名） */
  spineTitle?: string;
  subtitle: string;
  /** 書名拼音或外文書名（書稿 pinyin，可多行） */
  titleEn: string;
  authors: string[];
  /** 署名方式（著、編著、主編…） */
  role: string;
  /** 書稿目前沒有叢書名欄位，正式封面一律為空字串 */
  series: string;
  publisher: string;
  publisherEn: string;
  abstract: string[];
  bios: { name: string; bio: string }[];
  quote: string;
  isbn: string;
  /** 帶連字號的書號，印在條碼上方 */
  isbnLabel: string;
  price: string;
  /**
   * 封底實際要印的條碼與定價（多卷本可印本冊、全套或兩者，依書稿的全套設定）；
   * 省略時印 isbn 與 price。
   */
  codes?: { isbn: string; isbnLabel: string; tag?: string }[];
  prices?: string[];
  /** 冊次名稱（書稿分冊名，例如「上册」）；省略時用「卷一」等預設 */
  volLabel?: string;
  /** 年代時間軸等可選欄位 */
  years: string[];
  /** 書法水印文字 */
  watermark: string;
  keywords: string[];
  /** 出版發行、裝幀設計、上架建議等資訊行 */
  meta: string[];
  /** 固定小標，取自書稿（依書稿繁簡） */
  heads: { abstract: string; authors: string; publisher: string; intro: string; values: string; readers: string };
  /** 前勒口：著作簡介、研究價值、讀者對象 */
  intro: string[];
  values: { title: string; text: string }[];
  readers: string;
  /** 後勒口：出版機構介紹與官方網站 */
  publisherIntro: string;
  publisherUrl: string;
  /** QR Code（書稿開啟且有網址時） */
  qr?: { url: string; caption: string };
  /** 簡體書稿（固定字樣與圖片署名依此換字形） */
  sc: boolean;
}

export type Part = 'flapped' | 'paperback' | 'case' | 'jacket';

/** 展開面幾何（毫米）。x 由後勒口左裁切線起算，不含出血。 */
export interface Geo {
  W: number;
  H: number;
  S: number;
  /** 後勒口寬 */
  F: number;
  /** 前勒口寬（正式書稿前後勒口可以不同） */
  Ff: number;
  /** 出血；精裝書殼為包邊寬 */
  b: number;
  total: number;
  x: { bf: number; back: number; spine: number; front: number; ff: number };
  part: Part;
  /** 精裝書殼的書槽寬（只在 case 有值） */
  hinge?: number;
}

export interface Pal {
  paper: string;
  ink: string;
  accent: string;
  /** 次要色（第二色域、細線） */
  mute: string;
}

export interface Ctx {
  g: Geo;
  t: CoverText;
  p: Pal;
  /** 關閉圖像與裝飾，只留結構 */
  noArt: boolean;
  /** 冊次（0 起算）與總冊數 */
  vol: number;
  vols: number;
  /** 圖像 id 前綴，避免同頁多份樣張的 SVG id 衝突 */
  uid: string;
  /** 完整書稿（正式渲染時才有）；需要書稿全部欄位的母版（文衡）從這裡取 */
  book?: Book;
  /** 逐元素調整（正式編輯器；樣張庫為空） */
  edits?: import('../engine/edits').ElemEdits;
  /** 母版圖像的署名行（依書稿繁簡，由 credits.ts 產生） */
  credits?: string[];
  /** 驗收用：顯示母版預設隱藏的元素 */
  showAll?: boolean;
  /** 樣式表（母版預設＋書稿覆寫） */
  ty: import('../engine/coverType').CoverType;
}

export type SeriesId = 'brand' | 'scholarly' | 'governance' | 'history' | 'philosophy' | 'global' | 'science' | 'arts' | 'unified' | 'pure' | 'serieskit' | 'oriental' | 'image' | 'geometric';

export interface MasterDef {
  id: string;
  no: number;
  zh: string;
  en: string;
  series: SeriesId;
  pal: Pal;
  /** 參考案例編號（docs/cover-masters/references/cases.md） */
  refs: string[];
  /** 使用的外部素材 id（館藏作品 met-*、資料圖形 data-*），署名由 credits.ts 產生 */
  art?: string[];
  /** 書法水印在封面上的預設位置（毫米，相對封面；書稿水印位置為「自動」時使用） */
  wm?(c: Ctx): { x: number; y: number; w: number; h: number; v: boolean };
  /** 結構層（色域、框線、網格）：無裝飾模式下保留 */
  base?(c: Ctx): ReactNode;
  /** 圖像與裝飾層：無裝飾模式下隱藏 */
  deco?(c: Ctx): ReactNode;
  /** HTML 結構層（展開面座標，毫米，原點在左上裁切線）：無裝飾模式下保留 */
  htmlBase?(c: Ctx): ReactNode;
  /** HTML 裝飾層：無裝飾模式下隱藏 */
  htmlDeco?(c: Ctx): ReactNode;
  /**
   * 整張展開面由 htmlBase 一層畫完（文衡沿用原有版面結構與樣式）。
   * 此時五個面板只留空框，供安全區檢查量測。
   */
  whole?: boolean;
  /**
   * 書脊底板（與文衡相同的乾淨書脊）：書名到出版社的文字區蓋上單一底色，母版圖像與紋樣不進文字區；
   * 底部一條色帶，有館藏圖的母版在色帶裡放主圖局部，否則用色帶色。
   * spineBg 預設 paper，spineBand 預設 accent；spineCap 為底板上緣（保留書脊頂端徽記），預設從出血外開始。
   */
  spineBg?(c: Ctx): string;
  spineBand?(c: Ctx): string;
  spineCap?(c: Ctx): number;
  /** 樣式表預設值（字體、字級、間距）；書稿的「字體與間距」覆寫在其上 */
  type?: Partial<import('../engine/coverType').CoverType>;
  /** 以統一骨架（unified.tsx）排版：吃樣式表，顯示「字體與間距」面板 */
  unified?: boolean;
  /** 版式 id（src/cover/layout/styles）；由版式引擎產生的母版才有 */
  layout?: string;
  front(c: Ctx): ReactNode;
  back?(c: Ctx): ReactNode;
  spine?(c: Ctx): ReactNode;
  flapF?(c: Ctx): ReactNode;
  flapB?(c: Ctx): ReactNode;
}
