import type { InteriorLayout, ManuscriptMode } from '../core/types';

/** 缺少模式的舊書稿也先保護原稿，不能依母版預設擅自改字。 */
export const manuscriptMode = (layout: Pick<InteriorLayout, 'manuscriptMode'>): ManuscriptMode => layout.manuscriptMode ?? 'faithful';

export function cleanupPolicy(layout: Pick<InteriorLayout, 'manuscriptMode' | 'punct' | 'normalizeWhitespace' | 'autospace'>) {
  const editable = manuscriptMode(layout) !== 'faithful';
  return { punct: editable && layout.punct, whitespace: editable && layout.normalizeWhitespace === true, autospace: layout.autospace };
}
