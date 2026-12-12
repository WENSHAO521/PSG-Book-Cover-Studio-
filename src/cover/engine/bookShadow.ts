import type { CoverText } from '../masters/types';
import type { BookShadowSettings } from './coverType';

/** 書影：只取書稿已有的提要或題名，不杜撰古文、不重複填滿空欄。 */
export function bookShadowText(t: CoverText, settings?: BookShadowSettings, quoteFirst = false): string {
  const abstract = t.abstract.join('').trim();
  const title = [t.title, t.subtitle].filter(Boolean).join('　').trim();
  if (settings?.source === 'custom') return settings.text?.trim() ?? '';
  if (settings?.source === 'title') return title;
  if (settings?.source === 'abstract') return abstract;
  const quote = t.quote?.trim();
  return (quoteFirst ? quote || abstract : abstract || quote) || title;
}
