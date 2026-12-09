import type { FontScript, FontUse, LibraryFont } from './fontLibrary';
import { LANGUAGES, type LanguageTag, type ScriptCode } from './languages';

/** Recommendation is registry metadata, not a test of regional glyph shapes.
 * CJK fonts often share Unicode characters but differ in glyph conventions. */
const SCRIPT: Partial<Record<ScriptCode,FontScript>> = {
  Hant:'hant', Hans:'hans', Jpan:'ja', Kore:'ko', Latn:'latin',
  Arab:'arabic', Hebr:'hebrew', Deva:'deva', Thai:'sea', Mymr:'mymr', Khmr:'khmr', Tibt:'tibt',
};
export function preferredFontScript(language: LanguageTag | undefined): FontScript | undefined {
  return language ? SCRIPT[LANGUAGES[language].script] : undefined;
}
export type FontSuitability = 'preferred' | 'covered' | 'other' | 'unknown';
export function fontSuitability(font: Pick<LibraryFont,'scripts'> | undefined, target: FontScript | undefined): FontSuitability {
  if (!font || !target || !font.scripts.length) return 'unknown';
  if (font.scripts[0]===target) return 'preferred';
  return font.scripts.includes(target) ? 'covered' : 'other';
}
const RANK: Record<FontSuitability,number> = {preferred:0,covered:1,unknown:2,other:3};
export function fontRecommendationRank(font: Pick<LibraryFont,'scripts'|'uses'> | undefined, target: FontScript | undefined, use: FontUse): number {
  return RANK[fontSuitability(font,target)]*2+(font?.uses.includes(use)?0:1);
}
