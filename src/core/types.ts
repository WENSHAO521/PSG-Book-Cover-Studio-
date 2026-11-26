/** 裝幀方式：帶勒口的平裝或護封，或無勒口平裝。 */
export type Binding = 'flapped' | 'paperback';

/** 三種輸出：印刷版（含出血）、校樣版（含出血與裁切、折線、安全區標記）、電子版（淨尺寸）。 */
export type OutputMode = 'print' | 'proof' | 'digital';

export type WatermarkStyleId = 'longcang' | 'zhimang' | 'liujian' | 'wenkai' | 'serif' | 'none';

/** 所有長度單位都是毫米。 */
export interface Spec {
  trimWidth: number;
  trimHeight: number;
  spine: number;
  frontFlap: number;
  backFlap: number;
  bleed: number;
  binding: Binding;
  /** 頁數與紙張厚度只用於書脊試算，不直接影響版面。 */
  pages: number;
  paperThickness: number;
  bindingAllowance: number;
}

export interface Author {
  id: string;
  name: string;
  bio: string;
}

export interface ValueItem {
  id: string;
  title: string;
  text: string;
}

export interface Palette {
  /** 書名第一行、欄目標題 */
  ink: string;
  /** 書名第二行、書脊書名、飾線 */
  accent: string;
  /** 書脊底部色帶 */
  band: string;
  /** 定價 */
  price: string;
}

export interface Headings {
  authors: string;
  publisher: string;
  abstract: string;
  intro: string;
  values: string;
  readers: string;
}

export interface Content {
  pinyin: string;
  titleLine1: string;
  /** 第二行書名前的圓圈字，留空則不顯示圓圈 */
  titleConnector: string;
  titleLine2: string;
  subtitle: string;
  authors: Author[];
  authorRole: string;
  /** 書脊書名，留空則自動由兩行書名組成 */
  spineTitle: string;
  watermark: string;
  abstract: string[];
  keywords: string[];
  meta: string[];
  price: string;
  isbn: string;
  intro: string[];
  values: ValueItem[];
  readers: string;
  publisherIntro: string;
  publisherUrl: string;
  publisherZh: string;
  publisherEn: string;
  headings: Headings;
}

export interface Style {
  watermark: WatermarkStyleId;
  palette: Palette;
}

export interface Project {
  schema: 1;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  content: Content;
  spec: Spec;
  style: Style;
}

export interface ProjectSummary {
  id: string;
  name: string;
  title: string;
  authors: string;
  isbn: string;
  updatedAt: number;
}
