import type { ComponentType, CSSProperties, ReactNode } from 'react';
import type { CoverType } from '../engine/coverType';
import type { SpineOpts } from '../masters/kit';
import type { Ctx, Pal, SeriesId } from '../masters/types';

/**
 * 封面版式（Layout）：一款封面「怎麼排」的描述。
 *
 * 封面模組分三層：
 *   1. 共用底層（render.tsx、kit.tsx）：開本換算、安全區、書脊、封底、勒口、條碼、樣式表、自動檢查，只寫一次。
 *   2. 版式（本檔型別，styles/*.tsx 一款一檔）：文字區在哪、靠哪邊、橫排或直排、圖區、色塊、線條、出版社位置；
 *      需要時用 decor 加這一款專屬的裝飾。新增一種封面樣式＝新增一個版式檔，不動其他款。
 *   3. 母版（MasterSpec）：版式＋館藏圖＋四色配色＋書名字體等樣式表預設。同一個版式可以配出好幾款。
 *
 * 座標一律以 B5（176×250 mm）封面為準，原點在封面左上裁切線（左緣＝書脊摺線）；
 * 其他開本由底層按比例換算：橫向乘 W/176，縱向乘 H/250。
 */

/** 顏色：母版四色之一或固定色碼。 */
export type Tone = 'paper' | 'ink' | 'accent' | 'mute' | `#${string}`;

/** 矩形（B5 毫米，相對封面）。 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 延伸到出血或摺線：t 天頭出血、b 地腳出血、r 封面外緣（無勒口時含出血，有勒口時到摺線）、
 * l 書脊側（到書脊摺線；不會蓋進書脊）。
 */
export type Bleed = Partial<Record<'t' | 'b' | 'l' | 'r', boolean>>;

/** 文字區裡依序排的出版元素。rule 是一條強調色短線。 */
export type Block = 'pinyin' | 'title' | 'subtitle' | 'authors' | 'rule' | 'volume';

export interface TextSpec {
  /** 文字區範圍；縱向起點由樣式表的「書名區起點」(top) 決定，版式的 box.y 是它的預設值 */
  box: Box;
  /** 水平對齊（直排時：靠左＝各列從左排起，靠右＝從右排起） */
  align?: 'left' | 'center' | 'right';
  /** 文字區內的垂直位置：top 從上往下排、bottom 貼齊下緣往上長、center 置中 */
  valign?: 'top' | 'center' | 'bottom';
  /** 橫排（預設）或直排 */
  dir?: 'h' | 'v';
  /** 排列順序（預設：拼音、書名、副書名、作者） */
  order?: Block[];
  /** 文字底下的顏色（決定文字用深色或淺色）；預設 paper */
  on?: Tone;
  /** 書名最多行數（直排為列數），預設橫排 3、直排 2 */
  titleLines?: number;
  /** 作者最多列幾位（其後以「等」收尾），預設 8 */
  authorsMax?: number;
  /** 題簽：文字區外加一個底色框與細框線（直排書名常用）；不給 bg 時只有線框、不墊底色 */
  slip?: { bg?: Tone; line?: Tone };
  /** 作者另成一組（例如放在下方，與書名之間大段留白）；有它時主文字區不排作者 */
  byline?: { box: Box; align?: 'left' | 'center' | 'right'; valign?: 'top' | 'center' | 'bottom'; dir?: 'h' | 'v'; on?: Tone };
  /** 書名顏色（預設依底色自動選深字或淺字；G 文學書衣用強調色或反白書名） */
  titleTone?: Tone;
  /** 書名字級上限的倍數（版式本身要求更大或更小的書名時用；樣式表的書名字級仍可再調） */
  titleScale?: number;
}

/** 底紋（可換的紋樣層，獨立於圖片層）。 */
export type PatternKind = 'huiwen' | 'lattice' | 'slips' | 'dots' | 'waves' | 'hatch';
export interface PatternSpec {
  box: Box;
  bleed?: Bleed;
  kind: PatternKind;
  /** 紋樣線色與底色 */
  tone: Tone;
  bg?: Tone;
  /** 單元大小（毫米，預設依紋樣） */
  cell?: number;
  opacity?: number;
}

/** 參數化幾何圖層（E 現代平面）：圓、矩形、斜帶。 */
export interface ShapeSpec {
  kind: 'circle' | 'rect' | 'diag';
  box: Box;
  tone: Tone;
  opacity?: number;
  /** 正片疊底（重疊處變深） */
  multiply?: boolean;
  /** 只畫線（線寬毫米） */
  stroke?: number;
}

/** 巨大字樣：書名首字、英文首字母、第一作者姓名（書法底紋）或整個書名（淡色影字）。 */
export interface BigSpec {
  box: Box;
  source: 'initial' | 'titleChar' | 'author' | 'title';
  tone: Tone;
  /** calli：書法字（書稿選的水印字體，沒選時用志莽行書）；title：跟樣式表的書名字體 */
  font?: 'serif' | 'sans' | 'kai' | 'calli' | 'title';
  weight?: number;
  align?: 'left' | 'center' | 'right';
  /** 直排（書法底紋） */
  v?: boolean;
  opacity?: number;
}

/** 書系標記（B 書系色碼）：一塊強調色色塊。 */
export interface MarkSpec {
  box: Box;
  /** 叢書名字色（預設依色塊深淺自動選紙色或墨色） */
  text?: Tone;
}

/** 色塊（結構層：無裝飾模式仍保留）。 */
export interface PanelSpec {
  box: Box;
  tone: Tone;
  bleed?: Bleed;
  /** 透明度 0–1 */
  opacity?: number;
}

/** 圖區：放母版的第 n 張館藏圖（預設 0）。 */
/** 敦煌壁畫的礦物色調（見 ArtSpec.mineral）。 */
export type Mineral = 'qing' | 'lu' | 'zhu' | 'zhe' | 'jin';

export interface ArtSpec {
  box: Box;
  bleed?: Bleed;
  /** 母版 art 清單的索引 */
  n?: number;
  /** 細框線顏色（圖外 1.2 mm 留白加 0.25 mm 線） */
  frame?: Tone;
  /** 正片疊底（水墨畫與紙色融合） */
  multiply?: boolean;
  /** contain：整件物件完整放進框內（居中物件），預設 cover 裁切填滿 */
  fit?: 'cover' | 'contain';
  /** 圓形裁切（月門、圓窗） */
  round?: boolean;
  /** 去色（灰階）：讓圖退成底色，不搶書名 */
  gray?: boolean;
  /**
   * 敦煌礦物色：先去色再染成單一礦物色調（石青 qing、石綠 lu、土紅 zhu、赭石 zhe、泥金 jin），
   * 古畫讀起來像壁畫的設色；設了就不必再設 gray。
   */
  mineral?: Mineral;
  /** 透明度 0–1 */
  opacity?: number;
  /** 邊緣淡出：x 左右、y 上下、xy 四邊（圖與底色融在一起，不留硬邊） */
  fade?: 'x' | 'y' | 'xy';
  /**
   * 特殊工藝的有效輪廓（art.<id>.cut）：ink 取圖中的墨色筆觸（白描、水墨，正片疊底的圖預設）；
   * object 去掉背景只留器物本身（居中物件，contain 的圖預設）；none 不提供。
   */
  cut?: 'ink' | 'object' | 'none';
}

/**
 * 書名造型（F 系列）：書名一字一格，按造型擺放，取代文字區裡的書名塊。
 * 字格大小 = 樣式表書名字級（pt 換毫米）× scale，放不下時自動縮小；縮到 min 以下就退回一般直排或橫排分欄。
 *   cols  直排分欄（字數多時自動加欄），stagger 讓雙數欄往下錯開
 *   rows  橫排分行，stagger 讓雙數行往右錯開
 *   stair 階梯：一字一階，由左上斜落到右下
 *   split 對角：前半在框的左上、後半在右下（dir 決定兩組各自直排或橫排）
 */
export interface GlyphSpec {
  mode: 'cols' | 'rows' | 'stair' | 'split';
  box: Box;
  /** 字格大小相對樣式表書名字級的倍數（預設 1） */
  scale?: number;
  /** 最小字格（毫米，B5），預設 9 */
  min?: number;
  /** split 兩組的方向（預設直排） */
  dir?: 'h' | 'v';
  /** 欄（行）距，字格的倍數（預設 0.12） */
  gap?: number;
  /** 錯落：雙數欄（行）位移幾個字格（預設 0） */
  stagger?: number;
  /** 最多幾欄（行），預設不限 */
  maxLines?: number;
  /** 至少幾欄（行），預設 1；錯落造型要兩欄才看得出來 */
  minLines?: number;
  /** 書名太長、造型縮到 min 以下時，退回一般分欄（行）的範圍；預設 box。box 跨過其他內容（圖、資訊）時要給 */
  fallback?: Box;
  /** 直排欄從右往左排（預設 true，傳統直排） */
  rtl?: boolean;
  /** 整組在框裡的水平與垂直位置 */
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'center' | 'bottom';
  /**
   * 點題字：第幾個字（負數從尾數；預設第三字，書名不足三字取最後一字）加上
   * block 色塊反白、disc 圓底、ring 細圈、box 細方框、color 改強調色。
   */
  hi?: { at?: number; kind: 'block' | 'disc' | 'ring' | 'box' | 'color'; tone?: Tone };
  /** 書名底下的顏色（書名壓在深色色塊上時給，決定字用深色或淺色）；預設跟文字區 text.on */
  on?: Tone;
  /** 書名顏色（預設依底色自動選；給了就用這個色） */
  tone?: Tone;
}

/** 直線（水平或垂直），B5 毫米。 */
export interface RuleSpec {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tone: Tone;
  /** 線寬（毫米，預設 0.35） */
  w?: number;
  bleed?: Bleed;
}

/** 出版社標誌＋社名。 */
export interface PressSpec {
  x: number;
  y: number;
  w: number;
  align: 'left' | 'center' | 'right';
  /** 標誌在上、社名在下 */
  stack?: boolean;
  /** 底色（決定文字深淺），預設 paper */
  on?: Tone;
  /** 標誌大小（毫米，預設 8）與中文社名字級（pt，預設 9） */
  s?: number;
  pt?: number;
}

/** decor 用的換算工具：把 B5 封面座標換成展開面座標（毫米）。 */
export interface Mapper {
  /** 封面橫向／縱向比例 */
  X: number;
  Y: number;
  /** 封面左緣在展開面的位置 */
  fx: number;
  /** B5 座標 → 展開面座標 */
  x(v: number): number;
  y(v: number): number;
  /** 矩形 → 展開面矩形（含出血延伸） */
  box(b: Box, bleed?: Bleed): Box;
  /** 顏色 */
  tone(t: Tone): string;
  /**
   * 裝飾的外框：帶 el 的裝飾接上專業編輯的隱藏、透明度與位移；hide 為母版預設隱藏。
   * 由 render 提供（它本來就引用 kit），版式檔不必 import kit。
   */
  Deco?: ComponentType<DecoProps>;
}

/** Mapper.Deco 的屬性。 */
export interface DecoProps {
  el?: string;
  hide?: boolean;
  className: string;
  style: CSSProperties;
  children: ReactNode;
}

export interface LayoutSpec {
  id: string;
  /** 版式名稱與一句說明（樣張庫與文件用） */
  zh: string;
  note?: string;
  text: TextSpec;
  panels?: PanelSpec[];
  art?: ArtSpec[];
  rules?: RuleSpec[];
  pattern?: PatternSpec[];
  shapes?: ShapeSpec[];
  big?: BigSpec[];
  /** 書名造型（有它時文字區不排書名，改由造型排；冊次用 volume 塊排在文字區） */
  glyph?: GlyphSpec;
  mark?: MarkSpec;
  /** 色框（A 純字排）：距裁切線 inset 毫米、線寬 w 毫米 */
  frame?: { inset: number; w: number; tone: Tone };
  press: PressSpec;
  /** 這一款專屬的裝飾（展開面座標，圖像層；無裝飾模式隱藏） */
  decor?(c: Ctx, m: Mapper): ReactNode;
  /** 專屬的結構（展開面座標；無裝飾模式保留） */
  structure?(c: Ctx, m: Mapper): ReactNode;
  /** 樣式表預設（例如這個版式的書名區起點、字級） */
  type?: Partial<CoverType>;
  /** 書脊的版式選項（封底與勒口一律用文衡版式，見 wenhengPanels.tsx） */
  spine?: SpineOpts | ((c: Ctx) => SpineOpts);
  /** 書脊底部色帶（預設強調色；有館藏圖時放主圖局部） */
  spineBand?: Tone;
  /** 書脊文字區底色（預設 paper） */
  spineBg?: Tone;
}

/** 母版：版式＋圖＋色＋字體。 */
export interface MasterSpec {
  id: string;
  no: number;
  zh: string;
  en: string;
  series: SeriesId;
  layout: LayoutSpec;
  pal: Pal;
  /** 館藏圖（Met CC0 物件號），依版式 art 的 n 取用；focus 為裁切焦點（CSS background-position） */
  art?: { met: number; focus?: string }[];
  /** 樣式表預設（疊在版式預設之上） */
  type?: Partial<CoverType>;
  /** 文字區覆寫（圖像主導：依這張圖的留白處擺書名） */
  text?: Partial<TextSpec>;
  /** 出版社區覆寫（例如滿版圖上改放在留白處、改底色） */
  press?: Partial<PressSpec>;
  /** 底紋種類覆寫（同一版式換紋樣） */
  pattern?: PatternKind;
  refs?: string[];
}
