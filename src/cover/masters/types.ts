import type { SpineCreditsInput } from '../engine/spineCredits';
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
  /** 主要署名的姓名（署名引擎第一組，例如原著作者） */
  authors: string[];
  /** 主要署名的角色字樣（著、編著、主編…；西文為 Edited by 等，放在姓名前） */
  role: string;
  /** 主要署名的角色字樣在姓名前（西文署名 Edited by X） */
  roleFirst?: boolean;
  /** 次要署名（整理者、導讀、譯者……），每組一行；封面「隱藏次要貢獻者」時為空 */
  credits?: { names: string[]; role: string; roleFirst: boolean; text: string }[];
  /** 書脊署名（預設只有主要著作者；整理者等不擠入書脊） */
  spineAuthors?: string[];
  spineRole?: string;
  spineRoleFirst?: boolean;
  /** 書脊責任者署名（多組、多人排列）；沒有值時書脊沿用單組署名 */
  spineCredits?: SpineCreditsInput;
  /** 署名語言與文字方向：西文姓名不逐字直排、RTL 姓名不反排 */
  creditLang?: string;
  creditDir?: 'ltr' | 'rtl';
  /** 署名是西文（拉丁、西里爾等），直排時改為橫向旋轉而不是逐字母直排 */
  creditLatin?: boolean;
  /** 封面並列的第二語言署名（例如英文），一組一行 */
  credits2?: string[];
  /** 叢書名（出版資訊・書目；沒填為空字串）與本冊編號 */
  series: string;
  seriesNo: string;
  publisher: string;
  publisherEn: string;
  abstract: string[];
  /** 作者與貢獻者簡介（姓名依署名語言） */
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

/** 展開面幾何（毫米）。x 由展開面左裁切線起算（左翻為後勒口、右翻為前勒口），不含出血。 */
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
  /**
   * 右翻：書脊在封面右側，展開面由左到右是前勒口、封面、書脊、封底、後勒口。
   * 面板內容不鏡像；封面、勒口的外緣（出血側）與書槽側跟著對調。
   */
  rtl?: boolean;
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

export type SeriesId = 'brand' | 'pure' | 'serieskit' | 'oriental' | 'image' | 'geometric' | 'glyph' | 'literary' | 'classic' | 'academic' | 'deluxe';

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
  /** HTML 結構層（展開面座標，毫米，原點在左上裁切線）：無裝飾模式下保留 */
  htmlBase?(c: Ctx): ReactNode;
  /** HTML 裝飾層：無裝飾模式下隱藏 */
  htmlDeco?(c: Ctx): ReactNode;
  /**
   * 書脊底板（與文衡相同的乾淨書脊）：書名到出版社的文字區蓋上單一底色，母版圖像與紋樣不進文字區；
   * 底部一條色帶，有館藏圖的母版在色帶裡放主圖局部，否則用色帶色。
   * spineBg 預設 paper，spineBand 預設 accent。
   */
  spineBg?(c: Ctx): string;
  spineBand?(c: Ctx): string;
  /** 書法水印由母版自己排（文衡）；Flat 不另外畫 */
  ownWatermark?: boolean;
  /** 樣式表預設值（字體、字級、間距）；書稿的「字體與間距」覆寫在其上 */
  type?: Partial<import('../engine/coverType').CoverType>;
  /** 以版式引擎排版：吃樣式表，顯示「字體與間距」面板 */
  unified?: boolean;
  /** 版式 id（src/cover/layout/styles）；由版式引擎產生的母版才有 */
  layout?: string;
  front(c: Ctx): ReactNode;
  back?(c: Ctx): ReactNode;
  spine?(c: Ctx): ReactNode;
  flapF?(c: Ctx): ReactNode;
  flapB?(c: Ctx): ReactNode;
}
