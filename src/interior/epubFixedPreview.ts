/** Browser-only integration for the fixed-layout EPUB (preview and download share one package).
 * The package is rebuilt from the print composition and audited before it is offered. */
import type { Project, Interior } from '../core/types';
import { bookOf, fullTitle } from '../core/project';
import { validateIsbn, epubIsbnError } from '../core/isbn';
import { formalOutputErrors } from '../core/compliance';
import { assertOnlineFontOutputAllowed } from '../core/fontChecks';
import { linkedRightsErrors } from '../core/publishingRules';
import { fixedRightsReport } from './epubFixedRights';
import { LANGUAGES } from '../core/languages';
import { colophonOverflows } from '../core/colophonPage';
import { customFontSig, onlineTypesetSig, runTypeset } from './useTypeset';
import { renderLayout } from './styles';
import { fontStack, isEnglishLayout, isRightBound } from './engine';
import { epubBookMetadata } from './epub';
import { bookLanguage } from './language';
import { scriptTypography } from './scriptTypography';
import { collectEpubFonts } from './epubFonts';
import { buildFixedEpub, collectFixedImages, fixedComposition, fixedFontResources } from './epubFixed';
import { fixedEditorialCss } from './epubFixedCss';
import { epubSafeFixedStyles } from './epubFixedSafeCss';
import { collectFixedMath } from './epubFixedMath';
import { checkEpub } from './epubCheck';
import { auditFixedEpub } from './epubFixedAudit';
import type { FixedEpubOptions } from './epubFixed';

export async function buildFixedPreview(project: Project, interior: Interior, volume: number, cover: Uint8Array, alive: () => boolean, progress: (value: number) => void) {
  assertOnlineFontOutputAllowed({...project,interior});
  const layout = renderLayout(interior);
  const book = bookOf(project,volume);
  const errors=[...formalOutputErrors(project,'epub',book.volumeIndex),...linkedRightsErrors(project.content.colophon,interior,'epub',book.volumeIndex,project.volumes[book.volumeIndex]?.id)];
  const isbnError=epubIsbnError(project,book.volumeIndex);
  if(isbnError) errors.push(isbnError);
  if(errors.length)throw new Error(errors.join('；'));
  const composed = await runTypeset(project,interior,volume,customFontSig(layout)+'|'+onlineTypesetSig(layout),alive,progress,'epub');
  if (!alive() || !composed?.result) return null;
  if (colophonOverflows(project,volume,false,'epub')) throw new Error('EPUB 版權頁溢出，請調整版權頁後再預覽。');
  const leaf = fixedComposition(composed.result,layout,{width:book.spec.trimWidth,height:book.spec.trimHeight});
  const rights=fixedRightsReport(project.content.colophon,interior,volume,leaf.pages);
  if(rights.errors.length)throw new Error(rights.errors.join('；'));
  const math = await collectFixedMath(leaf.pages);
  if (!alive()) return null;
  // 通過 EPUBCheck：方向寫成 dir 屬性、新選擇器改成頁面上的 class
  const safe = epubSafeFixedStyles(math.css+'\n'+fixedEditorialCss(), leaf.pages);
  const images = collectFixedImages(safe.pages);
  const fonts = fixedFontResources(await collectEpubFonts(images.pages.map(page => page.html), {rules:[],css:'',body:fontStack(layout.bodyFont,layout),heading:fontStack(layout.headFont,layout),fixed:true}));
  if (!alive()) return null;
  const language = bookLanguage(layout);
  const isbn = validateIsbn(project.volumes[book.volumeIndex]?.epubIsbn ?? '');
  const baseTitle = fullTitle(project.content) || project.name;
  const title = book.volumeLabel ? baseTitle + (isEnglishLayout(layout) ? ' ' : '．') + book.volumeLabel : baseTitle;
  const options: FixedEpubOptions = {
    ...leaf, pages:images.pages, title, identifier:isbn.status === 'valid' ? 'urn:isbn:' + isbn.digits : 'urn:uuid:' + (globalThis.crypto?.randomUUID?.() ?? project.id),
    language:LANGUAGES[language].epub, direction:isRightBound(layout) ? 'rtl' : 'ltr',textDirection:scriptTypography(language).dir,
    metadata:epubBookMetadata(project,volume,language),cover,css:safe.css+'\n'+fonts.css,assets:[...images.assets,...fonts.assets,...math.assets],fontLicenses:[...fonts.fontLicenses,...math.fontLicenses],
  };
  const bytes = await buildFixedEpub(options);
  if (!alive()) return null;
  const check = await checkEpub(bytes,true);
  if (check.errors.length) throw new Error(check.errors.join('；'));
  const audit = await auditFixedEpub(bytes,{...options,pages:safe.pages});
  if (!alive()) return null;
  if (audit.length) throw new Error(audit.join('；'));
  return {bytes,pages:leaf.pages.map((page,i)=>({path:'OEBPS/text/p'+String(i+1).padStart(5,'0')+'.xhtml',label:page.folio || '#'+(i+1)})),warnings:[...composed.result.warnings,...rights.warnings,...fonts.warnings,...check.warnings]};
}
