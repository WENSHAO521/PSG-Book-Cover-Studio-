/**
 * 出版模式：
 * - 標準出版：照母版預設整理標點、自動加章號與小標編號（原本的做法）。
 * - 文獻再版：古籍、歷史文獻、學術著作再版與整理本用。原文標點、字形、異體字、繁簡、特殊符號與原有編號一律不動：
 *   關閉自動整理標點、引號不改、不自動加章號與小標編號；繁簡轉換要另外確認。排版只改版面，不改字。
 * - 自訂：各項自己決定（從文獻再版改開任何一項整理功能時自動切到自訂）。
 */
import { layoutFor } from './interior';
import type { EditionMode, Interior, InteriorLayout } from './types';
import type { EditorialStyles, SlotMap } from '../interior/styles/types';

export const EDITION_MODES: { id: EditionMode; label: string; note: string }[] = [
  { id: 'standard', label: '標準出版', note: '採用母版預設的編號；標點與空白整理由原稿排印模式控制。' },
  { id: 'reprint', label: '文獻再版', note: '原文忠實：不改標點、字形、異體字、繁簡與原有編號，只排版面。' },
  { id: 'custom', label: '自訂', note: '自己決定要開哪幾項自動整理。' },
];

export const editionMode = (it: Pick<Interior, 'edition'>): EditionMode => it.edition?.mode ?? 'standard';
export const isReprint = (it: Pick<Interior, 'edition'>) => editionMode(it) === 'reprint';

/** 會改動原文文字的版式設定（文獻再版一律關閉）。 */
type SourceKeys = 'punct' | 'normalizeWhitespace' | 'quotes' | 'chapterNumbering' | 'headingNumbers';
const REPRINT: Pick<InteriorLayout, SourceKeys> = { punct: false, normalizeWhitespace: false, quotes: 'keep', chapterNumbering: 'none', headingNumbers: false };

/** 切換出版模式：文獻再版關閉所有會改字的整理；標準出版恢復母版預設；自訂不動現有設定。 */
export function applyEdition(it: Interior, mode: EditionMode): void {
  it.edition = { mode };
  if (mode === 'reprint') {
    it.layout.manuscriptMode = 'faithful';
    Object.assign(it.layout, REPRINT);
    for (const slot of numberingSlots(it.styles)) {
      const props = slot.props!;
      if (autoChapterNumber(props.format)) props.format = { m: 'set', v: 'none' };
      if (autoHeadingNumber(props.heading)) props.heading = { m: 'set', v: 'none' };
    }
  }
  else if (mode === 'standard') {
    const d = layoutFor(it.layout.template, it.layout.script);
    it.layout.punct = d.punct;
    it.layout.quotes = d.quotes;
    it.layout.chapterNumbering = d.chapterNumbering;
    it.layout.headingNumbers = d.headingNumbers;
  }
}

type PropState = NonNullable<NonNullable<SlotMap['numbering']>['props']>[string] | undefined;
const valueOf = (p: PropState) => (p?.m === 'set' ? p.v : undefined);
/** 編號系統裡會自動加章號的格式（auto 跟隨 chapterNumbering，文獻再版時已是 none） */
const autoChapterNumber = (p: PropState) => { const v = valueOf(p); return typeof v === 'string' && v !== 'auto' && v !== 'none'; };
const autoHeadingNumber = (p: PropState) => { const v = valueOf(p); return v === 'cn' || v === 'decimal'; };

/** 樣式系統各層（全書、分冊、頁面類型、單章）的編號槽 */
function numberingSlots(styles: EditorialStyles | undefined) {
  if (!styles) return [];
  const maps: (SlotMap | undefined)[] = [styles.book, ...Object.values(styles.volumes ?? {}), ...Object.values(styles.pageTypes ?? {}), ...Object.values(styles.chapters ?? {})];
  return maps.flatMap((m) => (m?.numbering?.props ? [m.numbering] : []));
}

/** 文獻再版時哪些設定會改動原文（給品質檢查與版式面板提示用）。編號系統的覆寫也算。 */
export function reprintConflicts(layout: Pick<InteriorLayout, SourceKeys> & { styles?: EditorialStyles }, styles: EditorialStyles | undefined = layout.styles): string[] {
  const out: string[] = [];
  const slots = numberingSlots(styles);
  if (slots.some((s) => autoChapterNumber(s.props!.format))) out.push('編號系統設了章號格式');
  if (slots.some((s) => autoHeadingNumber(s.props!.heading))) out.push('編號系統設了節標題編號');
  if (layout.punct) out.push('自動整理標點已開啟');
  if (layout.normalizeWhitespace) out.push('空白規範化已開啟');
  if (layout.punct && layout.quotes !== 'keep') out.push('引號會被統一');
  if (layout.chapterNumbering !== 'none') out.push('沒有章號的章會自動加章號');
  if (layout.headingNumbers) out.push('小標會自動加編號');
  return out;
}

/** 文獻再版下改了會改字的設定：模式切到自訂（不偷偷改回去，也不讓標籤說謊）。 */
export function touchSourceSetting(it: Interior, key: keyof InteriorLayout): void {
  if (!isReprint(it)) return;
  if (!(key in REPRINT)) return;
  if (reprintConflicts(it.layout).length) it.edition = { mode: 'custom' };
}
