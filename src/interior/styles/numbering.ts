import type { ChapterNumbering, InteriorLayout } from '../../core/types';
import type { BookTerms } from '../language';
import { resolveSlot, type StyleContext } from './resolver';
import type { EditorialStyles } from './types';

/**
 * 統一編號系統：章號格式、前後綴、起始號、在哪裡重新起算、節標題編號方式。
 * 存在樣式系統的 numbering 槽（只有屬性，沒有款式），可以全書設定，也可以分冊或單章覆寫。
 * 沒有設定時（format = auto）完全沿用舊的 chapterNumbering，舊書稿的章號不變。
 */

export const NUMBER_FORMATS = ['auto', 'cn', 'cn-plain', 'cn-upper', 'arabic', 'pad2', 'pad3', 'roman', 'chapter', 'CHAPTER', 'bilingual', 'custom', 'none'] as const;
export type NumberFormat = (typeof NUMBER_FORMATS)[number];

export const NUMBER_FORMAT_LABEL: Record<NumberFormat, string> = {
  auto: '沿用章號設定', cn: '第一章', 'cn-plain': '一', 'cn-upper': '第壹章', arabic: '第 1 章', pad2: '01', pad3: '001',
  roman: 'I、II、III', chapter: 'Chapter 1', CHAPTER: 'CHAPTER 1', bilingual: '第一章 Chapter 1', custom: '自訂格式', none: '不印章號',
};

export const HEADING_FORMATS = ['auto', 'cn', 'decimal', 'none'] as const;
export type HeadingFormat = (typeof HEADING_FORMATS)[number];
export const HEADING_FORMAT_LABEL: Record<HeadingFormat, string> = { auto: '跟隨章號', cn: '第一節、一、（一）', decimal: '1.1、1.1.1', none: '不編號' };

export const RESET_SCOPES = ['book', 'volume', 'part'] as const;
export type ResetScope = (typeof RESET_SCOPES)[number];
export const RESET_LABEL: Record<ResetScope, string> = { book: '全套連續', volume: '每冊重新起算', part: '每編重新起算' };

const DIGITS = '零一二三四五六七八九';
const UPPER = '零壹貳參肆伍陸柒捌玖';

/** 中文數字（一到九千九百九十九）；upper 用大寫壹貳參。 */
export function cnDigits(n: number, upper = false): string {
  const d = upper ? UPPER : DIGITS;
  const units = upper ? ['', '拾', '佰', '仟'] : ['', '十', '百', '千'];
  if (n <= 0) return d[0]!;
  if (n >= 10000) return String(n);
  const s = String(n);
  let out = '';
  let zero = false;
  for (let i = 0; i < s.length; i++) {
    const v = Number(s[i]);
    const u = units[s.length - 1 - i]!;
    if (v === 0) { zero = out.length > 0; continue; }
    if (zero) { out += d[0]; zero = false; }
    out += d[v] + u;
  }
  // 十一到十九讀作「十一」不是「一十一」（大寫照寫壹拾壹）
  if (!upper && n >= 10 && n < 20) out = out.slice(1);
  return out;
}

export function romanUpper(n: number): string {
  if (n <= 0 || n >= 4000) return String(n);
  const t: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of t) while (n >= v) { out += s; n -= v; }
  return out;
}

export interface NumberingSpec {
  format: NumberFormat;
  prefix: string;
  suffix: string;
  /** 自訂格式：{n} 阿拉伯數字、{cn} 中文、{CN} 大寫、{roman} 羅馬數字、{nn} 兩位數 */
  pattern: string;
  start: number;
  reset: ResetScope;
  heading: HeadingFormat;
}

type Styled = Pick<InteriorLayout, 'chapterNumbering' | 'partStyle' | 'chapterStyle' | 'direction'> & { styles?: EditorialStyles };

/** 某一章（或全書）的編號設定。 */
export function numberingOf(layout: Styled, ctx: StyleContext = {}): NumberingSpec {
  const p = resolveSlot({ layout: layout as InteriorLayout, styles: layout.styles }, 'numbering', ctx).props;
  const s = (k: string, d: string) => (typeof p[k]?.value === 'string' ? (p[k]!.value as string) : d);
  return {
    format: (NUMBER_FORMATS as readonly string[]).includes(s('format', 'auto')) ? (s('format', 'auto') as NumberFormat) : 'auto',
    prefix: s('prefix', ''),
    suffix: s('suffix', ''),
    pattern: s('pattern', '第{cn}章'),
    start: typeof p.start?.value === 'number' ? p.start.value : 1,
    reset: (RESET_SCOPES as readonly string[]).includes(s('reset', 'book')) ? (s('reset', 'book') as ResetScope) : 'book',
    heading: (HEADING_FORMATS as readonly string[]).includes(s('heading', 'auto')) ? (s('heading', 'auto') as HeadingFormat) : 'auto',
  };
}

/** 章號文字。format = auto 時與舊版 chapterLabel 完全一樣。 */
export function formatChapterNumber(n: number, spec: NumberingSpec, legacy: ChapterNumbering, terms: BookTerms, cn: (n: number) => string): string {
  if (n <= 0) return '';
  let core: string;
  switch (spec.format) {
    case 'auto':
      if (legacy === 'none') return '';
      core = terms.chapter(n, legacy, cn(n));
      break;
    case 'none': return '';
    case 'cn': core = `第${cn(n)}章`; break;
    case 'cn-plain': core = cn(n); break;
    case 'cn-upper': core = `第${cnDigits(n, true)}章`; break;
    case 'arabic': core = terms.chapter(n, 'arabic', cn(n)); break;
    case 'pad2': core = String(n).padStart(2, '0'); break;
    case 'pad3': core = String(n).padStart(3, '0'); break;
    case 'roman': core = romanUpper(n); break;
    case 'chapter': core = terms.chapter(n, 'en', cn(n)); break;
    case 'CHAPTER': core = terms.chapter(n, 'en', cn(n)).toLocaleUpperCase(); break;
    case 'bilingual': core = `第${cn(n)}章 Chapter ${n}`; break;
    case 'custom':
      core = spec.pattern
        .replaceAll('{nn}', String(n).padStart(2, '0'))
        .replaceAll('{n}', String(n))
        .replaceAll('{CN}', cnDigits(n, true))
        .replaceAll('{cn}', cn(n))
        .replaceAll('{roman}', romanUpper(n));
      break;
  }
  return `${spec.prefix}${core}${spec.suffix}`;
}

/** 節標題編號用中文（第一節）還是數字（1.1）。 */
export function headingStyle(spec: NumberingSpec, legacy: ChapterNumbering): 'cn' | 'en' | 'none' {
  if (spec.heading === 'none') return 'none';
  if (spec.heading === 'cn') return 'cn';
  if (spec.heading === 'decimal') return 'en';
  if (spec.format === 'auto') return legacy === 'cn' ? 'cn' : 'en';
  return spec.format === 'cn' || spec.format === 'cn-plain' || spec.format === 'cn-upper' || spec.format === 'bilingual' ? 'cn' : 'en';
}

/**
 * 全書章號：依起始號與重新起算範圍編號。
 * chapters：依冊排好的章節（volume 是冊序），isPart／numbered 判斷是否佔章號。
 */
export function assignNumbers(
  vols: { volumeId?: string; chapters: { id: string; part: boolean; numbered: boolean }[] }[],
  layout: Styled,
): Map<string, number> {
  const out = new Map<string, number>();
  const book = numberingOf(layout);
  let n = book.start - 1;
  for (const v of vols) {
    const vol = numberingOf(layout, v.volumeId ? { volumeId: v.volumeId } : {});
    if (vol.reset === 'volume' || vol.reset === 'part') n = vol.start - 1;
    for (const c of v.chapters) {
      if (c.part) { if (vol.reset === 'part') n = vol.start - 1; continue; }
      if (c.numbered) out.set(c.id, ++n);
    }
  }
  return out;
}
