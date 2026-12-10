import type { ChapterStyle, InteriorLayout } from '../core/types';
import { hasOpeningArt, isMasterId, openingOf } from './masters';

/**
 * 章首用哪一套：通用章首樣式，或母版自己的章首。
 * 從排版引擎拆出來，版權頁規則（core/publishingRules）只要這兩個判斷，不必把整個排版引擎（含 KaTeX）拉進書庫首屏。
 */
export const genericOpening = (layout: Pick<InteriorLayout, 'chapterStyle' | 'direction'>) => !!layout.chapterStyle && layout.direction !== 'vertical';

export const usesMasterOpening = (layout: InteriorLayout) =>
  !genericOpening(layout) && isMasterId(layout.template) && layout.direction !== 'vertical' && !!openingOf(layout.template);

/** 章首構圖裡有圖片框的樣式（色帶與色塊也能放圖）。 */
const PICTURE_STYLES = new Set<ChapterStyle['kind']>(['image-top', 'image-bottom', 'image-side', 'background', 'block', 'band']);

/**
 * 章首頁實際放上的圖片：直排章首圖、橫排通用章首樣式的圖、母版章首的自訂插畫；本章章首圖（art）優先。
 * 排版、電子書、權利檢查與快取共用同一個判斷，避免某一處漏掉章首圖。
 * after：圖片排在章名之後（底部圖片構圖）。
 */
export function openingImageOf(
  book: InteriorLayout,
  c: { kind: string; part?: boolean; specialRole?: string; art?: string; verticalImage?: ChapterStyle; chapterStyle?: ChapterStyle | null },
  exists: (id: string) => boolean,
): { id: string; after: boolean } | undefined {
  if (c.verticalImage) {
    const id = c.art || c.verticalImage.imageId;
    return id ? { id, after: c.verticalImage.kind === 'image-bottom' } : undefined;
  }
  if (book.direction === 'vertical') return undefined;
  // 樣式系統可讓本章用自己的章首構圖（null＝本章改用母版章首）
  let layout = book;
  if (c.chapterStyle) layout = { ...book, chapterStyle: c.chapterStyle };
  else if (c.chapterStyle === null) { layout = { ...book }; delete layout.chapterStyle; }
  // 橫排：本章章首圖遺失時沿用全書共用的圖（與排版相同）
  const own = c.art && exists(c.art) ? c.art : undefined;
  const cs = genericOpening(layout) ? layout.chapterStyle : undefined;
  if (cs) {
    const applies = c.part ? cs.parts : c.kind === 'body' && !c.specialRole ? true : cs.matter;
    if (!applies || !PICTURE_STYLES.has(cs.kind)) return undefined;
    const id = own || cs.imageId;
    return id ? { id, after: cs.kind === 'image-bottom' } : undefined;
  }
  if (!usesMasterOpening(layout) || layout.chapterOpening === 'inline' || c.kind !== 'body' || c.part || c.specialRole || !hasOpeningArt(layout.template)) return undefined;
  const id = own || (layout.art?.mode === 'custom' ? layout.art.imageId : undefined);
  return id ? { id, after: false } : undefined;
}
