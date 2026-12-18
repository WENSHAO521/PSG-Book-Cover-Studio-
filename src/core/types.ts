/** 裝幀方式：帶勒口的平裝或護封，或無勒口平裝。 */
export type Binding = 'flapped' | 'paperback';

/** 三種輸出：印刷版（含出血）、校樣版（含出血與裁切、折線、安全區標記）、電子版（淨尺寸）。 */
export type OutputMode = 'print' | 'proof' | 'digital';

export type WatermarkStyleId = 'longcang' | 'zhimang' | 'liujian' | 'wenkai' | 'serif' | 'none';

/** 所有長度單位都是毫米。 */
export interface Spec {
  trimWidth: number;
  trimHeight: number;
  /** 明確選取的開本 ID（選填；舊書稿以尺寸識別）。寬高仍為輸出依據。 */
  trimPresetId?: string;
  spine: number;
  frontFlap: number;
  backFlap: number;
  bleed: number;
  binding: Binding;
  /**
   * 翻頁方向：看封面時書脊在哪一邊。left（預設）為橫排左翻，展開面由左至右是後勒口、封底、書脊、封面、前勒口；
   * right 為右翻（直排書、古籍），書脊在封面右側，展開面順序整個反過來：前勒口、封面、書脊、封底、後勒口。
   */
  bindingSide?: 'left' | 'right';
  /** 頁數與紙張厚度只用於書脊試算，不直接影響版面。 */
  pages: number;
  paperThickness: number;
  /** 選用的內文紙種代號（papers.ts）；手動填紙厚時為 'custom'；沒有時（舊書稿）依紙厚對應 */
  paper?: string;
  bindingAllowance: number;
  /** 改頁數、紙厚或裝訂預留時，自動把試算結果寫入書脊 */
  autoSpine: boolean;
  /** 頁數是手動填的：不再跟著正文排版自動同步（沒有這個欄位時，排版完成後自動寫入） */
  pagesManual?: boolean;
  /** 精裝書殼；沒有或未啟用時為平裝 */
  hardcover?: Hardcover;
  /** 只出現在精裝書殼的排版開本裡：書槽寬與灰板厚，畫校樣標記用 */
  caseHinge?: number;
  caseBoard?: number;
}

/** 精裝書殼參數（毫米）。 */
export interface Hardcover {
  enabled: boolean;
  /** 灰板厚 */
  board: number;
  /** 飄口：書殼比書芯多出的寬度（上、下、切口） */
  square: number;
  /** 書槽寬 */
  hinge: number;
  /** 包邊：封面材料折到灰板背面的寬度 */
  wrap: number;
  /** 灰板離書脊的退讓（書芯寬減去的量） */
  setback: number;
  shape: 'square' | 'round';
  /** 圓脊時書脊板另加的寬度 */
  roundExtra: number;
}

/** 舊版作者（只有姓名與簡介）已升級為貢獻者；保留型別名稱給舊程式相容讀取。 */
export type Author = import('./contributors').Contributor;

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
  /** 作者與貢獻者（唯一的署名資料來源；舊版 authors＋authorRole 讀檔時遷移到這裡） */
  contributors: import('./contributors').Contributor[];
  /** 署名版面設定（語言、合併方式、自訂署名） */
  credits?: import('./contributors').CreditSettings;
  /** 原著及版本歷史（選填） */
  original?: import('./rights').OriginalWork;
  /** 書脊書名，留空則自動由兩行書名組成 */
  spineTitle: string;
  /** 叢書名與本冊在叢書中的編號（選填）：封面 B 系列色塊、正文叢書扉頁、版權頁 CIP 共用 */
  seriesName?: string;
  seriesNo?: string;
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

export type { ColophonTemplate, PublishingJurisdiction } from './publishingRules';

export type PublicationLanguage = import('./languages').LanguageTag;
export type CatalogMode = 'publisher' | 'official' | 'custom' | 'none';

export interface CatalogSettings {
  confirmed?: boolean;
  mode: CatalogMode;
  text: string;
  customText: string;
  customTitle: string;
  agency: string;
  source: string;
}

/** reserved 標準保留權利、cc 整書 CC 授權、custom 自訂聲明、records 依權利紀錄（原著與新增內容分別聲明） */
export type LicenseMode = 'reserved' | 'cc' | 'custom' | 'records';
export type CreativeCommons = 'BY' | 'BY-SA' | 'BY-ND' | 'BY-NC' | 'BY-NC-SA' | 'BY-NC-ND' | 'CC0';

export interface CopyrightSettings {
  /** 可分範圍管理的權利紀錄（mode 為 records 時產生版權聲明） */
  records?: import('./rights').RightsRecord[];
  /** 出版物類型（公有領域原著重刊、校勘整理本……） */
  publicationType?: import('./rights').PublicationType;
  supplemental?: import('./publishingRules').SupplementalRight[];
  workConfirmed?: boolean;
  editionConfirmed?: boolean;
  licenseConfirmed?: boolean;
  mode: LicenseMode;
  workYear: string;
  workHolder: string;
  editionYear: string;
  editionHolder: string;
  editionUsesPublisher: boolean;
  /** Explicit confirmation that the same edition rights apply to the fixed-layout PDF. Never inferred from print rights. */
  editionPdfConfirmed?: boolean;
  /** 舊版權利欄位已停用（原值保留，不產生聲明、不參與檢查） */
  legacyDisabled?: boolean;
  /** 舊版權利欄位清除或遷移前的備份，可恢復 */
  legacyBackup?: import('./legacyRights').LegacyRightsBackup;
  publisher: string;
  url: string;
  cc: CreativeCommons;
}

export interface ColophonLayout {
  /** Professional master; old projects without this setting migrate to CP01. */
  master?: import('./colophonMasters').ColophonMasterId;
  /** Undefined on older projects means smart; never changes publication data. */
  alignment?: import('./colophonAlignment').ColophonAlignment;
  template?: import('./publishingRules').ColophonTemplate;
  /** Auto selects a publication layout, never a legal jurisdiction. Explicit templates remain unchanged. */
  autoJurisdictionTemplate?: boolean;
  /** 出版類型樣式（資訊排序與層級），與司法管轄區模板獨立 */
  typeTemplate?: import('./colophonTerms').ColophonTypeTemplate;
  fontSize: number;
  leading: number;
  paragraphGap: number;
  marginTop: number;
  marginSide: number;
  marginBottom: number;
  rules: boolean;
  markTone: 'mono' | 'color';
  /** 資訊輸出模式：精簡版、標準版（預設）、詳細版 */
  detail?: import('./colophonFields').ColophonDetail;
  /** 逐欄顯示／隱藏（沒有列出的欄位依輸出模式）；只影響印出，不刪除資料 */
  fields?: Partial<Record<import('./colophonFields').ColophonFieldKey, import('./colophonFields').FieldVisibility>>;
  /** 區塊間距 mm（CIP、欄位、聲明之間）；未設定＝段落間距 */
  blockGap?: number;
  /** 欄位間距 mm（欄位之間）；未設定＝0.15 mm */
  fieldGap?: number;
  /** 自動版面適配（溢出時依序合併、縮間距、縮字號）；預設開 */
  autoFit?: boolean;
  /** 自動適配的最小字號 pt；預設 6.5 */
  minFontSize?: number;
  /** 仍放不下時分為兩頁；預設開。關閉時溢出會阻擋輸出 */
  allowSplit?: boolean;
}

/** 版權頁與 CIP 資料。書名、作者、ISBN、定價、開本與頁數取自書稿與分冊。 */
export interface Colophon {
  jurisdiction: import('./publishingRules').PublishingJurisdiction;
  imprint?: string;
  publisherAddress?: string;
  publisherEmail?: string;
  firstPublishedPlace?: string;
  printingPlace?: string;
  distributionMarkets?: string;
  contractLaw?: string;
  /** 預設 ISBN 編配機構（新增獲配紀錄時帶入） */
  isbnAgency?: string;
  /** ISBN 正式獲配紀錄（格式有效不等於正式獲配） */
  isbnRecords?: import('./isbn').IsbnAssignment[];
  language: PublicationLanguage;
  /** 版權頁語言跟隨書籍語言（新書稿預設；舊書稿沒有這一項＝沿用 language） */
  followBook?: boolean;
  /** 版權聲明第二語言（雙語版權頁） */
  language2?: PublicationLanguage;
  /** 雙語排法：同頁上下、同頁並列、分頁 */
  bilingual?: 'stack' | 'columns' | 'pages';
  /** 出版元數據（ONIX 描述文字）語言；不填＝書籍語言 */
  metadataLanguage?: PublicationLanguage;
  catalog: CatalogSettings;
  rights: CopyrightSettings;
  layout: ColophonLayout;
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
  original?: { hash: string; name: string };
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
  /** 特殊工藝：哪些元素要燙金、燙銀、局部 UV、擊凸或壓凹；舊專案沒有 */
  finishes?: Partial<Record<FinishTarget, FinishProcess[]>>;
  /** 特殊工藝的材質、光源、專色與印前設定（PSG Print Finish Engine）；舊專案沒有，讀取時補預設值 */
  finishSettings?: import('../finish/model').FinishSettings;
  /** 新母版的逐元素調整（依母版 ID 分開存）；舊專案沒有 */
  coverEdits?: import('../cover/engine/edits').CoverEdits;
  /** 新母版隱藏圖像與裝飾層，只留結構與文字 */
  coverNoArt?: boolean;
  /** 封面樣式表覆寫（字體、字級、字距、行距、間距），整本書套用，換母版保留 */
  coverType?: Partial<import('../cover/engine/coverType').CoverType>;
  /** 書脊書名的分列方式，整本書套用，換母版保留。 */
  spineTitleLayout?: import('../cover/engine/spineLayout').SpineTitleLayout;
  /** 書稿用到的自訂字體的名稱紀錄（字檔只在使用者本機）；換電腦開啟時用來提示缺少哪一款 */
  fontRefs?: Record<string, FontRef>;
}

/** 自訂字體紀錄：字體 ID → 名稱、版本、字族 */
export interface FontRef {
  name: string;
  family?: string;
  version?: string;
}

export type FinishProcess = 'gold' | 'silver' | 'uv' | 'emboss' | 'deboss';
/** 舊版（分類式）加工對象：文衡與歷史模板沿用，新母版讀取時展開成逐元素。 */
export type LegacyFinishTarget =
  | 'title' | 'subtitle' | 'author' | 'pinyin' | 'volume' | 'watermark' | 'ornament' | 'image'
  | 'frontPress' | 'spineTitle' | 'spineAuthor' | 'spinePress';
/** 加工對象：舊分類，或逐元素加工鍵 el:<元素鍵>（元素鍵即封面 DOM 的 data-el／data-fx）。 */
export type FinishTarget = LegacyFinishTarget | `el:${string}`;

/** 分冊：各冊共用書稿文字與樣式，書號、定價與開本各自獨立。 */
export interface Volume {
  epubIsbn?: string;
  /** Independently assigned ISBN-13 for the fixed-layout PDF edition. Empty = no ISBN. */
  pdfIsbn?: string;
  /** Independent digital-edition price and optional currency override. */
  pdfPrice?: string;
  pdfCurrency?: string;
  epubPrice?: string;
  epubCurrency?: string;
  legalDeposit?: import('./publishingRules').LegalDepositRecord;
  id: string;
  /** 例如「上册」「第一卷」，單冊時通常留空 */
  label: string;
  isbn: string;
  price: string;
  spec: Spec;
  currency?: string;
  /** 本冊開數與每印張頁數；留空時沿用全書開數。 */
  format?: number;
  pagesPerSheet?: number;
  /** 本冊字數（版權頁用），例如「296 千字」。 */
  wordCount?: string;
  /** Actual print-run details, separate for each physical volume. */
  printRun?: string;
  printerOverride?: string;
  printingPlaceOverride?: string;
  printingOverride?: string;
}

export interface Project {
  schema: 2;
  /** 資料遷移版本（src/core/migrations.ts）；舊專案沒有＝0 */
  dataVersion?: number;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  content: Content;
  style: Style;
  volumes: Volume[];
  /** 內文排版（正文、目錄、圖表）。舊專案沒有這一項，讀檔時補上預設值。 */
  interior?: Interior;
  /** 全套書號與定價（多卷本）。舊專案沒有這一項。 */
  set?: BookSet;
}

/** 封底顯示本冊、全套，或兩者都顯示。 */
export type SetShow = 'volume' | 'set' | 'both';

/** 多冊出版的銷售單位；未設定表示舊版專案。 */
export type SetDistribution = 'set' | 'volume' | 'both';

/** 多卷本的全套書號（套書 ISBN）與全套定價。只有兩冊以上才會出現在封底與版權頁。 */
export interface BookSet {
  enabled: boolean;
  distribution?: SetDistribution;
  /** 全套書號 */
  isbn: string;
  /** 全套定價依各冊定價自動加總 */
  autoPrice: boolean;
  currency?: string;
  /** 手動填寫的全套定價，例如「全套定价 368.00 元（全三册）」 */
  price: string;
  /** 自動加總時在後面加上「（全三册）」 */
  countNote: boolean;
  /** 封底定價欄 */
  backPrice: SetShow;
  /** 封底條碼 */
  backBarcode: SetShow;
  /** 使用者明確指定封底條碼；否則隨發行模式選取預設。 */
  barcodeManual?: boolean;
  /** 版權頁與 CIP 加上全套書號與全套定價 */
  colophon: boolean;
}

/** 某一冊排版時用到的全套資料（已解析自動定價）。 */
export interface BookSetInfo {
  isbn: string;
  price: string;
  backPrice: SetShow;
  backBarcode: SetShow;
  colophon: boolean;
  /** 本冊未單獨發行，且由有效的全套 ISBN 涵蓋。 */
  usesSetIsbn?: boolean;
}

// ---------- 內文排版 ----------

/** 章節種類：書前（序、前言，用羅馬數字頁碼）、正文、書後（後記、參考文獻、附錄）。 */
export type ChapterKind = 'front' | 'body' | 'back';

/** 一章：Markdown 原文，第一個「# 標題」就是章名。 */
export interface Chapter {
  id: string;
  kind: ChapterKind;
  /** 使用者明確指定書前／正文／書後，避免自動分類覆蓋出版社的排印選擇。 */
  kindManual?: boolean;
  /** 所屬分冊（從 0 起算） */
  volume: number;
  md: string;
  /** 匯入無章名檔案時使用的顯示名稱，不寫進 Markdown 原文。 */
  importTitle?: string;
  /** 結構：編或章。不填時依標題自動判定（src/core/structure.ts）；判定不了的在稿件管理標為待確認 */
  role?: 'part' | 'chapter';
  /** 本章的例外設定：不填就沿用全書版式 */
  opts?: ChapterOptions;
}

/** 單章例外設定（例如附錄改雙欄、某章不印書眉）。 */
export interface ChapterOptions {
  /** 欄數；只用在橫排、沒有特殊網格的母版 */
  columns?: 1 | 2;
  /** 不印書眉 */
  noHead?: boolean;
  /** 從奇數頁開始：true 一定、false 接續前頁；不填沿用全書 */
  recto?: boolean;
  /** 本章章首圖（圖片庫的圖）：換掉全書共用的章首插畫或通用章首圖片 */
  art?: string;
  /** 本章獨立頁碼：羅馬數字、阿拉伯數字或不印頁碼；不填沿用所在位置（書前羅馬、正文阿拉伯） */
  folioStyle?: 'roman' | 'arabic' | 'none';
  /** 本章頁碼從幾號起算（配合 folioStyle；不填則接續） */
  folioStart?: number;
  /** 本章頁碼前綴，例如附錄「附 1」「A-1」 */
  folioPrefix?: string;
}

/** 內文插圖，Markdown 以檔名引用，例如 ![圖說](fig-1.png)。 */
export interface InteriorImage {
  id: string;
  name: string;
  /** PNG／JPEG／WebP，或經過安全過濾的 SVG（data:image/svg+xml）；SVG 一路保持向量 */
  src: string;
  width: number;
  height: number;
  /** 圖片類型；缺省時 SVG 視為向量圖、點陣圖視為照片 */
  kind?: ImageClass;
  /** 類型由使用者指定，重新匯入不覆寫 */
  kindManual?: boolean;
  /** 手動指定前自動判斷的類型，復原自動時用 */
  autoKind?: ImageClass;
  /** 原始素材資訊；原檔本身另存在瀏覽器（imgorig:<hash>），書稿只記指紋 */
  origin?: ImageOrigin;
  /** 匯入時的提醒：SVG 過濾掉的內容、列印時可能點陣化的效果 */
  notes?: string[];
  /** 替換前的版本（最新在前，最多 2 個），可還原 */
  history?: InteriorImageVersion[];
}

export type ImageClass = 'vector' | 'photo' | 'line' | 'scan';

export interface ImageOrigin {
  name: string;
  type: string;
  bytes: number;
  width: number;
  height: number;
  /** 書稿裡存的不是原檔（縮圖、重新壓縮或過濾過） */
  changed: boolean;
  /** 原檔 SHA-256（十六進位前 32 字），對應瀏覽器裡保存的原檔 */
  hash?: string;
}

export interface InteriorImageVersion {
  src: string;
  width: number;
  height: number;
  kind?: ImageClass;
  kindManual?: boolean;
  autoKind?: ImageClass;
  origin?: ImageOrigin;
  notes?: string[];
  at: number;
}

/** 印廠對圖片的解析度要求（ppi） */
export interface PrintImageSpec {
  photo: number;
  line: number;
  scan: number;
}

export type FontRole = 'serif' | 'sans' | 'kai';
export type ChapterNumbering = 'cn' | 'arabic' | 'en' | 'none';
export type FolioPosition = 'bottom-center' | 'bottom-outer' | 'top-outer' | 'bottom-inner' | 'top-inner';
/** 書眉內容：書名、冊名、編名、章名、節名（本頁或之前最近的二級標題）、自訂文字，或不要書眉 */
export type HeadSource = 'book' | 'volume' | 'part' | 'chapter' | 'section' | 'custom' | 'none';
export type RunningHead = 'both' | 'chapter' | 'none';

/** 原稿保真是預設；整理功能只作用於排版副本。 */
export type ManuscriptMode = 'faithful' | 'standard' | 'smart';

/** 版式：模板提供預設值，使用者可再逐項調整。長度單位為毫米，字號為點（pt）。 */
export interface InteriorLayout {
  template: string;
  /** 目前統一使用 2.0；保留欄位供舊書稿讀取，缺省亦按新版排印。 */
  masterRevision?: 2;
  bodyFont: FontRole;
  headFont: FontRole;
  fontSize: number;
  /** 行距倍數 */
  leading: number;
  marginTop: number;
  marginBottom: number;
  /** 訂口（靠書脊一側） */
  marginInner: number;
  /** 切口 */
  marginOuter: number;
  columns: 1 | 2;
  /** Show a gutter rule only between two occupied frames. Default off. */
  columnRule?: boolean;
  /** Opt-in balancing of eligible ordinary horizontal chapter-end pages. */
  balanceLastColumns?: boolean;
  /** 每章從右頁（奇數頁）開始 */
  chapterRecto: boolean;
  /** 新版母版章首：獨立圖版頁（預設）或章題與正文同頁。 */
  chapterOpening?: 'dedicated' | 'inline';
  chapterNumbering: ChapterNumbering;
  /** 正文小標自動編號：第一節、一、（一） */
  headingNumbers: boolean;
  /** 注釋：頁下注每頁重新編號（①②）、頁下注每章連續（1、2、3），或集中在章末（尾注） */
  noteNumbering: 'page' | 'chapter' | 'endnote';
  runningHead: RunningHead;
  /** 奇偶頁分開設定書眉（偶數頁＝左頁、奇數頁＝右頁）；不填時依 runningHead */
  headVerso?: HeadSource;
  headRecto?: HeadSource;
  /** 書眉選「自訂文字」時的內容 */
  headCustom?: string;
  folio: FolioPosition;
  /** 正文頁碼用阿拉伯數字（預設）或小寫羅馬數字；書前一律羅馬數字 */
  folioStyle?: 'arabic' | 'roman';
  /** 編首頁版式：置中（版心三分之一處）、頂部、半頁、靠左、大字編號 */
  partStyle?: 'auto' | 'center' | 'top' | 'half' | 'left' | 'number';
  /** Optional independent part recto preference; otherwise inherit chapterRecto. */
  partRecto?: boolean;
  /** Start ordinary prose after a dedicated chapter opening on a recto leaf. */
  chapterTextRecto?: boolean;
  /** 編首語（編名後的文字）與編名同頁或另起一頁 */
  partIntro?: 'same' | 'next';
  /** 編首頁印頁碼（預設不印，但照樣計數） */
  partFolio?: boolean;
  /** 章首頁印頁碼：true 印、false 不印（照樣計數）；沒設時頁碼在上方不印、在下方照印 */
  chapterFolio?: boolean;
  /** A01: independent part opening artwork. */
  partArt?: OpeningArt;
  /** 母版章首頁的章號、章名字號（pt）；沒填用母版預設 */
  chapterLabelSize?: number;
  chapterTitleSize?: number;
  /** 正文整頁紙色（#rrggbb）；缺省為白紙，與章節主色獨立。 */
  paperColor?: string;
  /** 正文配色（src/interior/palettes.ts）；沒有就用模板原色 */
  palette?: string;
  /** 自訂主色（#rrggbb），優先於 palette */
  accentColor?: string;
  /** 自訂漸變終色（#rrggbb），和 accentColor 一起用 */
  accentColor2?: string;
  /** 母版章首插畫：用預設、關閉，或換成圖片庫的圖；沒有這一項就用母版預設 */
  art?: OpeningArt;
  /** 通用章首樣式：取代母版章首（任何母版都能用）；沒有這一項就用母版章首 */
  chapterStyle?: ChapterStyle;
  /** 古籍刻本模板的版框、界行、版心參數（src/interior/guji.ts）；其他模板不讀 */
  guji?: import('../interior/guji').GujiParams;
  /** 頁碼前後的符號，例如「— 12 —」；只加在頁面上，目錄與索引照樣只寫數字 */
  folioPrefix?: string;
  folioSuffix?: string;
  justify: boolean;
  indent: boolean;
  /** 放不下的圖往後挪到下一欄頂端，文字先補上空位 */
  floatFigures: boolean;
  /** 排列方向：橫排，或直排（由上而下、由右而左，書口在左、右翻） */
  direction: TextDirection;
  manuscriptMode?: ManuscriptMode;
  /** 僅在非忠實原稿模式下，且明確開啟時整理空白。 */
  normalizeWhitespace?: boolean;
  /** 自動整理正文標點：中文語境半形改全形、引號配對、刪節號與破折號、多餘空格 */
  punct: boolean;
  /** 引號樣式：auto 依字形（繁體「」、簡體“”），keep 不改引號 */
  quotes: QuoteStyle;
  /** 中英文之間自動加一點間距（約八分之一字寬） */
  autospace: boolean;
  /** 正文標出原書頁碼（[[原頁::12]] 印成〔原12〕）；不填＝不印 */
  origPages?: boolean;
  /** 英文長詞行尾斷字（加連字號）；不填＝開啟 */
  hyphenate?: boolean;
  /** 正文裡的西文字母與數字：match 用對應的西文字體（Noto Serif／Noto Sans），cjk 用中文字體自帶的西文 */
  latinFont: 'match' | 'cjk';
  /** 全形括號（）裡的文字改用的字體；none 不換 */
  parenFont: FontRole | 'none';
  /** 括號裡文字的大小（相對正文的倍數） */
  parenScale: number;
  script: ChineseScript;
  /** 書籍語言（src/interior/language.ts）；舊書稿沒有，依中文字形視為簡體或繁體中文 */
  language?: import('../interior/language').BookLanguage;
  /** 副語言（雙語目錄、雙語標題用）；只顯示作者填寫的內容，不自動翻譯 */
  language2?: import('../interior/language').BookLanguage;
  /** 各字體角色選用的字族（src/interior/fontFaces.ts）；不填依書籍語言預設 */
  fontFaces?: import('../interior/fontFaces').FontFaces;
  /** 扉頁、版權頁獨立指定的字體（src/core/fontLibrary.ts）；不填照模板 */
  fontSlots?: import('./fontLibrary').InteriorFontSlots;
  /** 排版時臨時帶入的 interior.styles（renderLayout）；不存檔，讀檔時一律丟掉 */
  styles?: import('../interior/styles/types').EditorialStyles;
}

export type StrokeOrder = 'cns' | 'icu';

/** 母版章首插畫的設定（每本書一份，套在所有正文章的章首頁）。 */
export interface OpeningArt {
  /** default 母版原創插畫；off 不印插畫（色帶、大數字等排印裝飾照留）；custom 換成圖片庫裡的圖 */
  mode: 'default' | 'off' | 'custom';
  /** custom 時用的圖片（圖片庫 ID） */
  imageId?: string;
  /** 不透明度（%）10–100 */
  opacity: number;
  /** 大小（%）50–150，以插畫框中心縮放 */
  scale: number;
  /** 水平、垂直位移（插畫框寬高的 %）-50–50 */
  x: number;
  y: number;
  /** 自訂圖片：cover 填滿插畫框（多出的裁掉）；contain 整張放進框裡 */
  fit: 'cover' | 'contain';
}

/** 通用章首樣式的構圖 */
export type ChapterStyleKind = 'center' | 'left' | 'number' | 'band' | 'image-top' | 'image-bottom' | 'image-side' | 'background' | 'block';

/** 通用章首樣式：與母版無關，換母版時保留。位置與大小以成品頁面的百分比記錄。 */
export interface ChapterStyle {
  kind: ChapterStyleKind;
  /** 章首頁獨佔一頁，正文從下一頁起排 */
  dedicated: boolean;
  /** 章名區塊對齊 */
  align: 'left' | 'center' | 'right';
  /** 章名區塊頂端距頁頂（頁高 %） */
  top: number;
  /** 章名下方的線 */
  rule: boolean;
  /** 章首圖片（圖片庫 ID）；有圖片框的構圖才用 */
  imageId?: string;
  /** 圖片框大小：上下構圖是頁高 %，側邊構圖與色帶是頁寬 % */
  imageSize: number;
  /** 不透明度 % */
  opacity: number;
  fit: 'cover' | 'contain';
  /** 重點色（色帶、大號章號、線）；空白用母版重點色 */
  color?: string;
  /** 也套用到編首頁 */
  parts?: boolean;
  /** 也套用到書前、書後各章（序、前言、後記、參考文獻等）的章首 */
  matter?: boolean;
}

export type QuoteStyle = 'auto' | 'corner' | 'curly' | 'keep';

export type TextDirection = 'horizontal' | 'vertical';

/** 書末索引。詞條可在稿件裡用 [[詞]] 手動標記，也可在詞表列出後自動標記全書出現處。 */
export interface IndexSettings {
  enabled: boolean;
  title: string;
  /** 排序：筆畫（繁體慣例）或漢語拼音（簡體慣例） */
  sort: 'stroke' | 'pinyin';
  /** 同筆畫時的次序：cns 依全字庫筆順（先比起筆橫豎撇點折，再逐筆比），icu 依瀏覽器內建的 Unicode 筆畫字序 */
  strokeOrder: StrokeOrder;
  columns: 1 | 2;
  /** 多冊時：每冊書末各附本冊索引，或全書索引集中在最後一冊 */
  scope: 'volume' | 'book';
  /** 自動標記的詞表，一行一個；「孔丘 = 孔子」把別名歸入索引詞，「改革!農村」為子詞條 */
  terms: string;
  /** 索引 ID：主索引（interior.index）固定為 main；其他索引各有自己的 ID */
  id?: string;
  /** 種類：主題、人名、地名、術語、原著、自訂；舊專案沒有＝主題索引 */
  kind?: IndexKind;
  /** 位置：書末（書後資料之後，預設）或正文之後、書後資料之前 */
  placement?: 'end' | 'before-back';
  /** 原著索引：照原書錄入的條目，一行一條「詞條 原書頁碼」（頁碼是原版頁碼，不參與新版自動收集） */
  entries?: string;
  /** 原著索引：依正文的原書頁碼標記 [[原頁::12]] 對照列出新版頁碼（另起標示，不與原版頁碼混排） */
  mapNew?: boolean;
}

/** 索引種類。original＝原著索引（原版頁碼），其他都是新版自動生成（新版頁碼）。 */
export type IndexKind = 'subject' | 'person' | 'place' | 'term' | 'original' | 'custom';

/** 書前頁與目錄。 */
/** 贈書頁：獨立奇數頁，背面留白、不印頁碼。 */
export interface PresentationPage {
  on: boolean;
  /** blank：印「謹贈／惠存／敬贈／年月日」與書寫格線，留給贈書人手寫；printed：印出下面填好的文字。 */
  mode: 'blank' | 'printed' | 'custom';
  /** Custom mode separates printed content from optional handwritten fields. */
  recipientMode?: 'print' | 'hand' | 'none';
  handLength?: 4 | 6 | 8 | 12;
  handGuide?: boolean;
  giverHand?: boolean;
  dateHand?: boolean;
  recipientHonorific?: string;
  giverHonorific?: string;
  presentationFont?: 'inherit' | 'auto' | 'wenkai' | 'iansui' | 'mashanzheng' | 'longcang' | 'nanumbrush' | 'yujisyuku' | 'cormorant';
  /** first：全書第一張奇數頁（半扉頁之前）；after-title：正扉頁與版權頁之後、目錄之前。 */
  place: 'first' | 'after-title';
  /** 手寫頁的樣子（只用在 blank）：labeled 印「惠存／敬贈／年月日」；lines 只有格線不印字；name 只留一條名字線。舊專案沒有這個欄位，視為 labeled。 */
  blankStyle?: 'labeled' | 'lines' | 'name';
  recipient?: string;
  message?: string;
  giver?: string;
  date?: string;
}

export interface FrontMatter {
  titlePage: boolean;
  /** 贈書頁；舊專案沒有，視為不排。關掉時保留已填的內容。 */
  presentation?: PresentationPage;
  /** Optional print-only preliminary recto leaves; absent in older projects. */
  halfTitle?: boolean;
  seriesTitle?: string;
  volumeTitlePage?: boolean;
  colophon: boolean;
  toc: boolean;
  /** 目錄收到第幾級標題：1 只有章名，2 含節，3 含小節 */
  tocDepth: 1 | 2 | 3;
  /** 分冊目錄是否列出編首頁碼及引線；未設定視為顯示。 */
  tocPartFolio?: boolean;
  /** Whether to include unnumbered part introductions; default false. */
  tocPartIntro?: boolean;
  /** Whether chapter titles are bold; default true. */
  tocChapterBold?: boolean;
  tocTitle: string;
  /** 目錄類標題疏排：兩、三字漢字標題拉開字距（如「目次」中間空一字）；未設定視為不疏排。 */
  tocTitleSpaced?: boolean;
  /** 圖目錄、表目錄（排在目錄之後）；舊專案沒有，視為不排 */
  lof?: boolean;
  lofTitle?: string;
  lot?: boolean;
  lotTitle?: string;
  /** 多冊時的總目錄（列出各冊章節與頁碼）：不排、只排在第一冊、每冊都排 */
  setToc: 'off' | 'first' | 'every';
  setTocTitle: string;
  /** 總目錄收到第幾級標題 */
  setTocDepth: 1 | 2 | 3;
  /** 總目錄是否列出編首頁碼及引線；未設定視為顯示。 */
  setTocPartFolio?: boolean;
  setTocPartIntro?: boolean;
  setTocChapterBold?: boolean;
  /**
   * 書末空白紙：印刷版在全書最後（書後資料、索引之後）補一張空白紙（兩頁），翻到最後不直接碰到封底。
   * 未設定視為要加（舊專案重新排版後也會加）；設成 false 才不加。螢幕 PDF 與 EPUB 不加。
   */
  endLeaf?: boolean;
  /**
   * 書前空白紙：印刷版在全書最前面（扉頁之前）先放一整張空白紙（兩頁），可以手寫贈言。
   * 未設定視為要加（舊專案重新排版後也會加）；設成 false 才不加。開了贈書頁時不加；螢幕 PDF 與 EPUB 不加。
   */
  frontLeaf?: boolean;
}

/** 每冊的頁碼設定：正文從第幾頁起算，或接續上一冊。 */
export interface VolumePaging {
  /** null 代表接續上一冊的最後一頁 */
  startPage: number | null;
}

/** CSL-JSON 書目條目（Citation Style Language 的資料格式），只列出程式會讀的欄位。 */
export interface CslItem {
  id: string;
  type?: string;
  title?: string;
  language?: string;
  author?: { family?: string; given?: string; literal?: string }[];
  issued?: { 'date-parts'?: (number | string)[][] };
  'container-title'?: string;
  [key: string]: unknown;
}

/** 參考文獻：書目資料與 CSL 樣式。 */
export interface BibSettings {
  entries: CslItem[];
  /** 內建樣式 id，或匯入的 .csl（customStyles 裡的 id） */
  style: string;
  customStyles: { id: string; name: string; xml: string }[];
  /** auto：中文標準用 zh-CN／zh-TW（依字形），其餘用 en-US */
  locale: 'auto' | 'zh-CN' | 'zh-TW' | 'en-US';
  title: string;
  /** cited 只列有引用的條目，all 列出全部 */
  include: 'cited' | 'all';
  /** auto：稿件沒有 {{參考文獻}} 時，在最後一冊書末自動加一章 */
  placement: 'auto' | 'manual';
}

export interface Interior {
  /** 參考文獻；舊專案沒有 */
  bib?: BibSettings;
  chapters: Chapter[];
  images: InteriorImage[];
  layout: InteriorLayout;
  front: FrontMatter;
  /** 依分冊 id */
  paging: Record<string, VolumePaging>;
  index: IndexSettings;
  /** 其他索引（人名、地名、術語、原著、自訂……），每個有獨立 ID；主索引仍是 index。舊專案沒有 */
  indexes?: IndexSettings[];
  /** 印廠圖片解析度要求；缺省為一般印刷 */
  printImages?: PrintImageSpec;
  /** 頁面圖片：獨立放在頁面上的圖，不參與文字排版；舊專案沒有 */
  overlays?: PageOverlay[];
  /** 正文樣式系統 3.0：各範圍的子樣式選擇與自訂樣式（src/interior/styles）；舊專案沒有＝全部沿用母版 */
  styles?: import('../interior/styles/types').EditorialStyles;
  /** 出版模式：標準出版、文獻再版（原文忠實）、自訂；舊專案沒有＝標準出版 */
  edition?: EditionSettings;
  /** 稿件結構映射規則（例如「篇」一律排成章）；舊專案沒有＝全部自動判定 */
  structure?: { rules?: import('./structure').StructureRules };
}

/** 出版模式。 */
export type EditionMode = 'standard' | 'reprint' | 'custom';
export interface EditionSettings {
  mode: EditionMode;
}

/** 頁面圖片套用到哪些頁。 */
export type OverlayScope = 'all' | 'body' | 'opening' | 'part' | 'front' | 'title' | 'toc' | 'front-opening' | 'back-opening' | 'index' | 'chapter' | 'pages';

/**
 * 頁面圖片：不佔版面、不推動文字，像版式模板上的一層。位置與大小以成品頁面的百分比記錄，換開本時跟著縮放。
 */
export interface PageOverlay {
  id: string;
  /** 圖片庫裡的圖 */
  imageId: string;
  scope: OverlayScope;
  /** scope 為 chapter 時的章節 */
  chapter?: string;
  /** scope 為 chapter 時：只放章首頁或本章每一頁 */
  chapterPages?: 'opening' | 'all';
  /** scope 為 pages 時的頁碼，例如「3, 12-15, iii」（頁面上印的頁碼）；#5 表示第 5 張 */
  pages?: string;
  /** 只放奇數頁（右頁）、偶數頁（左頁），或兩邊都放 */
  side: 'both' | 'recto' | 'verso';
  /** 圖片中心點的水平、垂直位置（頁寬、頁高的 %，0–100） */
  x: number;
  y: number;
  /** 圖片寬度（頁寬的 %，5–400）；高度依原圖比例 */
  width: number;
  /** 不透明度 % */
  opacity: number;
  /** 放在文字下方（預設）或上方 */
  layer: 'below' | 'above';
  /** 偶數頁左右對調（內外側對稱） */
  mirror: boolean;
  /** 暫時隱藏 */
  hidden?: boolean;
}
export interface Book {
  /** 套書書脊連圖：本冊書脊在全部書脊中的起點與總寬（毫米） */
  spineOffset: number;
  spineTotal: number;
  content: Content;
  style: Style;
  /** 排版用的開本（精裝時為護封或書殼尺寸） */
  spec: Spec;
  /** 書芯開本（分冊設定的原值，頁數與書脊試算用） */
  block: Spec;
  /** 精裝時這一份是護封還是書殼；平裝為 null */
  part: 'jacket' | 'case' | null;
  isbn: string;
  price: string;
  volumeLabel: string;
  volumeIndex: number;
  /** 分冊 ID（貢獻者的分冊適用範圍用） */
  volumeId?: string;
  volumeCount: number;
  /** 全套書號與定價；單冊或未啟用時為 null */
  set: BookSetInfo | null;
  /** 書籍語言與字體選擇（取自正文版式設定）；封面字族跟著這個語言走。舊書稿沒有 */
  lang?: Pick<InteriorLayout, 'language' | 'fontFaces'>;
}
