/**
 * 封面樣式表：字體、字級、字距、行距與各區塊間距集中在這裡。
 *
 * 母版給預設值（MasterDef.type），書稿可在「字體與間距」面板覆寫（style.coverType），
 * 整本書的封面、書脊、封底、勒口一起套用；換母版時書稿的覆寫保留。
 * 字級以 B5（176×250）的實際點數為準，其他開本由骨架按比例換算。
 */

import { isTypeFont, snapWeight, type TypeFont } from './titleFonts';
import { parseSlotFont, type SlotFont } from '../../core/fontLibrary';
export type { TypeFont } from './titleFonts';
/** 書名字重吸附到字型實際有的字重（單一字重的書名字體一律 400），不讓瀏覽器假加粗 */
export const titleWeightOf = (t: { titleFont: TypeFont; titleWeight: number }) => snapWeight(t.titleFont, t.titleWeight);

/** 可以獨立選字的封面元素（字體庫 core/fontLibrary.ts 的 FontUse 封面部分）。 */
export type CoverSlot = 'title' | 'subtitle' | 'author' | 'role' | 'author2' | 'role2' | 'spine' | 'flap';
export const COVER_SLOTS: CoverSlot[] = ['title', 'subtitle', 'author', 'role', 'author2', 'role2', 'spine', 'flap'];

export type { SlotFont } from '../../core/fontLibrary';

/** 書影裝飾僅對有書影／引文框的母版生效。未指定的數值沿用各母版預設。 */
export interface BookShadowSettings {
  source?: 'auto' | 'abstract' | 'title' | 'custom';
  text?: string;
  font?: 'serif' | 'kai';
  opacity?: number;
  columns?: number;
  rules?: boolean;
  ruleOpacity?: number;
  size?: number;
  visible?: boolean;
}

export function parseBookShadow(raw: unknown): BookShadowSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: BookShadowSettings = {};
  if (r.source === 'auto' || r.source === 'abstract' || r.source === 'title' || r.source === 'custom') out.source = r.source;
  if (typeof r.text === 'string') out.text = Array.from(r.text).slice(0, 2000).join('');
  if (r.font === 'serif' || r.font === 'kai') out.font = r.font;
  if (typeof r.size === 'number' && Number.isFinite(r.size)) out.size = Math.round(Math.max(60, Math.min(125, r.size)));
  for (const key of ['opacity', 'ruleOpacity', 'columns'] as const) {
    const v = r[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = Math.round(Math.max(key === 'columns' ? 3 : 0, Math.min(key === 'columns' ? 12 : 100, v)));
  }
  for (const key of ['rules', 'visible'] as const) if (typeof r[key] === 'boolean') out[key] = r[key];
  return Object.keys(out).length ? out : undefined;
}

export interface CoverType {
  bookShadow?: BookShadowSettings;
  /** 各元素獨立指定的字體（不填＝照母版：書名用 titleFont，其餘跟著書名或書籍語言的宋黑楷） */
  fonts?: Partial<Record<CoverSlot, SlotFont>>;
  /** 書名 */
  titleFont: TypeFont;
  titleWeight: number;
  titleSize: number;
  titleTracking: number;
  titleLeading: number;
  /** 書名第二行與連接字用強調色 */
  titleAccent2: boolean;
  /** 副書名 */
  subSize: number;
  subTracking: number;
  /** 作者與署名 */
  authorSize: number;
  authorTracking: number;
  /** 書名拼音／外文書名 */
  pinyinSize: number;
  pinyinTracking: number;
  pinyinUpper: boolean;
  /** 封底內容提要 */
  abstractSize: number;
  abstractLeading: number;
  /** 勒口內文 */
  flapSize: number;
  flapLeading: number;
  /** 書脊手動微調（自動書脊排版引擎的結果上再加減）：書名、作者字級百分比與書名字距加減 */
  spineTitleScale: number;
  spineAuthorScale: number;
  spineTrackingAdj: number;
  /** 封面間距（毫米）：書名區起點、拼音→書名、書名→副書名、副書名→作者 */
  top: number;
  gapPinyin: number;
  gapTitle: number;
  gapSub: number;
  /** 封底提要起點（毫米） */
  backTop: number;
}

export const DEFAULT_TYPE: CoverType = {
  titleFont: 'sans', titleWeight: 900, titleSize: 50, titleTracking: 0, titleLeading: 1.18, titleAccent2: true,
  subSize: 11, subTracking: 0.04,
  authorSize: 11, authorTracking: 0.05,
  pinyinSize: 7.5, pinyinTracking: 0.2, pinyinUpper: true,
  abstractSize: 9.5, abstractLeading: 1.8,
  flapSize: 8, flapLeading: 1.65,
  spineTitleScale: 100, spineAuthorScale: 100, spineTrackingAdj: 0,
  top: 44, gapPinyin: 3, gapTitle: 8, gapSub: 5,
  backTop: 31,
};

type NumKey = { [K in keyof CoverType]-?: CoverType[K] extends number ? K : never }[keyof CoverType];

/** 面板用：每個數值欄位的範圍、步進、單位與分組。 */
export const TYPE_FIELDS: { key: NumKey; label: string; group: string; min: number; max: number; step: number; unit: string }[] = [
  { key: 'titleSize', label: '書名字級上限', group: '書名', min: 24, max: 80, step: 1, unit: 'pt' },
  { key: 'titleWeight', label: '書名字重', group: '書名', min: 300, max: 900, step: 100, unit: '' },
  { key: 'titleTracking', label: '書名字距', group: '書名', min: -0.05, max: 0.3, step: 0.01, unit: 'em' },
  { key: 'titleLeading', label: '書名行距', group: '書名', min: 1, max: 1.8, step: 0.02, unit: '倍' },
  { key: 'subSize', label: '副書名字級', group: '副書名與作者', min: 8, max: 18, step: 0.5, unit: 'pt' },
  { key: 'subTracking', label: '副書名字距', group: '副書名與作者', min: 0, max: 0.3, step: 0.01, unit: 'em' },
  { key: 'authorSize', label: '作者字級', group: '副書名與作者', min: 8, max: 18, step: 0.5, unit: 'pt' },
  { key: 'authorTracking', label: '作者字距', group: '副書名與作者', min: 0, max: 0.4, step: 0.01, unit: 'em' },
  { key: 'pinyinSize', label: '拼音字級', group: '副書名與作者', min: 5, max: 12, step: 0.5, unit: 'pt' },
  { key: 'pinyinTracking', label: '拼音字距', group: '副書名與作者', min: 0, max: 0.5, step: 0.01, unit: 'em' },
  { key: 'top', label: '書名區起點（離上緣）', group: '封面間距', min: 10, max: 200, step: 1, unit: 'mm' },
  { key: 'gapPinyin', label: '拼音 → 書名', group: '封面間距', min: 0, max: 20, step: 0.5, unit: 'mm' },
  { key: 'gapTitle', label: '書名 → 副書名', group: '封面間距', min: 0, max: 30, step: 0.5, unit: 'mm' },
  { key: 'gapSub', label: '副書名 → 作者', group: '封面間距', min: 0, max: 30, step: 0.5, unit: 'mm' },
  { key: 'abstractSize', label: '提要字級', group: '封底與勒口', min: 7, max: 13, step: 0.25, unit: 'pt' },
  { key: 'abstractLeading', label: '提要行距', group: '封底與勒口', min: 1.3, max: 2.4, step: 0.05, unit: '倍' },
  { key: 'backTop', label: '提要起點（離上緣）', group: '封底與勒口', min: 15, max: 80, step: 1, unit: 'mm' },
  { key: 'flapSize', label: '勒口字級', group: '封底與勒口', min: 6, max: 11, step: 0.25, unit: 'pt' },
  { key: 'flapLeading', label: '勒口行距', group: '封底與勒口', min: 1.3, max: 2.2, step: 0.05, unit: '倍' },
  { key: 'spineTitleScale', label: '書脊書名字級（自動結果的百分比）', group: '書脊（自動排版，可選微調）', min: 60, max: 140, step: 5, unit: '%' },
  { key: 'spineAuthorScale', label: '書脊作者字級（自動結果的百分比）', group: '書脊（自動排版，可選微調）', min: 60, max: 140, step: 5, unit: '%' },
  { key: 'spineTrackingAdj', label: '書脊書名字距加減', group: '書脊（自動排版，可選微調）', min: -0.1, max: 0.5, step: 0.01, unit: 'em' },
];

/** 讀檔：只收範圍內的值；沒有任何有效值時回傳 undefined。 */
export function parseCoverType(raw: unknown): Partial<CoverType> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const out: Partial<CoverType> = {};
  for (const f of TYPE_FIELDS) {
    const v = r[f.key];
    if (typeof v === 'number' && Number.isFinite(v)) (out as Record<string, number>)[f.key] = Math.round(Math.min(f.max, Math.max(f.min, v)) * 1000) / 1000;
  }
  if (isTypeFont(r.titleFont)) out.titleFont = r.titleFont;
  for (const k of ['titleAccent2', 'pinyinUpper'] as const) if (typeof r[k] === 'boolean') out[k] = r[k] as boolean;
  const shadow = parseBookShadow(r.bookShadow);
  if (shadow) out.bookShadow = shadow;
  const fonts = parseSlotFonts(r.fonts);
  if (fonts) out.fonts = fonts;
  return Object.keys(out).length ? out : undefined;
}

/** 讀檔：元素字體只收字體庫或自訂字體 ID；字重 100–1000、可變軸為四字元標記。 */
export function parseSlotFonts(raw: unknown): CoverType['fonts'] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: NonNullable<CoverType['fonts']> = {};
  for (const k of COVER_SLOTS) {
    const s = parseSlotFont((raw as Record<string, unknown>)[k]);
    if (s) out[k] = s;
  }
  return Object.keys(out).length ? out : undefined;
}

/** 母版預設與書稿覆寫合併成完整樣式表。 */
export function resolveType(master?: Partial<CoverType>, book?: Partial<CoverType>): CoverType {
  return { ...DEFAULT_TYPE, ...master, ...book };
}
