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
  qr: QrSettings;
  colophon: Colophon;
}

/** 封底 QR Code。 */
export interface QrSettings {
  show: boolean;
  url: string;
  caption: string;
}

/** 版權頁與 CIP 資料。書名、作者、ISBN、定價、開本與頁數取自書稿與分冊。 */
export interface Colophon {
  /** 出版地，例如「香港」「北京」 */
  place: string;
  /** 出版年月，例如「2026.1」 */
  date: string;
  /** 中圖分類號，例如 D601 */
  clc: string;
  /** 主題詞，每行一個，例如「发展战略—研究—中国」 */
  subjects: string[];
  /** CIP 數據核字，例如「（2026）第 012345 号」；留空則不顯示該行 */
  cipNumber: string;
  editor: string;
  designer: string;
  printer: string;
  /** 版權頁提到全景印務的那一行，旁邊放全景印務標誌 */
  mark: boolean;
  /** 開數，例如 16（16 開）；用來算印張 */
  sheetsPerSheet: number;
  wordCount: string;
  edition: string;
  printing: string;
  /** 版權聲明 */
  notice: string;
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

/** 內建底紋（以 SVG 產生，不需外部圖檔）。 */
export type TextureId = 'none' | 'paper' | 'linen' | 'grid' | 'dots' | 'hatch' | 'waves' | 'cloud' | 'kraft';

export type LogoTone = 'auto' | 'dark' | 'light';

/** 封面圖片的擺放方式。 */
export type ImagePlacement = 'front' | 'frontTop' | 'frontBottom' | 'spread';

export interface CoverImage {
  /** data URL（上傳時已壓縮） */
  src: string;
  width: number;
  height: number;
  /** 圖片下方四分之一的平均亮度（0–1），用來決定壓在上面的出版社標誌用深色或淺色版 */
  bottomLuma?: number;
}

/** 封面圖片與底紋。 */
export interface CoverArt {
  image: CoverImage | null;
  placement: ImagePlacement;
  /** 不透明度 0–100 */
  opacity: number;
  /** 圖片垂直對齊 0（上）–100（下） */
  focusY: number;
  texture: TextureId;
  textureStrength: number;
}

/** 套書書脊連圖：一張橫向長圖依各冊書脊寬度切開，並排時拼成完整畫面。 */
export type SpineArtSource = 'none' | 'image' | 'mountains' | 'waves' | 'gradient';
export interface SpineArt {
  source: SpineArtSource;
  image: CoverImage | null;
  opacity: number;
}

export type ChineseScript = 'sc' | 'tc';

export interface Style {
  template: string;
  watermark: WatermarkStyleId;
  wm: WatermarkSettings;
  volumeMark: VolumeMarkId;
  /** 出版社標誌與社名用深色版或淺色版；auto 依底色自動判斷 */
  logoTone: LogoTone;
  /** 封底左下角的 Panorama Scholarly Books 品牌標誌 */
  booksLogo: boolean;
  /** 封面中文字形：簡體書用簡體字形優先，繁體書用繁體（台灣）字形優先 */
  script: ChineseScript;
  /** 封底提到全景印務的那一行，前面放全景印務小標誌 */
  qjywMark: boolean;
  art: CoverArt;
  spineArt: SpineArt;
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
  /** 套書書脊連圖：本冊書脊在全部書脊中的起點與總寬（毫米） */
  spineOffset: number;
  spineTotal: number;
  content: Content;
  style: Style;
  spec: Spec;
  isbn: string;
  price: string;
  volumeLabel: string;
  volumeIndex: number;
  volumeCount: number;
}
