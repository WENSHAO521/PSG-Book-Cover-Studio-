import type { ReactNode } from 'react';
import type { CoverType } from '../engine/coverType';
import type { BackOpts, FlapOpts, SpineOpts } from '../masters/kit';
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

/** 顏色：母版四色之一、書系色碼（series：書稿有書系色時用它，否則用 accent），或固定色碼。 */
export type Tone = 'paper' | 'ink' | 'accent' | 'mute' | 'series' | `#${string}`;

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
export type Block = 'pinyin' | 'title' | 'subtitle' | 'authors' | 'rule';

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
  /** 題簽：文字區外加一個底色框與細框線（直排書名常用） */
  slip?: { bg: Tone; line?: Tone };
  /** 作者另成一組（例如放在下方，與書名之間大段留白）；有它時主文字區不排作者 */
  byline?: { box: Box; align?: 'left' | 'center' | 'right'; valign?: 'top' | 'center' | 'bottom'; dir?: 'h' | 'v'; on?: Tone };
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
  bleed?: Bleed;
  opacity?: number;
  /** 正片疊底（重疊處變深） */
  multiply?: boolean;
  /** 只畫線（線寬毫米） */
  stroke?: number;
}

/** 巨大字樣：書系編號、冊次、書名首字、英文首字母或第一作者姓名（書法底紋）。 */
export interface BigSpec {
  box: Box;
  source: 'seriesNo' | 'initial' | 'titleChar' | 'author';
  tone: Tone;
  font?: 'serif' | 'sans' | 'kai';
  weight?: number;
  align?: 'left' | 'center' | 'right';
  /** 直排（書法底紋） */
  v?: boolean;
  opacity?: number;
}

/** 書系標記（B 書系色碼）：色塊＋書系名與編號。 */
export interface MarkSpec {
  box: Box;
  /** 是否印書系名與編號（否則只有色塊） */
  label?: boolean;
  /** 書系名直排 */
  v?: boolean;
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
  /** 封底、書脊、勒口的版式選項（疊在共用標準件之上） */
  back?: BackOpts | ((c: Ctx) => BackOpts);
  spine?: SpineOpts | ((c: Ctx) => SpineOpts);
  flapF?: FlapOpts;
  flapB?: FlapOpts;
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
