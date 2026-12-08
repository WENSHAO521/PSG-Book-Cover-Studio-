/** Browser-only integration for the experimental fixed-layout preview.
 * Formal download remains disabled until glyph, rights and reader checks pass. */
import type { Project, Interior } from '../core/types';
import { bookOf, fullTitle } from '../core/project';
import { validateIsbn } from '../core/isbn';
import { LANGUAGES } from '../core/languages';
import { colophonOverflows } from '../core/colophonPage';
import { customFontSig, runTypeset } from './useTypeset';
import { renderLayout } from './styles';
import { fontStack, isRightBound } from './engine';
import { bookLanguage } from './language';
import { scriptTypography } from './scriptTypography';
import { collectEpubFonts } from './epubFonts';
import { buildFixedEpub, collectFixedImages, fixedComposition, fixedFontResources } from './epubFixed';
import { fixedEditorialCss } from './epubFixedCss';
import { checkEpub } from './epubCheck';

export async function buildFixedPreview(project: Project, interior: Interior, volume: number, cover: Uint8Array, alive: () => boolean, progress: (value: number) => void) {
  const layout = renderLayout(interior);
  const book = bookOf(project,volume);
  const composed = await runTypeset(project,interior,volume,customFontSig(layout),alive,progress,'epub');
  if (!alive() || !composed?.result) return null;
  if (colophonOverflows(project,volume,false,'epub')) throw new Error('EPUB 版權頁溢出，請調整版權頁後再預覽。');
  const leaf = fixedComposition(composed.result,layout,{width:book.spec.trimWidth,height:book.spec.trimHeight});
  // KaTeX print CSS and specialized glyphs have not been ported. Refuse an
  // inaccurate preview instead of showing duplicated or invisible formulas.
  if (leaf.pages.some(page => /class="[^"]*\bkatex(?:\s|-|")/.test(page.html))) throw new Error('固定版式公式字體尚未整合，含公式的書稿請暫用流式 EPUB。');
  const images = collectFixedImages(leaf.pages);
  const fonts = fixedFontResources(await collectEpubFonts(images.pages.map(page => page.html), {body:fontStack(layout.bodyFont,layout),heading:fontStack(layout.headFont,layout)}));
  if (!alive()) return null;
  const language = bookLanguage(layout);
  const isbn = validateIsbn(project.volumes[book.volumeIndex]?.epubIsbn ?? '');
  const title = fullTitle(project.content) || project.name;
  const bytes = await buildFixedEpub({
    ...leaf, pages:images.pages, title, identifier:isbn.status === 'valid' ? 'urn:isbn:' + isbn.digits : 'urn:uuid:' + (globalThis.crypto?.randomUUID?.() ?? project.id),
    language:LANGUAGES[language].epub, direction:isRightBound(layout) ? 'rtl' : 'ltr',textDirection:scriptTypography(language).dir,
    cover,css:fixedEditorialCss()+'\n'+fonts.css,assets:[...images.assets,...fonts.assets],fontLicenses:fonts.fontLicenses,
  });
  if (!alive()) return null;
  const check = await checkEpub(bytes,true);
  if (check.errors.length) throw new Error(check.errors.join('；'));
  return {bytes,pages:leaf.pages.map((page,i)=>({path:'OEBPS/text/p'+String(i+1).padStart(5,'0')+'.xhtml',label:page.folio || '#'+(i+1)})),warnings:[...composed.result.warnings,...fonts.warnings,...check.warnings]};
}
