import type { ReactNode } from 'react';
import type { Book } from '../../core/types';

/** 母版排版用的書稿文字；正式書稿由 src/cover/engine/text.ts 的 coverTextFromBook 轉換。 */
export interface CoverText {
  title: string;
  /** 書脊書名；省略時用 title（書稿可另填較短的書脊書名） */
  spineTitle?: string;
  subtitle: string;
  titleEn: string;
  authors: string[];
  role: string;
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
   * 省略時印 isbn 與 price（樣張庫）。
   */
  codes?: { isbn: string; isbnLabel: string; tag?: string }[];
  prices?: string[];
  /** 冊次名稱（書稿分冊名，例如「上册」）；省略時用「卷一」等預設 */
  volLabel?: string;
  /** 年代時間軸等可選欄位 */
  years: string[];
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
  /** 正式編輯器的逐元素調整（有值時元素可個別選取與調整） */
  edits?: import('../engine/edits').ElemEdits;
}

export type SeriesId = 'brand' | 'scholarly' | 'governance' | 'history' | 'philosophy' | 'global' | 'science' | 'arts';

export interface MasterDef {
  id: string;
  no: number;
  zh: string;
  en: string;
  series: SeriesId;
  pal: Pal;
  /** 參考案例編號（docs/cover-masters/references/cases.md） */
  refs: string[];
  /** 使用的館藏作品 id */
  art?: string[];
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
  front(c: Ctx): ReactNode;
  back?(c: Ctx): ReactNode;
  spine?(c: Ctx): ReactNode;
  flapF?(c: Ctx): ReactNode;
  flapB?(c: Ctx): ReactNode;
}
