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
  /** 改頁數、紙厚或裝訂預留時，自動把試算結果寫入書脊 */
  autoSpine: boolean;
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
  /** 紙色（版面底色） */
  paper: string;
  /** 書名第一行、欄目標題 */
  ink: string;
  /** 正文 */
  text: string;
  /** 書名第二行、書脊書名、飾線 */
  accent: string;
  /** 色塊、色帶 */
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
  intro: string[];
  values: ValueItem[];
  readers: string;
  publisherIntro: string;
  publisherUrl: string;
  publisherZh: string;
  publisherEn: string;
  headings: Headings;
}

/** 封面與書脊上的冊次標示樣式。 */
export type VolumeMarkId =
  | 'text' | 'seal' | 'stamp' | 'tag' | 'rules' | 'bracket'
  | 'numeral' | 'roman' | 'underline' | 'outline' | 'ribbon' | 'tab';

export type WatermarkPosition = 'auto' | 'left' | 'center' | 'bottom';

/** 封面書法水印：每個模板都能開關，並調整字體、位置、濃淡與大小。 */
export interface WatermarkSettings {
  show: boolean;
  position: WatermarkPosition;
  /** 濃淡，以字體預設濃度的百分比表示（25–300） */
  strength: number;
  /** 大小，以字體預設字號的百分比表示（50–160） */
  size: number;
}

export interface Style {
  template: string;
  watermark: WatermarkStyleId;
  wm: WatermarkSettings;
  volumeMark: VolumeMarkId;
  palette: Palette;
}

/** 分冊：各冊共用書稿文字與樣式，書號、定價與開本各自獨立。 */
export interface Volume {
  id: string;
  /** 例如「上册」「第一卷」，單冊時通常留空 */
  label: string;
  isbn: string;
  price: string;
  spec: Spec;
}

export interface Project {
  schema: 2;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  content: Content;
  style: Style;
  volumes: Volume[];
}

/** 某一冊實際要排版的全部資料。 */
export interface Book {
  content: Content;
  style: Style;
  spec: Spec;
  isbn: string;
  price: string;
  volumeLabel: string;
  volumeIndex: number;
  volumeCount: number;
}
