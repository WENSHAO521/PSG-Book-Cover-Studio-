import type { InteriorLayout } from '../core/types';
import { isMasterId, openingOf } from './masters';

/**
 * 章首用哪一套：通用章首樣式，或母版自己的章首。
 * 從排版引擎拆出來，版權頁規則（core/publishingRules）只要這兩個判斷，不必把整個排版引擎（含 KaTeX）拉進書庫首屏。
 */
export const genericOpening = (layout: Pick<InteriorLayout, 'chapterStyle' | 'direction'>) => !!layout.chapterStyle && layout.direction !== 'vertical';

export const usesMasterOpening = (layout: InteriorLayout) =>
  !genericOpening(layout) && isMasterId(layout.template) && layout.direction !== 'vertical' && !!openingOf(layout.template);
