import { paperColorOf } from './paperColor';
import { CATALOG } from './masters/catalog';
import { bookLanguage, boxTerm, isCjkLanguage, termsOf } from './language';
import { effectiveLeading, scriptFonts, scriptTypography } from './scriptTypography';
import { legacyValue, presetById } from './styles/registry';
import { resolveBookStyles, resolveSlot, styleClasses } from './styles/resolver';
import { MASTER } from './styles/types';
import { chapterEs, pageTypeOf, type ChapterEs } from './styles/apply';
import { formatChapterNumber, headingStyle, numberingOf } from './styles/numbering';
import type { StyleContext } from './styles/resolver';
import { cjkFamilies, latinFamily, latinOnlyFamily } from './fontFaces';
import { familyOf, libraryFont, libraryFontByFamily, snapToWeights, variationSettings, type SlotFont } from '../core/fontLibrary';
import { customFontMeta } from '../core/customFonts';
import { ensureFamilies, onlineFontVersion } from '../core/fontLoader';
import {isOnlineFontId,onlineIdFromFamily} from '../core/onlineFontIdentity';
import {pinnedBookFamily} from '../core/onlineFontReference';
import { diagramText } from './researchDiagram';
/**
 * 內文排版引擎：在畫面外放一張和輸出完全相同的頁面，逐塊放入內容並量測是否超出版心，
 * 放不下就切開段落、表格或程式碼，換到下一欄或下一頁。量測和輸出用同一套 HTML 與 CSS，
 * 螢幕預覽與 PDF 的分頁一致。
 */
import type { Chapter, ChapterKind, FontRole, InteriorImage, InteriorLayout } from '../core/types';
import { markRuns } from './indexer';
import type { TermMatcher } from './indexer';
import type { linkedRights } from '../core/publishingRules';
import { DEFAULT_OPENING_ART, findImage, splitOwnNumber, specialChapterRole, appendixDesignator, type SpecialChapterRole } from '../core/interior';
import { chapterRole, isPartIntroTitle } from '../core/structure';
import { BOX_DEFAULT, NUMBERED_BOXES, parseChapter, runsText } from './markdown';
import { fixRuns, quoteStyleFor } from './typography';
import { cleanupPolicy } from './fidelity';
import { safeFlowCut } from './flowBreak';
import type { PunctOptions } from './typography';
import type { Block, ParsedChapter, Run } from './markdown';
import { blockHTML, blockNoteIds, blockUnits, circled, cnNumber, noteSymbol, esc, headingLabel, nativeAutospace, noteHTML, noteIds, rightsCreditHTML, runsHTML, tableFontPt, textHTML, unitChars, sliceRuns, unitCount, pageRefCode } from './render';
import type { RenderCtx } from './render';
import { ENGLISH_MASTERS, PILOT, isMasterId, masterBodyWeight, masterColumnGap, masterHeadSizes, masterVars, openingDecoHTML } from './masters';
import { chapterStyleDeco, chapterStyleDedicated, chapterStyleForcesDedicated, chapterStyleHead } from './chapterStyle';
import { genericOpening, openingImageOf, usesMasterOpening } from './openingRule';
import { isRedesigned } from './design';
import { DEFAULT_GUJI, GUJI_TEMPLATE, gujiVars } from './guji';
import { resolveEditorialGrid, resolveModularGrid, moduleSpanRect, baselineAdvance, spreadImageGeometry, resolveVerticalGrid } from './masters/gridGeometry';
import { SPECS } from './masters/specs';
import { paletteClass, paletteVars } from './palettes';
import { WORLD_SANS, WORLD_SERIF } from '../core/worldFonts';

// ---------- 字型與頁面變數 ----------

const WORLD: Record<FontRole, readonly string[]> = { serif: WORLD_SERIF, sans: WORLD_SANS, kai: WORLD_SERIF };

/** 字族堆疊：中文書中文字族在前（標點用全形，英數用西文字體），西文模板西文字族在前。 */
export function fontStack(role: FontRole, layout: InteriorLayout): string[] {
  const cjk = cjkFamilies(role, layout);
  const latin = latinFamily(role, layout);
  // 阿拉伯、希伯來、天城、泰緬高棉、藏文的書：該文字的字族最前，其次西文、中日韓（只補夾用的字）
  const own = scriptFonts(bookLanguage(layout), role === 'sans' ? 'sans' : 'serif');
  const list = isEnglishLayout(layout) ? [...own, latin, ...cjk] : layout.latinFont === 'cjk' ? [...cjk, latin] : [latinOnlyFamily(role, layout), ...cjk, latin];
  return [...new Set([...list, ...WORLD[role]])];
}
/** 細宋的字族隔離於已存書稿依賴的 Noto Serif SC 字重之外。 */
const LIGHT_SC = 'PSG Noto Serif SC';
let lightFontCss: Promise<void> | undefined;
function ensureLightFontCss(): Promise<void> {
  return lightFontCss ??= import('./masters/fonts-light.css?inline').then(({ default: css }) => {
    const style = document.createElement('style');
    style.textContent = css.replace(/font-family:\s*(?:["'])?Noto Serif SC(?:["'])?(?=\s*;)/g, 'font-family:"' + LIGHT_SC + '"');
    document.head.append(style);
  }).catch((error: unknown) => {
    lightFontCss = undefined;
    throw error;
  });
}

function bodyFontStack(layout: InteriorLayout): string[] {
  const base = fontStack(layout.bodyFont, layout);
  return layout.script === 'sc' && masterBodyWeight(layout) === 300
    ? base.flatMap((font) => font === 'Noto Serif SC' ? [LIGHT_SC, font] : [font])
    : base;
}
const cssStack = (list: string[], generic: string) => [...list.map((f) => `"${f}"`), generic].join(', ');

/** 扉頁、版權頁獨立選的字體：選的字族在前，缺字退回本書宋體或黑體堆疊。 */
export function slotFamilies(slot: SlotFont | undefined, layout: InteriorLayout): string[] | undefined {
  if (!slot) return undefined;
  const fam = isOnlineFontId(slot.font)?pinnedBookFamily(slot.font,slot.onlinePin):familyOf(slot.font);
  if (!fam) return undefined;
  const base = libraryFont(slot.font)?.base ?? customFontMeta(slot.font)?.base ?? 'serif';
  return [fam, ...fontStack(base === 'sans' ? 'sans' : 'serif', layout)];
}
function slotVars(name: string, slot: SlotFont | undefined, layout: InteriorLayout): Record<string, string> {
  const fams = slotFamilies(slot, layout);
  if (!fams || !slot) return {};
  const lib = libraryFont(slot.font);
  const axes = lib?.axes ?? customFontMeta(slot.font)?.axes;
  const fv = variationSettings(slot.axes, axes);
  const base = lib?.base ?? customFontMeta(slot.font)?.base ?? 'serif';
  return {
    [`--f-${name}`]: cssStack(fams, base === 'sans' ? 'sans-serif' : 'serif'),
    ...(slot.weight ? { [`--fw-${name}`]: String(isOnlineFontId(slot.font)?slot.weight:snapToWeights(slot.weight, lib?.weights ?? customFontMeta(slot.font)?.weights ?? [400], axes?.find((a) => a.tag === 'wght'))) } : {}),
    ...(fv ? { [`--fv-${name}`]: fv } : {}),
  };
}
/** 有獨立字體的頁面加上 class，interior.css 依此覆寫模板字體 */
const slotClass = (layout: InteriorLayout) => (['titlePage', 'colophon'] as const)
  .filter((k) => slotFamilies(layout.fontSlots?.[k], layout))
  .map((k) => ` has-f-${k.toLowerCase()}${layout.fontSlots?.[k]?.weight ? ` has-fw-${k.toLowerCase()}` : ''}`).join('');

export const PX_PER_MM = 96 / 25.4;
export const PX_PER_PT = 96 / 72;

export interface PageSize {
  width: number;
  height: number;
}

/** Horizontal outer note rail, respecting manually selected columns/endnotes.
 * The geometry kernel rejects narrow trims; a warning accompanies the footnote fallback. */
/**
 * 章節實際使用的版式：套用單章欄數例外。只有橫排、改欄數後也不會啟用特殊網格（旁註、側欄、不等寬、十二欄）的母版才允許，
 * 否則預覽樣式與量測會不一致；不允許時回傳全書版式與原因。
 */
export function chapterLayout(layout: InteriorLayout, size: PageSize, opts: { columns?: 1 | 2 } | undefined): { layout: InteriorLayout; refused?: string } {
  const cols = opts?.columns;
  if (!cols || cols === layout.columns) return { layout };
  if (isVertical(layout)) return { layout, refused: '直排書不支援單章改欄數' };
  const next = { ...layout, columns: cols };
  const special = (l: InteriorLayout) => !!(marginGrid(l, size) || caseGrid(l, size) || asymmetricGrid(l, size) || modularGrid(l, size));
  if (special(layout) || special(next)) return { layout, refused: '這款母版的欄位是特殊網格，不支援單章改欄數' };
  return { layout: next };
}

export function marginGrid(layout: InteriorLayout, size: PageSize) {
  const spec = SPECS[layout.template];
  if (isVertical(layout) || layout.columns !== 1 || layout.noteNumbering === 'endnote' || spec?.cols !== 'side') return undefined;
  return resolveEditorialGrid(spec, {
    ...size, margins: { t: layout.marginTop, b: layout.marginBottom, i: layout.marginInner, o: layout.marginOuter },
    outerEdge: 'right', direction: 'horizontal', lineHeightPt: layout.fontSize * leadingOf(layout),
    minBodyWidthMm: 16 * layout.fontSize * 25.4 / 72,
  });
}

/** Case rail is distinct from marginal notes; ordinary footnotes stay below the page. */
export function caseGrid(layout: InteriorLayout, size: PageSize) {
  const spec = SPECS[layout.template];
  if (isVertical(layout) || layout.columns !== 1 || spec?.cols !== 'aside') return undefined;
  return resolveEditorialGrid(spec, {
    ...size, margins: { t: layout.marginTop, b: layout.marginBottom, i: layout.marginInner, o: layout.marginOuter },
    outerEdge: 'right', direction: 'horizontal', lineHeightPt: layout.fontSize * leadingOf(layout),
    minBodyWidthMm: 16 * layout.fontSize * 25.4 / 72,
  });
}
const caseKinds = new Set(['case', 'exercise', 'summary', 'note', 'editor']);
/** Only complete text boxes may float; preserve mixed blocks and all note-bearing text inline. */
export function caseGroup(blocks: Block[], index: number): Block[] | undefined {
  const start = blocks[index];
  if (start?.type !== 'para' || !start.box?.first || start.editorialGroup!==undefined || !caseKinds.has(start.box.kind)) return;
  const group: Block[] = [];
  for (let i = index; i < blocks.length; i++) {
    const b = blocks[i]!;
    if (b.type !== 'para' || b.box?.kind !== start.box.kind || (i !== index && b.box.first)
      || blockNoteIds(b).length || b.box.title?.some(r => r.fn)) return;
    group.push(b);
    if (b.box.last) return group;
  }
}

/** R4 asymmetric flow pilot: Data Studies, seven + five proportional units.
 * No mirroring of flow order. Small trims revert to equal columns and report it. */
export function asymmetricGrid(layout: InteriorLayout, size: PageSize) {
  const spec = SPECS[layout.template];
  if (!PILOT.asymmetric.includes(layout.template) || isVertical(layout) || layout.columns !== 2 || spec?.cols !== 2) return undefined;
  return resolveEditorialGrid({ ...spec, modules: [7, 5] }, {
    ...size, margins: { t: layout.marginTop, b: layout.marginBottom, i: layout.marginInner, o: layout.marginOuter },
    outerEdge: 'right', direction: 'horizontal', lineHeightPt: layout.fontSize * leadingOf(layout),
    minBodyWidthMm: 12 * layout.fontSize * 25.4 / 72,
  });
}

/** Maritime Studies: twelve actual tracks, 8 + 4 flow spans. */
export function modularGrid(layout: InteriorLayout, size: PageSize) {
  const spec = SPECS[layout.template];
  if (!PILOT.modular.includes(layout.template) || isVertical(layout) || layout.columns !== 2 || spec?.cols !== 2) return undefined;
  return resolveModularGrid({
    ...size, margins: { t: layout.marginTop, b: layout.marginBottom, i: layout.marginInner, o: layout.marginOuter },
    outerEdge: 'right', direction: 'horizontal', lineHeightPt: layout.fontSize * leadingOf(layout),
    minBodyWidthMm: 12 * layout.fontSize * 25.4 / 72,
  }, spec.gutter ?? 6, [8, 4]);
}

/** Pilot masters: synchronize body line-box starts, without altering font metrics. */
export function baselineEnabled(layout: InteriorLayout): boolean {
  return !isVertical(layout) && PILOT.baseline.includes(layout.template);
}

/** East Asian pilot uses right-bound horizontal margins and vertical-rl flow. */
export function verticalGrid(layout: InteriorLayout, size: PageSize) {
  if (!isVertical(layout) || !PILOT.verticalGrid.includes(layout.template)) return;
  return resolveVerticalGrid({
    ...size, margins: { t: layout.marginTop, b: layout.marginBottom, i: layout.marginInner, o: layout.marginOuter },
    outerEdge:'left',direction:'vertical',lineHeightPt:layout.fontSize*leadingOf(layout),
    minBodyWidthMm:12*layout.fontSize*25.4/72,
  }, layout.columns, masterColumnGap(layout));
}

/** 整本書共用的 CSS 變數（放在 .ip-book 上）。 */
export function bookVars(layout: InteriorLayout, size: PageSize): Record<string, string> {
  const grid = marginGrid(layout, size);
  const aside = caseGrid(layout, size);
  const asym = asymmetricGrid(layout, size);
  const modular = modularGrid(layout, size);
  const upright = verticalGrid(layout,size);
  return {
    ...(upright?.ok ? { '--vertical-grid-step': `${upright.grid.baselineStepMm}mm`, '--vertical-flow-gap': `${upright.grid.gutterMm}mm`, '--vertical-flow-tracks': `repeat(${layout.columns},minmax(0,1fr))` } : {}),
    ...(modular?.ok ? { '--module-tracks': 'repeat(12,minmax(0,1fr))', '--module-first': '1 / span 8', '--module-second': '9 / span 4', '--module-gap': `${modular.grid.gutterMm}mm`, '--module-rule': `${modular.grid.body[0]!.width + modular.grid.gutterMm / 2}mm` } : {}),
    ...(asym?.ok ? { '--asym-first': `${asym.grid.body[0]!.width}mm`, '--asym-second': `${asym.grid.body[1]!.width}mm`, '--asym-rule': `${asym.grid.body[0]!.width + asym.grid.gutterMm / 2}mm` } : {}),
    ...(aside?.ok && aside.grid.side ? { '--case-width': `${aside.grid.side.rect.width}mm`, '--case-gap': `${aside.grid.gutterMm}mm` } : {}),
    ...(grid?.ok && grid.grid.side ? { '--margin-note-width': `${grid.grid.side.rect.width}mm`, '--margin-note-gap': `${grid.grid.gutterMm}mm` } : {}),
    '--pw': `${size.width}mm`,
    '--ph': `${size.height}mm`,
    '--mt': `${layout.marginTop}mm`,
    '--mb': `${layout.marginBottom}mm`,
    '--mi': `${layout.marginInner}mm`,
    '--mo': `${layout.marginOuter}mm`,
    '--fs': `${layout.fontSize}pt`,
    '--lh': String(leadingOf(layout)),
    ...(isMasterId(layout.template) ? {
      '--body-weight': String(masterBodyWeight(layout)),
      '--col-gap': `${masterColumnGap(layout)}mm`,
    } : {}),
    '--f-body': cssStack(bodyFontStack(layout), layout.bodyFont === 'sans' ? 'sans-serif' : 'serif'),
    '--f-head': cssStack(fontStack(layout.headFont, layout), layout.headFont === 'sans' ? 'sans-serif' : 'serif'),
    '--f-kai': cssStack(fontStack('kai', layout), 'serif'),
    '--f-sans': cssStack(fontStack('sans', layout), 'sans-serif'),
    '--f-mono': '"IBM Plex Mono", "Noto Sans SC", monospace',
    // 括號裡的文字、英文語境的引號
    '--f-paren': layout.parenFont === 'none' ? 'inherit' : cssStack(fontStack(layout.parenFont, layout), layout.parenFont === 'sans' ? 'sans-serif' : 'serif'),
    '--paren-scale': `${layout.parenScale}em`,
    '--f-lq': `"${latinFamily(layout.bodyFont, layout)}", serif`,
    ...slotVars('titlepage', layout.fontSlots?.titlePage, layout),
    ...slotVars('colophon', layout.fontSlots?.colophon, layout),
    ...(isMasterId(layout.template) ? masterVars(layout.template) : {}),
    ...paletteVars(layout),
    '--ip-paper-color': paperColorOf(layout),
    ...(layout.chapterLabelSize ? { '--c-label': `${layout.chapterLabelSize}pt` } : {}),
    ...(layout.chapterTitleSize ? { '--c-title': `${layout.chapterTitleSize}pt` } : {}),
    ...(layout.art && layout.art.opacity < 100 ? { '--art-opacity': String(layout.art.opacity / 100) } : {}),
    ...gujiBookVars(layout, size),
  };
}

/** 古籍刻本（直排）：每頁的半葉版框、界行與版心，依實際邊距與行距畫，文字永遠落在欄線之間 */
function gujiBookVars(layout: InteriorLayout, size: PageSize): Record<string, string> {
  if (layout.template !== GUJI_TEMPLATE || !isVertical(layout)) return {};
  return gujiVars(layout.guji ?? DEFAULT_GUJI, { ...size, marginTop: layout.marginTop, marginBottom: layout.marginBottom, marginInner: layout.marginInner, marginOuter: layout.marginOuter, fontSize: layout.fontSize, leading: leadingOf(layout) });
}

/** 編首語另起一頁（預設）；只有明確選「與編名同頁」才接排在編名下方。 */
export const partIntroOwnPage = (layout: Pick<InteriorLayout, 'partIntro'>) => layout.partIntro !== 'same';
/** 直排只用於中日韓書；其他文字的書即使存了直排設定也照橫排（見 scriptTypography 的限制說明）。 */
export const isVertical = (layout: Pick<InteriorLayout, 'direction'> & Partial<Pick<InteriorLayout, 'language' | 'script'>>) =>
  layout.direction === 'vertical' && (!layout.language || isCjkLanguage(layout.language));

/**
 * 非中日韓的書（西文、俄文、阿拉伯文、印地文、泰文…）：西文字族在前、詞間斷行、不做漢字標點整理，
 * 輔助字樣（續注、見側欄…）用英文而不是中文。主要用語由 TERMS 依語言提供。
 */
/** 右翻書（向右翻頁、奇數頁在左手邊）：中日韓直排，或阿拉伯、波斯、希伯來文等由右至左的書。對頁預覽與 EPUB 翻頁方向用。 */
export const isRightBound = (layout: InteriorLayout) => isVertical(layout) || scriptTypography(bookLanguage(layout)).dir === 'rtl';
export const isEnglishLayout = (layout: Pick<InteriorLayout, 'template'> & Partial<Pick<InteriorLayout, 'language' | 'script'>>) =>
  ENGLISH_MASTERS.has(layout.template) || (!!layout.language && !isCjkLanguage(layout.language));

/** 實際行距倍數：書籍語言的文字系統係數（西文較緊、天城文與藏文較鬆），量測、CSS、網格共用。 */
export const leadingOf = (layout: Pick<InteriorLayout, 'leading' | 'language' | 'script'>) => effectiveLeading(layout.leading, bookLanguage(layout));

/** 文字系統的 class：script-fam-*（cjk、western、arabic、hebrew、indic、sea、tibetan）與由右至左的 is-rtl。 */
const scriptClass = (layout: InteriorLayout) => {
  const t = scriptTypography(bookLanguage(layout));
  return ` script-fam-${t.family}${t.dir === 'rtl' ? ' is-rtl' : ''}${t.tracking ? '' : ' no-tracking'}${t.hyphens ? ' can-hyphen' : ''}`;
};

/**
 * 母版的章首構圖只用在橫排正文章：章首頁獨佔一頁（章名、插畫與裝飾），正文從下一頁起排。
 * 直排書沿用直排底層的章首。
 */
export { usesMasterOpening } from './openingRule';

/** Existing documents retain centered parts unless automatic design is selected. */
export function resolvedPartStyle(layout: Pick<InteriorLayout,'template'|'partStyle'|'direction'> & Partial<Pick<InteriorLayout,'chapterStyle'|'styles'>>): Exclude<NonNullable<InteriorLayout['partStyle']>,'auto'> {
  // 經由統一樣式解析器：舊欄位 partStyle 與 interior.styles 的全書層合併解析
  const slot=resolveSlot({layout:layout as InteriorLayout,styles:layout.styles},'part');
  if(slot.preset!==MASTER){
    const legacy=legacyValue(presetById(slot.preset)?.id??slot.preset,'partStyle');
    if(legacy&&legacy!=='auto')return legacy as Exclude<NonNullable<InteriorLayout['partStyle']>,'auto'>;
    return 'center';
  }
  if(layout.direction==='vertical')return 'center';
  const series=CATALOG.find(c=>c.id===layout.template)?.series;
  switch(series){
    case 'c':return 'left';
    default:return 'center';
  }
}

/** 排印機制需要的 class（各款共用，與外觀無關）。 */
const mechanicsClass = (layout: InteriorLayout) =>
  `${layout.chapterOpening==='inline'&&!isVertical(layout)?' chapter-inline':''} part-${resolvedPartStyle(layout)}${layout.partStyle==='auto'&&!isVertical(layout)?' part-auto':''} script-${layout.script}${layout.justify ? ' is-justify' : ''}${layout.indent ? ' is-indent' : ''}${layout.columnRule === true ? ' has-column-rule' : ''} cols-${layout.columns} folio-${layout.folio} rh-${layout.runningHead}${isVertical(layout) ? ' is-vertical' : ''}${layout.autospace && scriptTypography(bookLanguage(layout)).cjkPunct && bookLanguage(layout) !== 'ko' ? ' is-autospace' : ''}${layout.hyphenate === false ? ' no-hyphen' : ''}${layout.origPages ? ' show-orig' : ''}${isEnglishLayout(layout) ? ' is-latin' : ''} lang-${bookLanguage(layout)}${scriptClass(layout)}${slotClass(layout)}`;

/** 正文模板 3.0：外觀只來自 design/interior/<id>/template.css。 */
const v3BookClass = (layout: InteriorLayout) =>
  `ip-book psg-v3 tpl-${layout.template}${usesMasterOpening(layout) ? ' v3-master-opening' : genericOpening(layout) ? ' has-cs' : ''}${mechanicsClass(layout)}`;

/** 各款都是 3.0 模板；舊模板 ID 在讀檔時已換成新模板（resolveTemplateId）。 */
export const bookClass = (layout: InteriorLayout) => [v3BookClass(layout), paletteClass(layout), styleClasses(resolveBookStyles({ layout, styles: layout.styles }, ['part', 'chapter', 'running', 'paragraph', 'character', 'object']), layout.styles)].filter(Boolean).join(' ');

export const bookLang = (layout: InteriorLayout): string => (ENGLISH_MASTERS.has(layout.template) ? 'en' : bookLanguage(layout));

/** 各字型描述已經載入過的字元：同一個字只載入一次 */
const loadedChars = new Map<string, Set<string>>();
// An overlapping pagination job must also wait for the currently loading font.
const pendingFonts = new Map<string, Promise<unknown>>();

/**
 * 預先下載用到的字型切片，量測才準。
 * 只把還沒載入過的字交給 document.fonts.load：一章幾萬字時，每次重排都整章丟進去會卡住主執行緒好幾百毫秒，
 * 打字時每停一下就頓一次。
 */
export async function loadFonts(layout: InteriorLayout, text: string, inlineFamilies: string[] = []): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  const bodyWeight = masterBodyWeight(layout);
  if (bodyWeight === 300 && layout.script === 'sc') await ensureLightFontCss().catch(() => undefined);
  const size = `${layout.fontSize}pt`;
  const unique = new Set(text || '永');
  const jobs: Promise<unknown>[] = [];
  const roles = new Set<FontRole>([layout.bodyFont, layout.headFont, 'kai', 'sans']);
  if (layout.parenFont !== 'none') roles.add(layout.parenFont);
  const want = (font: string, chars: Iterable<string>) => {
    const onlineIds=[...font.matchAll(/"(PSG Online [^"]+)"/g)].map(m=>onlineIdFromFamily(m[1]!)).filter((id):id is string=>!!id);
    const key=onlineIds.length?font+'|'+onlineIds.map(id=>onlineFontVersion(id)).join(','):font;
    let seen=loadedChars.get(key);
    if(!seen)loadedChars.set(key,(seen=new Set()));
    let fresh = '';
    for (const ch of chars) if (!seen.has(ch)) { seen.add(ch); fresh += ch; }
    const previous = pendingFonts.get(key);
    if (!fresh) {
      if (previous) jobs.push(previous);
      return;
    }
    const load=document.fonts.load(font,fresh).then(faces=>{if(onlineIds.length&&!faces.length)for(const ch of fresh)seen.delete(ch);}).catch(()=>{for(const ch of fresh)seen.delete(ch);});
    const pending = previous ? Promise.all([previous,load]) : load;
    pendingFonts.set(key,pending);
    jobs.push(pending);
    void pending.then(() => { if (pendingFonts.get(key) === pending) pendingFonts.delete(key); });
  };
  // 字體庫「用到才載入」的字族：先插入樣式表，下面的 document.fonts.load 才找得到它們
  const slotFams = (['titlePage', 'colophon'] as const).map((k) => slotFamilies(layout.fontSlots?.[k], layout)?.[0]).filter((f): f is string => !!f);
  const pinnedRoles=[...new Set([...roles].flatMap(r=>fontStack(r,layout)).filter(f=>!!onlineIdFromFamily(f)))];
  await ensureFamilies([...[...roles].flatMap((r) => fontStack(r, layout).slice(0, 4)), ...pinnedRoles, ...slotFams, ...inlineFamilies]);
  for(const fam of pinnedRoles)for(const weight of new Set([400,700,bodyWeight]))want(`${weight} ${size} "${fam}"`,unique);
  for (const fam of [...slotFams, ...inlineFamilies]) for (const weight of [400, 700]) want(`${weight} ${size} "${fam}"`, unique);
  for(const k of ['titlePage','colophon'] as const){
    const slot=layout.fontSlots?.[k];const fam=slotFamilies(slot,layout)?.[0];
    if(slot&&isOnlineFontId(slot.font)&&fam&&slot.weight)want(`${slot.weight} ${size} "${fam}"`,unique);
  }
  // Wait for separate italic and bold-italic resources before measuring.
  for (const fam of inlineFamilies) {
    if (!libraryFontByFamily(fam)?.italic) continue;
    for (const weight of [400, 700]) want(`italic ${weight} ${size} "${fam}"`, unique);
  }
  for (const role of roles) {
    const families = fontStack(role, layout).slice(0, 4);
    for (const weight of [400, 700]) want(`${weight} ${size} ${families.map((f) => `"${f}"`).join(', ')}`, unique);
  }
  if (bodyWeight === 300) {
    const family = layout.script === 'sc' ? LIGHT_SC : 'Noto Serif TC';
    for (const weight of [300, 400, 700]) want(`${weight} ${size} "${family}"`, unique);
  }
  want(`400 ${size} "IBM Plex Mono"`, 'abc');
  await Promise.all(jobs);
}

// ---------- 章節預處理 ----------

export interface PreparedChapter {
  specialRole?: SpecialChapterRole;
  id: string;
  kind: ChapterKind;
  /** 編首頁：不佔章號，標題排成整頁 */
  part?: boolean;
  /** 正文章序（1 起），書前書後為 0 */
  number: number;
  label: string;
  title: string;
  titleRuns: Run[];
  /** 原稿把章號與章名寫在同一行時，保留那一行的文字及空白。 */
  sourceTitle?: Run[];
  credits?: string[];
  blocks: Block[];
  notes: Map<string, Run[]>;
  warnings: string[];
  text: string;
  /** 自動整理的標點處數 */
  fixes: number;
  /** 章名後的 {#錨點}，頁碼交叉引用找章首頁用 */
  titleId?: string;
  /** 章名後的 {= 副語言章名}，雙語目錄用 */
  titleAlt?: string;
  /** 本章自己的章首圖（圖片庫 ID） */
  artImage?: string;
  /** 樣式系統解析出的本章樣式（章首／編首 class、節標題與次級標題 class、本章章首構圖） */
  es?: ChapterEs;
}

const CN_NUM = '[一二三四五六七八九十百零〇两兩]+';
/** 作者自己寫在小標前的編號：第一節、一、（一）、(1)、1.、1.2、①、A. 等；有的話不再加自動編號，免得印成「一、一、」。 */
const OWN_HEADING_NUM = new RegExp([
  `第\\s*(?:${CN_NUM}|\\d+)\\s*[節节章條条款項项部]`,
  `${CN_NUM}\\s*[、．.]`,
  `[（(]\\s*(?:${CN_NUM}|\\d+|[a-zA-Z])\\s*[）)]`,
  `\\d+(?:\\.\\d+)+\\.?(?=[\\s\\u3000])`,
  `\\d+\\s*[、．.](?!\\d)`,
  `\\d+(?=[\\s\\u3000])(?!\\s*[年月日%％])`,
  '[①-⑳⑴-⒇]',
  '[A-Za-z][.、．](?=\\s)',
].map((x) => `(?:${x})`).join('|').replace(/^/, '^(?:') + ')');
export const hasOwnHeadingNumber = (text: string) => OWN_HEADING_NUM.test(text.trim().replace(/^[\s\u3000]+/, ''));

/** 去掉 runs 開頭的 n 個字（作者自寫的章號），保留後面的公式、粗體等格式。 */
function dropLeading(runs: Run[], n: number, trimGap = true): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (n > 0 && !r.fn && !r.ix && r.math === undefined && r.wari === undefined && r.ruby === undefined) {
      const cs = [...r.t];
      const k = Math.min(n, cs.length);
      n -= k;
      const t = cs.slice(k).join('').replace(n === 0 && trimGap ? /^[\s\u3000]+/ : /^/, '');
      if (t) out.push({ ...r, t });
      continue;
    }
    if (n > 0 && (r.math !== undefined || r.wari !== undefined || r.ruby !== undefined)) n -= runsText([r]).length;
    else out.push(r);
  }
  return out;
}

/** 圖號、表號與小標編號；排版與交叉引用共用，編號規則只寫一次。 */
/** 章號文字：經由編號系統（沒設定時與舊版 chapterLabel 相同）。 */
export function chapterNumberLabel(layout: InteriorLayout, n: number, ctx: StyleContext = {}): string {
  return formatChapterNumber(n, numberingOf(layout, ctx), layout.chapterNumbering, termsOf(layout), cnNumber);
}

export function makeLabeler(kind: ChapterKind, number: number, layout: InteriorLayout, appendix?: string, part = false): (b: Block) => Block {
  const hStyle = headingStyle(numberingOf(layout), layout.chapterNumbering);
  const en = isEnglishLayout(layout);
  const terms = termsOf(layout);
  let fig = 0;
  let tbl = 0;
  const boxes: Partial<Record<string, number>> = {};
  let eq = 0;
  const counters = [0, 0, 0];
  const namespace = appendix ?? (number > 0 && layout.chapterNumbering !== 'none' ? String(number) : '');
  const prefix = namespace ? `${namespace}-` : '';
  return (b) => {
    if (b.type === 'diagram') {
      fig++;
      return { ...b, label: `${terms.figure} ${prefix}${fig}${terms.labelDot ? '.' : ''}` };
    }
    if (b.type === 'figure') {
      fig++;
      return { ...b, label: b.own ?? `${terms.figure} ${prefix}${fig}${terms.labelDot ? '.' : ''}` };
    }
    if (b.type === 'table') {
      tbl++;
      return { ...b, label: b.own ?? `${terms.table} ${prefix}${tbl}${terms.labelDot ? '.' : ''}` };
    }
    if (b.type === 'math' && b.id) {
      eq++;
      return { ...b, label: `(${namespace ? `${namespace}.` : ''}${eq})` };
    }
    if (b.type === 'para' && b.box?.first) {
      // 非中文書：稿件寫的是中文別名（如沿用中文模板的「::: 定義」）或沒寫名稱時，改用該語言的名稱
      const lang = bookLanguage(layout);
      const zhWord = !b.box.word || /[\u3400-\u9fff]/.test(b.box.word);
      const word = (!isCjkLanguage(lang) && zhWord ? boxTerm(lang, b.box.kind) : undefined) ?? ((en && zhWord ? '' : b.box.word) || BOX_DEFAULT[b.box.kind][en ? 2 : layout.script === 'sc' ? 1 : 0]);
      if (!NUMBERED_BOXES.includes(b.box.kind)) return { ...b, box: { ...b.box, label: word } };
      const n = (boxes[b.box.kind] = (boxes[b.box.kind] ?? 0) + 1);
      return { ...b, box: { ...b.box, label: `${word} ${namespace ? `${namespace}.` : ''}${n}` } };
    }
    if (b.type === 'heading' && part && isPartIntroTitle(runsText(b.runs))) return { ...b, num: undefined };
    if (b.type === 'heading' && isRedesigned(layout.template) && (b.level===2 || b.level===3) && !b.num) {
      const text=runsText(b.runs);
      const authored=OWN_HEADING_NUM.exec(text);
      if(authored && text.slice(authored[0].length).trim() && !b.runs.some(r=>r.fn || r.ix || r.math!==undefined || r.wari!==undefined || r.ruby!==undefined)) {
        if(layout.headingNumbers){const i=b.level-2;counters[i]=(counters[i]??0)+1;for(let j=i+1;j<counters.length;j++)counters[j]=0;}
        const preserveGap = !cleanupPolicy(layout).whitespace;
        const runs = dropLeading(b.runs, authored[0].length, !preserveGap);
        return {...b,num:authored[0],runs,...(preserveGap && /^[\p{White_Space}]/u.test(runs[0]?.t ?? '') ? { authoredGap: true } : {})};
      }
    }
    if (b.type === 'heading' && layout.headingNumbers) {
      const i = b.level - 2;
      counters[i] = (counters[i] ?? 0) + 1;
      for (let j = i + 1; j < counters.length; j++) counters[j] = 0;
      if (hasOwnHeadingNumber(runsText(b.runs))) return b;
      if (hStyle === 'none') return b;
      return { ...b, num: appendix ? `${appendix}.${counters.slice(0,i+1).join('.')}` : headingLabel(kind === 'body' ? number : 0, counters, b.level, hStyle, layout.script) };
    }
    return b;
  };
}

/** 交叉引用的錨點：{#名稱} → 印出來的文字（圖 2-1、表 3-2、第一節、第三章）。 */
export function collectAnchors(chapters: Chapter[], numbers: Map<string, number>, layout: InteriorLayout, volumeIds?: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  const en = isEnglishLayout(layout);
  for (const ch of chapters) {
    const parsed = parseChapter(ch.md);
    const number = numbers.get(ch.id) ?? 0;
    const { own, label: chLabel } = resolveChapterName(ch, number, layout, parsed.titleText, { volumeId: volumeIds?.[ch.volume] });
    if (parsed.titleId) out.set(parsed.titleId, chLabel || (en ? parsed.titleText : `「${own?.title || parsed.titleText}」`));
    const label = makeLabeler(ch.kind, number, layout, appendixDesignator(parsed.titleText), chapterRole(ch) === 'part');
    for (const raw of parsed.blocks) {
      const b = label(raw);
      if (!('id' in b) || !b.id) continue;
      if (b.type === 'figure' || b.type === 'diagram' || b.type === 'table') out.set(b.id, (b.label ?? '').replace(/\.$/, ''));
      else if (b.type === 'para' && b.box?.first) out.set(b.id, b.box.label ?? b.box.word);
      else if (b.type === 'math') out.set(b.id, en ? `Eq. ${b.label ?? ''}` : `式${(b.label ?? '').replace('(', '（').replace(')', '）')}`);
      else if (b.type === 'heading') out.set(b.id, b.num ? b.num.replace(/[、.]$/, '') : en ? runsText(b.runs) : `「${runsText(b.runs)}」`);
    }
  }
  return out;
}

const PAGE_WORD = /^(?:頁|页|page|p)$/i;

/**
 * 把稿件裡的 [@名稱] 換成錨點的編號；找不到的換成「??」並記下。程式碼裡的不換。
 * [@名稱:頁] 換成該處所在頁的頁碼（分頁後填入）；pages 為 false（EPUB 沒有頁碼）時改印錨點編號。
 */
export function resolveRefs(md: string, anchors: Map<string, string>, missing: string[] = [], pages = true): string {
  if (!md.includes('[@')) return md;
  return md.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/).map((part, i) =>
    i % 2 ? part : part.replace(/\[@([^\s\]]+)\]/g, (_, full: string) => {
      // 錨點名稱本身可以有冒號（{#eq:名稱}）；整串不是錨點、結尾是「:頁」時才算頁碼引用
      const tail = /^(.+):([^:]+)$/.exec(full);
      const kind = !anchors.has(full) && tail && PAGE_WORD.test(tail[2]!) ? tail[2] : undefined;
      const id = kind !== undefined ? tail![1]! : full;
      const v = anchors.get(id);
      if (v === undefined) missing.push(id);
      if (kind !== undefined && v !== undefined) return pages ? pageRefCode(id) : v;
      return v ?? `??${id}`;
    })).join('');
}

/** 分頁後：找出每個錨點（id 屬性）所在頁的頁碼，填進 [@名稱:頁] 的佔位。找不到的填「??」。 */
export function fillPageRefs<P extends { html?: string; span?: string; frames: string[][]; aside?: string[]; notes: string[]; folio?: string }>(volumes: { pages: P[] }[]): { pages: P[] }[] {
  const has = (p: P) => [p.html ?? '', p.span ?? '', ...p.frames.flat(), ...(p.aside ?? []), ...p.notes].some((h) => h.includes('ip-pref'));
  if (!volumes.some((v) => v.pages.some(has))) return volumes;
  const where = new Map<string, string>();
  for (const v of volumes) for (const p of v.pages) {
    const text = [p.html ?? '', p.span ?? '', ...p.frames.flat(), ...(p.aside ?? [])].join('');
    for (const m of text.matchAll(/\sid="([^"]+)"/g)) {
      const id = m[1]!.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      if (!where.has(id)) where.set(id, p.folio ?? '');
    }
  }
  const fill = (h: string) => h.includes('ip-pref') ? h.replace(/<span class="ip-pref" data-ref="([^"]*)">000<\/span>/g, (_, raw: string) => {
    const id = raw.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    return `<span class="ip-pref" data-ref="${raw}">${esc(where.get(id) || '??')}</span>`;
  }) : h;
  return volumes.map((v) => ({ ...v, pages: v.pages.map((p) => has(p) ? { ...p, ...(p.html !== undefined ? { html: fill(p.html) } : {}), ...(p.span !== undefined ? { span: fill(p.span) } : {}), frames: p.frames.map((f) => f.map(fill)), ...(p.aside ? { aside: p.aside.map(fill) } : {}), notes: p.notes.map(fill) } : p) }));
}

/** 依版式整理一章解析結果的標點與中英混排（就地修改），回傳修改處數。文獻再版（punct 關閉）時不動任何字。 */
export function fixParsed(parsed: ParsedChapter, layout: Pick<InteriorLayout, 'punct' | 'quotes' | 'script' | 'autospace' | 'language' | 'manuscriptMode' | 'normalizeWhitespace'>): number {
  let fixes = 0;
  // 韓文用半形標點、詞間有空格：中文標點整理與中英間距都不適用
  // 只有中文、日文做漢字標點整理（韓文用半形標點；其他文字照原稿）
  const policy = cleanupPolicy(layout);
  const punct = policy.punct && scriptTypography(bookLanguage(layout)).cjkPunct && bookLanguage(layout) !== 'ko';
  if (punct || policy.whitespace) {
    const opt: PunctOptions = { quotes: quoteStyleFor(layout.quotes, layout.script), autospace: policy.autospace, punct, normalizeWhitespace: policy.whitespace };
    const fix = (runs: Run[]) => {
      const r = fixRuns(runs, opt);
      fixes += r.fixes;
      return r.runs;
    };
    parsed.title = fix(parsed.title);
    parsed.titleText = runsText(parsed.title).trim();
    parsed.blocks = parsed.blocks.map((b): Block => {
      if (b.type === 'parallel') return { ...b, left: fix(b.left), right: fix(b.right) };
      if (b.type === 'para' && b.box?.title) return { ...b, runs: fix(b.runs), box: {...b.box,title:fix(b.box.title)} };
      if (b.type === 'para' || b.type === 'heading') return { ...b, runs: fix(b.runs) };
      if(b.type==='figure'&&b.record)return {...b,caption:fix(b.caption),record:{...b.record,rows:b.record.rows.map(([k,v])=>[fix(k),fix(v)])}};
      if (b.type === 'figure' || b.type === 'diagram') return { ...b, caption: fix(b.caption) };
      if (b.type === 'table') return { ...b, caption: fix(b.caption), head: b.head?.map(fix) ?? null, rows: b.rows.map((r) => r.map(fix)), ...(b.note ? { note: b.note.map(fix) } : {}) };
      return b;
    });
    for (const [id, runs] of parsed.notes) parsed.notes.set(id, fix(runs));
  }
  return fixes;
}

/** Shared chapter naming policy for manuscript UI and publication output.
 * The authored heading is never rewritten; only derived display metadata is returned. */
export function resolveChapterName(ch: Chapter, number: number, layout: InteriorLayout, sourceTitle: string, scope?: { volumeId?: string }) {
  const own = splitOwnNumber(sourceTitle);
  const part = chapterRole(ch) === 'part';
  const specialRole = !own && !part ? specialChapterRole(sourceTitle) : undefined;
  const label = own ? own.label : ch.kind === 'body' && !part && !specialRole ? chapterNumberLabel(layout, number, { chapterId: ch.id, volumeId: scope?.volumeId }) : '';
  const title = own ? own.title : sourceTitle || ch.importTitle || (isEnglishLayout(layout) ? 'Untitled' : '未命名章節');
  return { own, part, specialRole, label, title, display: own ? sourceTitle : [label, title].filter(Boolean).join(isEnglishLayout(layout) ? ' ' : '\u3000') };
}

export function prepareChapter(ch: Chapter, number: number, layout: InteriorLayout, images: InteriorImage[], terms: TermMatcher | null = null,
  rights?: ReturnType<typeof linkedRights>, scope?: { volumeId?: string }): PreparedChapter {
  const parsed = parseChapter(ch.md);
  // 詞表裡的詞自動加上索引標記（正文、標題、圖表說明與注釋）
  if (terms) {
    parsed.blocks = parsed.blocks.map((b): Block => {
      if (b.type === 'parallel') return { ...b, left: markRuns(b.left, terms), right: markRuns(b.right, terms) };
      if (b.type === 'para' && b.box?.title) return { ...b, runs: markRuns(b.runs, terms), box: {...b.box,title:markRuns(b.box.title,terms)} };
      if (b.type === 'para' || b.type === 'heading') return { ...b, runs: markRuns(b.runs, terms) };
      if(b.type==='figure'&&b.record)return {...b,caption:markRuns(b.caption,terms),record:{...b.record,rows:b.record.rows.map(([k,v])=>[markRuns(k,terms),markRuns(v,terms)])}};
      if (b.type === 'figure' || b.type === 'diagram') return { ...b, caption: markRuns(b.caption, terms) };
      if (b.type === 'table') return { ...b, caption: markRuns(b.caption, terms), head: b.head?.map((c) => markRuns(c, terms)) ?? null, rows: b.rows.map((r) => r.map((c) => markRuns(c, terms))), ...(b.note ? { note: b.note.map((n) => markRuns(n, terms)) } : {}) };
      return b;
    });
    for (const [id, runs] of parsed.notes) parsed.notes.set(id, markRuns(runs, terms));
  }
  // 先標索引再整理標點：詞表照稿件原文比對，標點整理不會讓索引詞對不上
  // 標點與中英混排整理（只影響排版結果，不改稿件）
  const fixes = fixParsed(parsed, layout);
  const { own, part, specialRole, label, title } = resolveChapterName(ch, number, layout, parsed.titleText, scope);
  const keepTitle = !cleanupPolicy(layout).whitespace || !!(own && !own.title);
  const warnings: string[] = [];
  const titleRuns = markRuns(own ? dropLeading(parsed.title, parsed.titleText.length - own.title.length) : parsed.title, terms);
  if (!parsed.titleText) warnings.push(`有一章沒有章名（第一行寫「# 章名」）`);
  const labeler = makeLabeler(ch.kind, number, layout, appendixDesignator(parsed.titleText), part);
  // 參考文獻：段落用懸掛縮排
  const isRefs = specialRole==='bibliography' || /^(文獻|文献)$/.test(title.trim());
  // 編首語另頁：編名獨占一頁，後面的文字從下一頁開始
  if (part && partIntroOwnPage(layout) && parsed.blocks.length) parsed.blocks.unshift({ type: 'pagebreak', force: true });
  const blocks = parsed.blocks.map((b): Block => {
    if (isRefs && b.type === 'para' && !b.role) return { ...b, role: 'ref' };
    if (b.type === 'figure') {
      const image = findImage(images, b.src);
      if (!image) warnings.push(`「${title}」引用的圖片「${b.src}」還沒上傳`);
      const credits = image && rights?.image.get(image.id);
      if (credits?.length) return labeler({ ...b, credits });
    }
    return labeler(b);
  });
  for (const b of blocks) {
    for (const id of blockNoteIds(b)) if (!parsed.notes.has(id)) warnings.push(`「${title}」的注釋 [^${id}] 沒有內容`);
  }
  for (const id of noteIds(parsed.title)) if (!parsed.notes.has(id)) warnings.push(`「${title}」的注釋 [^${id}] 沒有內容`);
  const text = [title, label, ...blocks.map((b) => (b.type === 'diagram' ? runsText(b.caption)+diagramText(b.graph).join('')+(b.label??'') : b.type === 'parallel' ? runsText(b.left) + runsText(b.right) + '原文譯文译文SourceTranslation' : b.type === 'para' ? runsText(b.runs) + (b.box?.first ? `${b.box.label ?? ''}${runsText(b.box.title ?? [])}（）∎ · 續续 (continued)` : '') : b.type === 'heading' ? runsText(b.runs) : b.type === 'table' ? [b.caption, ...(b.head ?? []), ...b.rows.flat(), ...(b.note ?? [])].map(runsText).join('') : b.type === 'figure' ? runsText(b.caption) + (b.label ?? '') + (b.record?.rows.flat().map(runsText).join('')??'') : '')), ...[...parsed.notes.values()].map(runsText)].join('');
  const credits = rights?.chapter.get(ch.id);
  const creditText = [...(credits ?? []), ...blocks.flatMap((b) => b.type === 'figure' ? b.credits ?? [] : [])].join('');
  const es = chapterEs(layout, { chapterId: ch.id, pageType: pageTypeOf(ch.kind, specialRole === 'appendix'), ...(scope?.volumeId ? { volumeId: scope.volumeId } : {}) }, part, ch.kind !== 'body' || !!specialRole);
  const openingImageId = openingImageOf(layout, { kind: ch.kind, part, specialRole, art: ch.opts?.art, verticalImage: es.verticalImage, chapterStyle: es.chapterStyle }, (id) => images.some((i) => i.id === id))?.id;
  if (openingImageId && !images.some(i => i.id === openingImageId)) warnings.push(`「${title}」的章首圖片已遺失`);
  const artCredits = openingImageId ? rights?.image.get(openingImageId) ?? [] : [];
  const allCredits = [...(credits ?? []), ...artCredits];
  return { id: ch.id, kind: ch.kind, ...(Object.keys(es).length ? { es } : {}), ...(part ? { part } : {}), ...(specialRole ? {specialRole} : {}), ...(parsed.titleId ? { titleId: parsed.titleId } : {}), ...(parsed.titleAlt ? { titleAlt: parsed.titleAlt } : {}), ...(ch.opts?.art ? { artImage: ch.opts.art } : {}), number, label, title, titleRuns, ...(own && keepTitle ? { sourceTitle: parsed.title } : {}), credits: allCredits.length ? allCredits : undefined, blocks, notes: parsed.notes, warnings, text: text + creditText + artCredits.join(''), fixes };
}

/** Native vertical color-band/block openings use a separate page. */
export function verticalOpeningDedicated(c: PreparedChapter, layout: InteriorLayout): boolean {
  return isVertical(layout) && !c.part && (!!c.es?.verticalImage || (c.kind === 'body' && !c.specialRole && /\bes-CH-(?:07|09)\b/.test(c.es?.head ?? '')));
}

/** 章首頁的標題區與裝飾層（插畫、色帶、大數字）。排版與樣式挑選器的縮圖共用。 */
export function openingPage(c: PreparedChapter, layout: InteriorLayout, images: InteriorImage[], label?: (id: string) => string): { span: string; deco?: string } {
  const masterOpening = usesMasterOpening(layout) && layout.chapterOpening !== 'inline' && c.kind === 'body' && !c.part && !c.specialRole;
  const cs = genericOpening(layout) ? layout.chapterStyle : undefined;
  const styled = cs && (c.part ? cs.parts : c.kind === 'body' && !c.specialRole ? true : cs.matter) ? cs : undefined;
  const styledHead = styled ? chapterStyleHead(styled, layout.chapterTitleSize ?? (isMasterId(layout.template) ? masterHeadSizes(layout.template).title : undefined), layout.chapterLabelSize ?? (isMasterId(layout.template) ? masterHeadSizes(layout.template).label : undefined)) : undefined;
  const out: { span: string; deco?: string } = { span: chapterHeadHTML(c, isVertical(layout), styledHead, label) };
  // 本章章首圖：換掉全書共用的章首插畫或通用章首圖片
  const ownArt = c.artImage ? images.find((i) => i.id === c.artImage) : undefined;
  const verticalImage = isVertical(layout) ? c.es?.verticalImage : undefined;
  if (verticalImage) {
    const artId = c.artImage || verticalImage.imageId;
    const img = artId ? images.find(i => i.id === artId) : undefined;
    const pos = verticalImage.kind;
    const pic = img ? `<img class="ip-vimage-art" src="${esc(img.src)}" alt="" style="object-fit:${verticalImage.fit};opacity:${verticalImage.opacity / 100}"/>` : '';
    out.span = `<div class="ip-vimage-opening ${esc(pos)}${img ? '' : ' no-art'}" style="--vi-ratio:${verticalImage.imageSize}%;--vi-top:${Math.min(35, verticalImage.top)}%">${pic}<div class="ip-vimage-heading">${out.span}</div></div>`;
    return out;
  }
  const num = layout.chapterNumbering === 'none' || !c.label ? 0 : c.number;
  if (masterOpening) {
    const art = ownArt ? { ...(layout.art ?? DEFAULT_OPENING_ART), mode: 'custom' as const, imageId: ownArt.id } : layout.art;
    out.deco = openingDecoHTML(layout.template, num, c.label, art, art?.mode === 'custom' && art.imageId ? images.find((i) => i.id === art.imageId) : undefined);
  }
  if (styled) out.deco = chapterStyleDeco(ownArt ? { ...styled, imageId: ownArt.id } : styled, num, images);
  return out;
}

export function chapterHeadHTML(c: PreparedChapter, vertical = false, styleIn?: { cls: string; style: string }, label?: (id: string) => string): string {
  const style = c.es?.head || c.es?.headVars ? { cls: [styleIn?.cls, c.es.head].filter(Boolean).join(' '), style: [styleIn?.style, c.es.headVars].filter(Boolean).join(';') } : styleIn;
  const n = c.label && !c.sourceTitle ? `<p class="ip-cnum"><span class="ip-cnum-t">${textHTML(c.label, vertical)}</span><span class="ip-cnum-n">${c.number > 0 ? String(c.number).padStart(2, '0') : esc(c.label)}</span></p>` : '';
  const titleRuns = c.sourceTitle ?? c.titleRuns;
  const title = titleRuns.length ? runsHTML(titleRuns, label, vertical, { paren: false, space: false }) : textHTML(c.title, vertical);
  return `<header class="ip-chead kind-${c.part ? 'part' : c.kind}${c.specialRole ? ' matter-'+c.specialRole : ''}${style ? ` ${style.cls}" style="${style.style}` : ''}"${c.titleId ? ` id="${esc(c.titleId)}"` : ''}>${n}<h1 class="ip-ctitle">${title}</h1>${rightsCreditHTML(c.credits)}<span class="ip-corn" aria-hidden="true"></span></header>`;
}

// ---------- 頁面資料 ----------

export type PageKind = 'opening' | 'body' | 'blank' | 'title' | 'colophon' | 'toc' | 'toc-first' | 'index' | 'index-first';

export interface PageData {
  kind: PageKind;
  span?: string;
  frames: string[][];
  notes: string[];
  /** Outer note rail, measured and rendered using the same grid. */
  marginNotes?: boolean;
  /** Dedicated overflow-note leaf, following the physical reference page. */
  noteContinuation?: boolean;
  /** Consecutive pair; composition aligns source to verso independently of folio. */
  facing?: 'source' | 'translation';
  /** Separate physical leaves of one continuous logical image. */
  spread?: 'left' | 'right';
  /** The case rail contains original manuscript blocks, never sample text. */
  caseRail?: boolean;
  aside?: string[];
  /** 整頁自訂內容（扉頁、版權頁） */
  html?: string;
  /** 章首構圖的裝飾層（插畫、色帶、大數字），放在頁面座標上 */
  deco?: string;
  chapter?: string;
  /** 編首頁與編首語各頁：模板的編首語樣式（底色、邊線）跨頁延續 */
  partIntro?: boolean;
  /** 編首語的第一頁：只在這頁開頭留上邊距 */
  partStart?: boolean;
  /** 編首語的最後一頁：只在這頁收尾線 */
  partEnd?: boolean;
  overflow?: boolean;
  /** 書末空白紙（含補成偶數的那一頁）：品質檢查不當成「連續空白頁」 */
  endLeaf?: boolean;
  /** 書前空白紙：品質檢查不當成「連續空白頁」，也不計頁碼 */
  frontLeaf?: boolean;
}

export interface HeadingMark {
  level: 1 | 2 | 3;
  text: string;
  num: string;
  /** 在本章第幾頁（0 起） */
  page: number;
  /** 編名（目錄裡排得比章名醒目） */
  part?: boolean;
  partIntro?: boolean;
  /** 副語言標題（作者寫在標題後的 {= …}），雙語目錄用 */
  alt?: string;
}

export interface ChapterLayout {
  pages: PageData[];
  headings: HeadingMark[];
  warnings: string[];
}

// ---------- 量測 ----------

/** 扉頁自動適配的最小比例，與封面自適應的流式文字下限一致 */
/** 扉頁書名區縮字下限：一般 0.6，容量規則（小開本、長書名）放寬到 0.5 */
export const TITLE_FIT_FLOOR = 0.5;
/** 扉頁副書名、作者、出版社的縮字下限：次要文字本來就小，只在書名縮到下限仍放不下時才縮，最多到 0.8 */
export const SECONDARY_FIT_FLOOR = 0.8;

export class Measurer {
  readonly host: HTMLDivElement;
  private page!: HTMLDivElement;
  frames: HTMLDivElement[] = [];
  notes!: HTMLDivElement;
  aside!: HTMLElement | null;
  readonly lineH: number;
  /** 直排：欄內由右而左排，溢出看左邊界 */
  readonly vertical: boolean;
  /** 版式與開本的簽名：同一簽名量出來的結果可以共用 */
  readonly sig: string;
  readonly marginalGrid: ReturnType<typeof marginGrid>;
  readonly caseGrid: ReturnType<typeof caseGrid>;
  readonly asymmetricGrid: ReturnType<typeof asymmetricGrid>;
  readonly modularGrid: ReturnType<typeof modularGrid>;
  readonly baseline: boolean;
  readonly verticalGrid: ReturnType<typeof verticalGrid>;

  constructor(layout: InteriorLayout, size: PageSize) {
    this.sig = JSON.stringify([layout, size]);
    this.marginalGrid = marginGrid(layout, size);
    this.caseGrid = caseGrid(layout, size);
    this.asymmetricGrid = asymmetricGrid(layout, size);
    this.modularGrid = modularGrid(layout, size);
    this.baseline = baselineEnabled(layout);
    this.verticalGrid = verticalGrid(layout,size);
    this.vertical = isVertical(layout);
    this.host = document.createElement('div');
    this.host.className = 'ip-measure';
    this.host.setAttribute('aria-hidden', 'true');
    const book = document.createElement('div');
    book.className = bookClass(layout);
    book.lang = bookLang(layout);
    for (const [k, v] of Object.entries(bookVars(layout, size))) book.style.setProperty(k, v);
    this.host.appendChild(book);
    document.body.appendChild(this.host);
    this.lineH = layout.fontSize * PX_PER_PT * leadingOf(layout);
    this.book = book;
  }
  private book: HTMLDivElement;

  /** Use the same book variables, fonts and page classes as final print.
   * Keep the active measurement page intact. */
  specialOverflow(html: string, kind: 'title'|'colophon', recto: boolean): boolean {
    const page=document.createElement('div');
    page.className='ip-page '+(recto?'is-recto':'is-verso')+' kind-'+kind;
    page.innerHTML='<div class="ip-body ip-special">'+html+'</div>';
    this.book.append(page);
    try {
      const body=page.firstElementChild as HTMLElement;
      let bounds:{left:number;right:number;top:number;bottom:number}=body.getBoundingClientRect();
      if(body.scrollHeight>body.clientHeight+1||body.scrollWidth>body.clientWidth+1)return true;
      // 有版框的扉頁（古籍等）：文字要留在版框的內距以內，不能壓到框線
      const frame=kind==='title'?body.querySelector<HTMLElement>(':scope > .ip-title'):null;
      if(frame){
        const cs=getComputedStyle(frame);
        if(parseFloat(cs.borderTopWidth)>0&&parseFloat(cs.borderLeftWidth)>0){
          const r=frame.getBoundingClientRect(), n=(v:string)=>parseFloat(v)||0;
          bounds={left:r.left+n(cs.borderLeftWidth)+n(cs.paddingLeft),right:r.right-n(cs.borderRightWidth)-n(cs.paddingRight),top:r.top+n(cs.borderTopWidth)+n(cs.paddingTop),bottom:r.bottom-n(cs.borderBottomWidth)-n(cs.paddingBottom)};
        }
      }
      return Array.from(body.querySelectorAll<HTMLElement>('.ip-t-main,.ip-t-sub,.ip-t-vol,.ip-t-authors,.ip-t-pub,.ip-title-presentation.is-custom :is(.ip-pr-main,.ip-pr-signature,.ip-pr-msg,.ip-pr-to,.ip-pr-from,.ip-pr-date,.ip-pr-msg p,.ip-pr-hand)')).some(el=>{
        const box=el.getBoundingClientRect();
        // 緬、藏、阿拉伯等文字的上下標、疊字會伸出行框；只把超過半個字高的溢出算作超版
        const ink=parseFloat(getComputedStyle(el).fontSize)*0.5||1;
        return box.left<bounds.left-1||box.right>bounds.right+1||box.top<bounds.top-1||box.bottom>bounds.bottom+1||el.scrollHeight>el.clientHeight+ink||el.scrollWidth>el.clientWidth+1;
      });
    } finally {page.remove();}
  }

  /** 扉頁、半書名頁放不下時的共用適配：版式（邊框、留白、位置）不動。
   * 先只縮書名（最小 TITLE_FIT_FLOOR），副書名、作者、出版社保持原字級，免得次要文字縮到太小、整頁失衡；
   * 書名縮到下限仍放不下，才把其餘各行一起縮（最小 SECONDARY_FIT_FLOOR）；再放不下就全部按同一比例縮到下限。
   * 仍放不下就照實標示超版，不裁字、不硬縮。贈書頁有自己的構圖與提示，不在這裡處理。 */
  fitTitle(html: string, recto: boolean): { html: string; scale: number; overflow: boolean } {
    if (!this.specialOverflow(html, 'title', recto)) return { html, scale: 1, overflow: false };
    if (!/^\s*<div class="ip-title[ "]/.test(html) || html.includes('ip-title-presentation')) return { html, scale: 1, overflow: true };
    const at = (k: number, k2: number) => html.replace(/^(\s*<div class="ip-title)([^"]*)"/, `$1$2 is-fit" style="--ip-title-fit:${k};--ip-title-fit2:${k2}"`);
    const over = (k: number, k2: number) => this.specialOverflow(at(k, k2), 'title', recto);
    // 每次對半，六次後誤差小於 1%
    const search = (lo: number, test: (k: number) => boolean) => {
      let hi = 1;
      for (let i = 0; i < 6; i++) { const mid = (lo + hi) / 2; if (test(mid)) hi = mid; else lo = mid; }
      return Math.floor(lo * 1000) / 1000;
    };
    const F = TITLE_FIT_FLOOR, F2 = SECONDARY_FIT_FLOOR;
    if (!over(F, 1)) { const k = search(F, (k) => over(k, 1)); return { html: at(k, 1), scale: k, overflow: false }; }
    if (!over(F, F2)) { const k2 = search(F2, (k2) => over(F, k2)); return { html: at(F, k2), scale: F, overflow: false }; }
    if (over(F, F)) return { html, scale: 1, overflow: true };
    const k = search(F, (k) => over(k, k));
    return { html: at(k, k), scale: k, overflow: false };
  }

  /** Check the actual decorated or in-flow chapter header on its final leaf.
   * Artwork can extend into trim margins; text cannot extend outside trim. */
  openingOverflow(html: string): boolean {
    const wrapper=document.createElement('div');
    wrapper.innerHTML=html;
    const page=wrapper.firstElementChild as HTMLElement|null;
    if(!page)return false;
    this.book.append(page);
    try{
      const head=page.querySelector<HTMLElement>('.ip-chead');
      // 3.0 母版可把編章標題排進版口色帶，只要不超出成品尺寸
      const limit=page.classList.contains('has-deco')||this.book.classList.contains('psg-v3')?page:page.querySelector<HTMLElement>('.ip-body');
      if(!head||!limit)return false;
      const bounds=limit.getBoundingClientRect();
      const artwork = page.querySelector<HTMLElement>('.psg-art.is-custom');
      if (artwork && page.closest('.psg-v3')) {
        // 只比對實際的章號與章名文字；章首標題容器常用上邊距讓出插畫位置，容器本身會蓋到插畫
        const a=artwork.getBoundingClientRect();
        const texts=Array.from(head.querySelectorAll<HTMLElement>('.ip-ctitle,.ip-cnum-t,.ip-cnum-n')).filter(el=>el.getClientRects().length);
        if(texts.some(el=>{const h=el.getBoundingClientRect();return a.left<h.right && a.right>h.left && a.top<h.bottom && a.bottom>h.top;}))return true;
        if(a.left<bounds.left-1||a.right>bounds.right+1||a.top<bounds.top-1||a.bottom>bounds.bottom+1)return true;
      }
      const outside = (box: DOMRect) => box.left<bounds.left-1||box.right>bounds.right+1||box.top<bounds.top-1||box.bottom>bounds.bottom+1;
      // The heading box can fit while a long unbreakable run, credit, or
      // vertical chapter label extends past trim. Check actual text fragments,
      // not decorative giant numerals or the artwork container itself.
      const textElements = Array.from(head.querySelectorAll<HTMLElement>('.ip-ctitle,.ip-cnum-t,.ip-cnum-n,.ip-rights-credit'));
      textElements.push(...Array.from(page.querySelectorAll<HTMLElement>('.psg-deco .psg-vtext')));
      if (outside(head.getBoundingClientRect())) return true;
      const range = document.createRange();
      return textElements.some(el=>{
        // The off-screen measurement host itself uses visibility:hidden.
        // Its geometry remains valid; display:none produces no layout rects.
        if(!el.getClientRects().length)return false;
        if(outside(el.getBoundingClientRect()))return true;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for(let node=walker.nextNode();node;node=walker.nextNode()){
          const parent=node.parentElement;
          if(!parent||!parent.getClientRects().length)continue;
          range.selectNodeContents(node);
          if(Array.from(range.getClientRects()).some(r=>r.width>0&&r.height>0&&outside(r)))return true;
        }
        return false;
      });
    }finally{page.remove();}
  }

  reset(kind: PageKind, cols: number, span?: string, marginNotes = false, caseRail = false, extra = '') {
    this.book.innerHTML = `<div class="ip-page is-recto kind-${kind}${extra}"><div class="ip-body${marginNotes ? ' is-margin-notes' : ''}${caseRail ? ' is-case-rail' : ''}"><div class="ip-span">${span ?? ''}</div><div class="ip-cols">${'<div class="ip-frame"></div>'.repeat(cols)}</div>${caseRail ? '<aside class="ip-aside"></aside>' : ''}<div class="ip-notes"></div></div></div>`;
    this.page = this.book.firstElementChild as HTMLDivElement;
    this.frames = [...this.page.querySelectorAll<HTMLDivElement>('.ip-frame')];
    this.notes = this.page.querySelector('.ip-notes')!;
    this.aside = this.page.querySelector('.ip-aside');
  }

  /** 量測頁加上 class（編首語最後一段的收尾線要算進高度） */
  pageClass(cls: string) {
    this.page.classList.add(cls);
  }

  /** 頁首跨欄區（章首標題、跨欄表格） */
  get span(): HTMLDivElement {
    return this.page.querySelector('.ip-span')!;
  }

  /** 版心在排列方向上的長度（橫排為高，直排為寬） */
  get bodySize(): number {
    const b = this.page.querySelector<HTMLElement>('.ip-body')!;
    return this.vertical ? b.clientWidth : b.clientHeight;
  }

  append(parent: HTMLElement, html: string): HTMLElement | null {
    if (!html) return null;
    parent.insertAdjacentHTML('beforeend', html);
    const element = parent.lastElementChild as HTMLElement;
    if ((this.baseline || this.verticalGrid?.ok) && this.page.classList.contains('kind-body') && parent.classList.contains('ip-frame')) {
      const body = this.page.querySelector<HTMLElement>('.ip-body')!;
      const e = element.getBoundingClientRect(), origin = body.getBoundingClientRect();
      const offsetOf = () => {
        const r = element.getBoundingClientRect();
        return this.vertical ? origin.right - r.right : r.top - origin.top;
      };
      let advance = baselineAdvance(this.vertical ? origin.right - e.right : e.top - origin.top, this.lineH);
      if (advance > 0) {
        // 上一塊的下邊距會與加大的上邊距合併（margin collapsing），加完重新量，最多補三次
        let margin = parseFloat(this.vertical ? getComputedStyle(element).marginBlockStart : getComputedStyle(element).marginTop) || 0, total = 0;
        for (let i = 0; i < 3 && advance > 0; i++) {
          margin += advance; total += advance;
          element.style.setProperty(this.vertical ? 'margin-block-start' : 'margin-top', `${margin.toFixed(4)}px`, 'important');
          advance = baselineAdvance(offsetOf(), this.lineH);
        }
        element.dataset.baselineAdvance = total.toFixed(4);
      }
    }
    return element;
  }

  marginNotesFit(): boolean {
    if (!this.notes.parentElement?.classList.contains('is-margin-notes')) return true;
    const last = this.notes.lastElementChild;
    return !last || last.getBoundingClientRect().bottom <= this.notes.getBoundingClientRect().bottom + 0.5;
  }

  useFootnotes(): void {
    this.notes.parentElement?.classList.remove('is-margin-notes');
  }

  /** 第 upto 欄以前（含）的內容都在欄內，頁面也沒有被注釋撐破。 */
  fits(upto: number): boolean {
    if (!this.marginNotesFit()) return false;
    if (this.aside && (this.aside.scrollHeight > this.aside.clientHeight + 1 || this.aside.scrollWidth > this.aside.clientWidth + 1)) return false;
    const body = this.notes.parentElement;
    if (body && !this.vertical && this.notes.childElementCount && this.notes.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom + 0.5) return false;
    for (let j = 0; j <= upto; j++) {
      const f = this.frames[j]!;
      const last = f.lastElementChild as HTMLElement | null;
      if (!last) continue;
      if (this.vertical ? last.offsetLeft < -0.5 : last.offsetTop + last.offsetHeight > f.clientHeight + 0.5) return false;
    }
    return true;
  }

  remaining(fi: number): number {
    const f = this.frames[fi]!;
    const last = f.lastElementChild as HTMLElement | null;
    if (this.vertical) return last ? last.offsetLeft : f.clientWidth;
    return f.clientHeight - (last ? last.offsetTop + last.offsetHeight : 0);
  }

  /** 元素在排列方向上的厚度（橫排為高，直排為寬）。 */
  blockSize(el: HTMLElement | null): number {
    if (!el) return 0;
    return this.vertical ? el.offsetWidth : el.offsetHeight;
  }

  destroy() {
    this.host.remove();
  }
}

// ---------- 分頁 ----------

/** 橫排：元素裡的公式（KaTeX 不可斷開的段落）右緣超出欄框，表示縮到下限仍放不下。直排不檢查。 */
function mathOverflow(el: HTMLElement, frame: HTMLElement): boolean {
  if (frame.closest('.is-vertical')) return false;
  const right = frame.getBoundingClientRect().right + 1;
  for (const b of el.querySelectorAll('.katex-html > .base, .katex-html > .tag')) if (b.getBoundingClientRect().right > right) return true;
  return false;
}

interface BalanceRange { block: Extract<Block,{type:'para'}>; from:number; to:number }
interface Slice { html: string; noteIds: string[]; boxGroup?: number; balanceRange?: BalanceRange; /** 段落的最後一段：放入時檢查段末短尾行 */ tail?: boolean }

const RUNT_SKIP = /[\s\u00a0\u2060\u3000、。，．：；！？）」』】〕〉》（「『【〔〈《“”‘’…—–\-·,.;:!?()[\]{}'"]/;
const CJK_CHAR = /[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/;
/**
 * 段末短尾行：最後一行只有一個漢字（或西文只剩一個不足四字母的詞）。注號、標點不算字。
 * 以字的位置分行（橫排看上下、直排看左右），只看最後一行，不必走完整段。
 */
export function isRuntTail(el: HTMLElement, vertical: boolean): boolean {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let n; (n = walker.nextNode() as Text | null); ) {
    if (n.parentElement?.closest('.ip-fnref, .ip-mk, .ip-box-l, .ip-box-t, .katex, sup, rt')) continue;
    texts.push(n);
  }
  const range = document.createRange();
  let line: number | undefined;
  let size = 0;
  let count = 0;
  let cjk = false;
  let lastText = '';
  for (let t = texts.length - 1; t >= 0; t--) {
    const s = texts[t]!.data;
    for (let i = s.length - 1; i >= 0; i--) {
      const ch = s[i]!;
      if (/\s/.test(ch)) { if (line !== undefined) lastText = ' ' + lastText; continue; }
      range.setStart(texts[t]!, i); range.setEnd(texts[t]!, i + 1);
      const r = range.getClientRects()[0];
      if (!r || !r.width) continue;
      const key = vertical ? r.left + r.width / 2 : r.top + r.height / 2;
      if (line === undefined) { line = key; size = vertical ? r.width : r.height; }
      else if (Math.abs(key - line) > size * 0.6) {
        // 上面還有一行才算短尾行（單行段落不處理）
        return cjk ? count <= 1 : count > 0 && !lastText.trim().includes(' ') && count <= 3;
      }
      lastText = ch + lastText;
      if (RUNT_SKIP.test(ch)) continue;
      count++;
      if (CJK_CHAR.test(ch)) cjk = true;
      if (count > 3) return false;
    }
  }
  return false;
}

/** 排一章（同步）。 */
export function paginateChapter(c: PreparedChapter, m: Measurer, layout: InteriorLayout, images: InteriorImage[]): ChapterLayout {
  const g = paginateSteps(c, m, layout, images);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}

/** 讓出主執行緒（比 setTimeout(0) 快，不受 4ms 下限影響）；共用一個 MessageChannel，不留下沒關的連接埠 */
let yieldChannel: MessageChannel | null = null;
const yieldWaiters: (() => void)[] = [];
const yieldToMain = () => new Promise<void>((resolve) => {
  if (!yieldChannel) {
    yieldChannel = new MessageChannel();
    yieldChannel.port1.onmessage = () => yieldWaiters.shift()?.();
  }
  yieldWaiters.push(resolve);
  yieldChannel.port2.postMessage(null);
});

/**
 * 排一章，每排約 budget 毫秒就讓出主執行緒，打字、捲動不會被長章節卡住。
 * alive() 回傳 false（稿件又改了）就中途放棄，回傳 null。
 */
export async function paginateChapterAsync(c: PreparedChapter, m: Measurer, layout: InteriorLayout, images: InteriorImage[], alive: () => boolean, budget = 10): Promise<ChapterLayout | null> {
  const g = paginateSteps(c, m, layout, images);
  let t = performance.now();
  let r = g.next();
  while (!r.done) {
    if (performance.now() - t > budget) {
      await yieldToMain();
      if (!alive()) return null;
      t = performance.now();
    }
    r = g.next();
  }
  return r.value;
}

function* paginateSteps(c: PreparedChapter, m: Measurer, layout: InteriorLayout, images: InteriorImage[]): Generator<void, ChapterLayout> {
  const cols = layout.columns;
  const en = isEnglishLayout(layout);
  const pages: PageData[] = [];
  // 編首語各頁帶模板的編首語樣式；量測頁照實際位置加上「第一頁」（開頭留白）與「最後一段」（收尾線）
  let partTail = false;
  const partCls = () => !c.part ? '' : ' is-part-leaf' +
    (pages.some((p) => p.partIntro && p.frames.some((f) => f.length)) ? '' : ' is-part-first') + (partTail ? ' is-part-last' : '');
  const headings: HeadingMark[] = [{ level: 1, text: c.title, num: c.label, page: 0, ...(c.part ? { part: true } : {}), ...(c.specialRole === 'part-intro' ? {partIntro:true} : {}), ...(c.titleAlt ? { alt: c.titleAlt } : {}) }];
  const warnings = [...c.warnings];
  const balanceRanges=new WeakMap<PageData,BalanceRange[]>();
  // Track actual authored box groups, not their display names. Repeated
  // headings are pagination metadata and never become manuscript text.
  const boxGroups = new Map<Block,{id:number;label:string;title:string}>();
  const lastBoxPage = new Map<number,PageData>();
  let activeBox: {id:number;label:string;title:string} | undefined;
  let boxSequence = 0;
  const mixedGroups = new Map<number,{id:number;label:string;title:string}>();
  for(const block of c.blocks){
    if(block.type!=='para'||!block.box){
      const group=block.editorialGroup===undefined?undefined:mixedGroups.get(block.editorialGroup);
      if(group&&['table','figure','math','code','rule'].includes(block.type))boxGroups.set(block,group);
      continue;
    }
    if(block.box.first){
      activeBox={id:++boxSequence,label:block.box.label??block.box.word,title:runsText((block.box.title??[]).filter(run=>!run.fn&&!run.ix))};
    }
    if(activeBox&&block.editorialGroup!==undefined)mixedGroups.set(block.editorialGroup,activeBox);
    if(activeBox&&block.role!=='blank')boxGroups.set(block,activeBox);
    if(block.box.last)activeBox=undefined;
  }
  if (m.verticalGrid && !m.verticalGrid.ok) warnings.push('「'+c.title+'」直排行盒網格空間不足；保留原有直排。');
  if (m.modularGrid && !m.modularGrid.ok) warnings.push(`「${c.title}」十二欄模組空間不足（${m.modularGrid.reason}）；使用等寬雙欄。`);
  if (m.asymmetricGrid && !m.asymmetricGrid.ok) warnings.push(`「${c.title}」不等寬雙欄空間不足（${m.asymmetricGrid.reason}）；使用等寬雙欄。`);
  const hasCases = c.kind === 'body' && !c.part && c.blocks.some((_, i) => !!caseGroup(c.blocks, i));
  if (hasCases && m.caseGrid && !m.caseGrid.ok) warnings.push(`「${c.title}」側欄網格無法套用（${m.caseGrid.reason}）；案例保留正文。`);
  if (m.marginalGrid && !m.marginalGrid.ok) warnings.push(`「${c.title}」旁註網格無法套用（${m.marginalGrid.reason}）；保留頁下注。`);
  let page!: PageData;
  let fi = 0;
  const chapterNotes = new Map<string, number>();
  const deferred: Block[] = [];

  // 注釋編號：頁下注每頁重新編號、每章連續，或章末尾注（每章連續）
  const continuous = layout.noteNumbering !== 'page';
  const endnotes = layout.noteNumbering === 'endnote';
  const placedNotes = new Set<string>();
  let pageNoteOrder: string[] = [];
  // 每頁重新編號的注號：圈碼①②，或英式符號 * † ‡ §（母版 noteMarks）
  const pageMark = SPECS[layout.template]?.noteMarks === 'symbols' ? noteSymbol : circled;
  const makeLabel = (pending: string[]) => Object.assign((id: string) => {
    if (continuous) {
      const n = chapterNotes.get(id) ?? chapterNotes.size + 1 + [...new Set(pending.filter((x) => !chapterNotes.has(x)))].indexOf(id);
      return String(n);
    }
    const idx = pageNoteOrder.indexOf(id);
    if (idx >= 0) return pageMark(idx + 1);
    return pageMark(pageNoteOrder.length + 1 + [...new Set(pending.filter((x) => !pageNoteOrder.includes(x)))].indexOf(id));
  }, { sourceNoteIds: true as const });
  const vertical = isVertical(layout);
  const deco = { paren: layout.parenFont !== 'none' && bookLanguage(layout).startsWith('zh'), space: layout.autospace && scriptTypography(bookLanguage(layout)).cjkPunct && bookLanguage(layout) !== 'ko' && !nativeAutospace(), hyphen: layout.hyphenate !== false && !isEnglishLayout(layout) };
  // 表格可用的行長（以表格字計），第一次開頁後量一次
  let tableMeasure: number | undefined;
  const headCls = c.es?.section || c.es?.subhead ? { 2: c.es.section, 3: c.es.subhead, 4: c.es.subhead } : undefined;
  const ctxFor = (pending: string[]): RenderCtx => ({ images, script: layout.script, en, continued: termsOf(layout).continued, label: makeLabel(pending), vertical, deco, tableMeasure, ...(headCls ? { headCls } : {}) });
  const updateTableMeasure = () => {
    const f = m.frames[fi];
    const px = f ? (vertical ? f.clientHeight : f.clientWidth) : 0;
    if (px > 0) tableMeasure = px / (tableFontPt(layout.fontSize) * PX_PER_PT);
  };
  const newNotes = (ids: string[]) => [...new Set(ids)].filter((id) => (continuous ? !placedNotes.has(id) : !pageNoteOrder.includes(id)));
  type NotePlan = { first: string; continuations: string[]; failed?: boolean };
  const notePlans = new Map<string, NotePlan>();
  const pendingNotePages: string[] = [];
  const continuedLabel = en ? 'Note continued' : layout.script === 'tc' ? '續注' : '续注';
  const nextLabel = en ? ' (see continuation pages)' : layout.script === 'tc' ? '（見續注頁）' : '（见续注页）';
  // Probe in the existing full-width span; the initial note may instead use
  // the real marginal rail width. No probe mutates the committed page data.
  const notePlan = (id: string, label: string): NotePlan => {
    const rail = page.marginNotes && m.marginalGrid?.ok ? m.marginalGrid.grid.side?.rect.width : undefined;
    const key = JSON.stringify([id,label,rail ?? 0,page.kind]);
    const cached = notePlans.get(key);
    if (cached) return cached;
    const runs = c.notes.get(id) ?? [{ t: '（注釋內容缺漏）' }];
    const ctx = { ...ctxFor([]), label: () => '' };
    const original = noteHTML(label,runs,ctx,id);
    const ordinary: NotePlan = { first: original, continuations: [] };
    if (vertical || endnotes || c.kind !== 'body' || c.part) return ordinary;
    const body = m.span.parentElement!.getBoundingClientRect();
    const width = rail ?? body.width / PX_PER_MM;
    const limit = m.bodySize * (rail ? .70 : .28);
    const measure = (html: string, mm: number, inRail = false) => {
      const node = m.append(m.span,'<div class="ip-notes ip-note-probe'+(inRail?' is-note-rail':'')+'" style="width:'+mm+'mm;box-sizing:border-box">'+html+'</div>');
      const style = node ? getComputedStyle(node) : undefined;
      const h = (node?.getBoundingClientRect().height ?? 0) + (parseFloat(style?.marginTop ?? '0') || 0) + (parseFloat(style?.marginBottom ?? '0') || 0);
      const wide = !!node && (node.scrollWidth > node.clientWidth + 1 || mathOverflow(node,node));
      node?.remove();
      return wide ? Infinity : h;
    };
    const store = (plan: NotePlan) => { notePlans.set(key,plan); return plan; };
    if (measure(original,width,!!rail) <= limit) return store(ordinary);
    const total = unitCount(runs);
    const block: Block = { type:'para',runs };
    const firstHTML = (n: number) => noteHTML(label,sliceRuns(runs,0,n),ctx,id).replace(/<\/span><\/p>$/, '<span class="ip-note-next">'+esc(nextLabel)+'</span></span></p>');
    const maximum = (from: number, fit: (n:number)=>boolean) => {
      let lo=0,hi=total-from;
      while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(fit(mid))lo=mid;else hi=mid-1;}
      return lo ? adjustBreak(block,from,lo) : 0;
    };
    const firstCount = maximum(0,n=>measure(firstHTML(n),width,!!rail)<=limit);
    if (!firstCount || firstCount>=total || measure(firstHTML(firstCount),width,!!rail)>limit) return store({...ordinary,failed:true});
    const continuations:string[] = [];
    const fullWidth = body.width/PX_PER_MM;
    let from=firstCount;
    while(from<total){
      if(continuations.length>=256)return store({...ordinary,failed:true});
      const part=continuations.length+1;
      const content=(n:number)=>'<section class="ip-note-continuation" data-note-part="'+part+'"><p class="ip-note-cont-title">'+esc(continuedLabel+' '+label+' · '+part)+'</p>'+noteHTML(label,sliceRuns(runs,from,from+n),ctx,id)+'</section>';
      const count=maximum(from,n=>measure(content(n),fullWidth)<=m.bodySize-m.lineH);
      if(!count||measure(content(count),fullWidth)>m.bodySize-m.lineH)return store({...ordinary,failed:true});
      continuations.push('<div class="ip-notes ip-note-cont-page">'+content(count)+'</div>');
      from+=count;
    }
    return store({first:firstHTML(firstCount),continuations});
  };
  const notesHTML = (ids: string[]) => {
    if (endnotes) return [];
    const label = makeLabel(ids);
    return newNotes(ids).map(id => notePlan(id,label(id)).first);
  };
  const commitNotes = (ids: string[], plans?: NotePlan[]) => {
    const label = makeLabel(ids);
    let planIndex = 0;
    for (const id of newNotes(ids)) {
      if (!endnotes) {
        const plan = plans?.[planIndex++] ?? notePlan(id,label(id));
        pendingNotePages.push(...plan.continuations);
        if (plan.failed) warnings.push('「'+c.title+'」長注無法安全切分，請拆分不可分割內容。');
      }
      placedNotes.add(id);
      pageNoteOrder.push(id);
      if (!chapterNotes.has(id)) chapterNotes.set(id, chapterNotes.size + 1);
    }
  };

  // Wide tables and display equations retain source order. A full-width
  // fragment is measured together with its actual first-note fragments.
  let spanMeasure: number | undefined;
  const spanSlice = (b: Block, from=0, to=Infinity): Slice => {
    const keep=tableMeasure;
    tableMeasure=spanMeasure;
    try{return sliceOf(b,from,to,from>0,to<blockUnits(b));}
    finally{tableMeasure=keep;}
  };
  const trySpan = (s: Slice, commit=false, force=false): boolean => {
    // Called only on a fresh body leaf: rollback is safe and changes no
    // committed note numbering or continuation queue.
    m.reset(page.kind,cols,s.html,page.marginNotes,page.caseRail,partCls());
    const plans=endnotes?[]:newNotes(s.noteIds).map(id=>notePlan(id,makeLabel(s.noteIds)(id)));
    const notes=plans.map(plan=>plan.first);
    for(const h of notes)m.append(m.notes,h);
    const body=m.span.parentElement!.getBoundingClientRect();
    const inside=(node:Element)=>{
      const rect=node.getBoundingClientRect();
      return rect.left>=body.left-1&&rect.right<=body.right+1&&rect.top>=body.top-1&&rect.bottom<=body.bottom+1;
    };
    const spanBox=m.span.getBoundingClientRect(),noteBox=m.notes.getBoundingClientRect();
    const separated=!notes.length||page.marginNotes||(vertical?spanBox.left>=noteBox.right-1:spanBox.bottom<=noteBox.top+1);
    const fits=m.fits(cols-1)&&separated&&inside(m.span)&&(!notes.length||inside(m.notes))&&
      (vertical?m.span.scrollHeight<=m.span.clientHeight+1:m.span.scrollWidth<=m.span.clientWidth+1)&&
      !mathOverflow(m.span,m.span)&&
      Array.from(m.span.querySelectorAll('table')).every(inside);
    if(commit&&(fits||force)){
      page.span=s.html;
      page.notes.push(...notes);
      commitNotes(s.noteIds,plans);
      if(!fits){
        page.overflow=true;
        warnings.push(`「${c.title}」第 ${pages.length} 頁跨欄內容或注釋超出版心；請拆分過大的資料列或公式。`);
      }
      return fits;
    }
    m.reset(page.kind,cols,page.span,page.marginNotes,page.caseRail,partCls());
    return fits;
  };
  const flushNotePages = () => {
    for(const html of pendingNotePages.splice(0)) pages.push({kind:'body',span:html,frames:[[]],notes:[],chapter:c.id,noteContinuation:true});
  };
  const startPage = (opening: boolean) => {
    flushNotePages();
    const titleIds = opening ? noteIds(c.sourceTitle ?? c.titleRuns) : [];
    const op = opening ? openingPage(c, layout, images, makeLabel(titleIds)) : undefined;
    page = { kind: opening ? 'opening' : 'body', span: op?.span, frames: Array.from({ length: cols }, () => []), notes: [], chapter: c.id, ...(c.part ? { partIntro: true } : {}) };
    if (op?.deco !== undefined) page.deco = op.deco;
    // 旁註欄母版：章題與正文同頁時，章首頁的正文也排在同一條主欄、注釋放旁註欄，全章行長一致
    if (c.kind === 'body' && !c.part && m.marginalGrid?.ok && !titleIds.length) page.marginNotes = true;
    if (!opening && hasCases && m.caseGrid?.ok) { page.caseRail = true; page.aside = []; }
    pages.push(page);
    pageNoteOrder = [];
    m.reset(page.kind, cols, page.span, page.marginNotes, page.caseRail, partCls());
    if (titleIds.length) {
      const plans = endnotes ? [] : newNotes(titleIds).map((id) => notePlan(id, makeLabel(titleIds)(id)));
      const notes = plans.map((plan) => plan.first);
      notes.forEach((html) => m.append(m.notes, html));
      page.notes.push(...notes);
      commitNotes(titleIds, plans);
      if (!m.fits(cols - 1)) { page.overflow = true; warnings.push(`「${c.title}」章名注釋超出版心，請調整章首或注釋。`); }
    }
    fi = 0;
    if (tableMeasure === undefined || m.marginalGrid?.ok || m.caseGrid?.ok || m.asymmetricGrid?.ok || m.modularGrid?.ok) {
      updateTableMeasure();
      const sp = vertical ? m.span.parentElement!.clientHeight : m.span.parentElement!.clientWidth;
      if (sp > 0) spanMeasure = sp / (tableFontPt(layout.fontSize) * PX_PER_PT);
    }
  };
  const frameEmpty = () => !m.frames[fi]!.firstElementChild;
  const pageEmpty = () => m.frames.every((f) => !f.firstElementChild) && !m.notes.firstElementChild && !m.aside?.firstElementChild;

  /** 試放一段；放得下就保留在量測頁上並寫入頁面資料。 */
  const tryPlace = (s: Slice, force = false): boolean => {
    const el = m.append(m.frames[fi]!, s.html);
    // 段末短尾行：先試略緊（少一行），再試略鬆（前幾行各讓一字到末行），行數不能變多。
    // 選中的排法寫進 HTML 的 class，預覽與 PDF 用同一份標記。
    if (s.tail && el && el.tagName === 'P' && isRuntTail(el, vertical)) {
      const h0 = m.blockSize(el);
      // Accept a fit only if it also holds with the line measure 0.1em
      // narrower and wider. A fit that depends on a fraction of a pixel
      // breaks differently in a zoomed preview, and the extra line then
      // spills past the frame.
      const holds = () => !isRuntTail(el, vertical) && m.blockSize(el) <= h0 + 0.5;
      const robust = () => {
        if (!holds()) return false;
        const { marginInlineEnd, paddingInlineEnd } = el.style;
        let ok = true;
        for (const edge of ['0.1em', '-0.1em']) {
          if (edge.startsWith('-')) el.style.marginInlineEnd = edge; else el.style.paddingInlineEnd = edge;
          ok = holds();
          el.style.marginInlineEnd = marginInlineEnd; el.style.paddingInlineEnd = paddingInlineEnd;
          if (!ok) break;
        }
        return ok;
      };
      for (const fit of ['ip-fit-t', 'ip-fit-l']) {
        el.classList.add(fit);
        if (robust()) {
          s = { ...s, html: s.html.replace(/^<p class="/, `<p class="${fit} `) };
          break;
        }
        el.classList.remove(fit);
      }
    }
    const plans = endnotes ? [] : newNotes(s.noteIds).map(id => notePlan(id,makeLabel(s.noteIds)(id)));
    const notes = plans.map(plan=>plan.first);
    const noteEls = notes.map((h) => m.append(m.notes, h));
    // An indivisible oversized note must be surfaced rather than clipped silently.
    if (force && page.marginNotes && !m.marginNotesFit()) {
      page.marginNotes = false;
      m.useFootnotes();
      updateTableMeasure();
      warnings.push(`「${c.title}」第 ${pages.length} 頁旁註空間不足，改用頁下注。`);
    }
    // The block-axis fit alone does not detect a wide table clipped by
    // the frame's overflow:hidden. Keep the source and mark forced placement.
    const inlineFits = () => {
      const frame = m.frames[fi]!;
      const rect = frame.getBoundingClientRect();
      return !el || Array.from(el.querySelectorAll('table')).every(table => {
        const t = table.getBoundingClientRect();
        return vertical ? t.top >= rect.top - 1 && t.bottom <= rect.bottom + 1 : t.left >= rect.left - 1 && t.right <= rect.right + 1;
      });
    };
    if (force || (m.fits(fi) && inlineFits())) {
      page.frames[fi]!.push(el?.dataset.baselineAdvance ? el.outerHTML : s.html);
      if(s.balanceRange){const ranges=balanceRanges.get(page)??[];ranges.push(s.balanceRange);balanceRanges.set(page,ranges);}
      page.notes.push(...notes);
      if(s.boxGroup!==undefined)lastBoxPage.set(s.boxGroup,page);
      commitNotes(s.noteIds,plans);
      if (s.html.includes('--mw:') && el && mathOverflow(el, m.frames[fi]!)) {
        warnings.push(`「${c.title}」第 ${pages.length} 頁有公式縮到一半仍比欄寬寬，超出部分會被裁切；請用 aligned 等環境拆成多行${cols > 1 ? '，或改為單欄' : ''}`);
      }
      if (force && (!m.fits(fi) || !inlineFits())) {
        page.overflow = true;
        warnings.push(`「${c.title}」有內容超出版心（第 ${pages.length} 頁），請縮小圖片或拆開表格`);
      }
      return true;
    }
    el?.remove();
    noteEls.forEach((e) => e?.remove());
    return false;
  };
  const measureHeight = (s: Slice): { fits: boolean; height: number; remaining: number } => {
    const el = m.append(m.frames[fi]!, s.html);
    const noteEls = notesHTML(s.noteIds).map((h) => m.append(m.notes, h));
    const fits = m.fits(fi);
    const height = m.blockSize(el);
    const remaining = m.remaining(fi);
    el?.remove();
    noteEls.forEach((e) => e?.remove());
    return { fits, height, remaining };
  };

  const nextFrame = () => {
    if (fi < cols - 1) { fi++; updateTableMeasure(); }
    else startPage(false);
    placeDeferred();
  };

  const sliceOf = (b: Block, from: number, to: number, cont: boolean, split: boolean, justifyLast=split): Slice => {
    const ids = blockNoteIds(b, from, to);
    let html=blockHTML(b,ctxFor(ids),from,to,cont,split,justifyLast);
    const group=boxGroups.get(b);
    if(group){
      const previous=lastBoxPage.get(group.id);
      // 規劃原文是照錄的原文，左線延續到下一頁就看得出接續，不加「（續）」標題
      // 方框裡的表、圖照正文排（不加框），換頁時也不加方框的「（續）」；方框接回的段落才加
      if(b.type==='para'&&previous&&previous!==page&&!(b.box?.first&&from===0&&!cont)&&b.box?.kind!=='plan-text'){
        const suffix=en?' (continued)':layout.script==='tc'?'（續）':'（续）';
        const heading=group.label+(group.title?' · '+group.title:'')+suffix;
        // Insert in the fragment itself, so probes and committed markup
        // use identical geometry; never duplicate title notes or anchors.
        html=html.replace(/^<(?:p|div)[^>]*>/,opening=>opening+'<span class="ip-box-continued">'+esc(heading)+'</span>');
      }
    }
    const balanceRange=layout.balanceLastColumns && cols===2 && !vertical && b.type==='para' && !b.role && !b.box && !group &&
      !b.runs.some(r=>r.fn||r.ix||r.br||r.code||r.math!==undefined||r.wari!==undefined||r.ruby!==undefined)
      ? {block:b,from,to:Math.min(to,blockUnits(b))}:undefined;
    const tail=b.type==='para'&&to>=blockUnits(b)&&(!b.role||b.role==='quote'||b.role==='li'||b.role==='endnote'||b.role==='ref');
    return {html,noteIds:ids,...(group&&b.type==='para'?{boxGroup:group.id}:{}),...(balanceRange?{balanceRange}:{}),...(tail?{tail}:{})};
  };

  const placeAtom = (b: Block, allowDefer: boolean) => {
    let s = sliceOf(b, 0, Infinity, false, false);
    if (tryPlace(s)) return;
    if (allowDefer && b.type === 'figure' && b.editorialGroup===undefined && layout.floatFigures && !frameEmpty()) {
      deferred.push(b);
      return;
    }
    // A cross-column band may consume the available height even when
    // the current column is empty. Advance to an actual fresh frame.
    while(!frameEmpty()||page.span||!pageEmpty()){
      nextFrame();
      s=sliceOf(b,0,Infinity,false,false);
      if(tryPlace(s))return;
    }
    tryPlace(s,true);
  };

  function placeDeferred() {
    while (deferred.length) {
      const b = deferred[0]!;
      const s = sliceOf(b, 0, Infinity, false, false);
      if (tryPlace(s)) {
        deferred.shift();
        continue;
      }
      if (frameEmpty() && !page.span && pageEmpty()) {
        deferred.shift();
        tryPlace(s, true);
        continue;
      }
      break;
    }
  }

  const adjustBreak = (b: Block, from: number, k: number): number =>
    b.type === 'para' ? safeFlowCut(unitChars(b.runs),from,k) : k;

  /** Move wide tables to the next fresh leaf before any later prose.
   * Split tall tables by rows using the actual full-width geometry and
   * note area. Repeat headers; render table notes only on the last fragment.
   */
  const spanTable = (b: Block): boolean => {
    if(cols<2||spanMeasure===undefined||b.editorialGroup!==undefined)return false;
    if(b.type!=='table'&&!(b.type==='math'&&!vertical))return false;
    const narrow=sliceOf(b,0,Infinity,false,false);
    const el=m.append(m.frames[fi]!,narrow.html),f=m.frames[fi]!;
    const t=el?.querySelector('table');
    const wide=b.type==='math'?!!el&&mathOverflow(el,f):!!t&&
      (vertical?t.offsetHeight>f.clientHeight+1:t.offsetWidth>f.clientWidth+1);
    el?.remove();
    if(!wide)return false;
    // Earlier explicitly floating figures are drained before the wide
    // block; no later body fragment can overtake it.
    while(deferred.length)nextFrame();
    if(page.kind!=='body'||!pageEmpty()||page.span)startPage(false);
    if(trySpan(spanSlice(b),true))return true;
    if(b.type!=='table'||!b.rows.length){
      trySpan(spanSlice(b),true,true);
      return true;
    }
    let from=0;
    while(from<b.rows.length){
      let lo=0,hi=b.rows.length-from;
      while(lo<hi){
        const mid=Math.ceil((lo+hi)/2);
        if(trySpan(spanSlice(b,from,from+mid)))lo=mid;
        else hi=mid-1;
      }
      // Avoid leaving a single final row alone if moving a row also fits.
      if(lo>=3&&b.rows.length-from-lo===1&&trySpan(spanSlice(b,from,from+lo-1)))lo--;
      const count=Math.max(1,lo);
      trySpan(spanSlice(b,from,from+count),true,true);
      from+=count;
      if(from<b.rows.length)startPage(false);
    }
    return true;
  };

  let closePage = false;
  /**
   * 作者指定的圖片排法。page：前面的文字排到哪裡就在下一頁單獨放這張圖，圖後的內容另起一頁；
   * span：雙欄時放在下一個新頁的頁頂、橫跨兩欄（與過寬表格相同），單欄時照一般圖片排。
   */
  const placeFigureByChoice = (b: Extract<Block, { type: 'figure' }>): boolean => {
    if (b.place === 'page') {
      while (deferred.length) nextFrame();
      if (page.kind !== 'body' || !pageEmpty() || page.span) startPage(false);
      // A dedicated image leaf uses the whole text area, even in a
      // two-column chapter. The next normal leaf restores the chapter grid.
      if (page.frames.length !== 1 || page.marginNotes || page.caseRail) {
        page.frames = [[]];
        delete page.marginNotes;
        delete page.caseRail;
        delete page.aside;
        fi = 0;
        m.reset(page.kind, 1, undefined, false, false, partCls());
        // Keep tableMeasure at the chapter column width: startPage(false)
        // only re-measures on special grids, so a table right after this
        // leaf would otherwise be sized for the full page.
      }
      const raw = sliceOf(b, 0, Infinity, false, false);
      const s = { ...raw, html: `<div class="ip-fig-page">${raw.html}</div>` };
      if (!tryPlace(s)) tryPlace(s, true);
      closePage = true;
      return true;
    }
    if (b.place === 'span') {
      if (cols < 2 || vertical) return false;
      while (deferred.length) nextFrame();
      if (page.kind !== 'body' || !pageEmpty() || page.span) startPage(false);
      if (trySpan(spanSlice(b), true)) return true;
      warnings.push(`「${c.title}」跨欄圖片放不進頁頂，改排在欄內；請縮小圖片寬度。`);
      return false;
    }
    return false;
  };

  /** Author-selected track range; first pilot supports a measured page-top
   * figure band, not arbitrary overlapping frames or side-by-side body wrapping. */
  const placeSpreadFigure = (b: Extract<Block, { type: 'figure' }>): boolean => {
    const image = findImage(images,b.src);
    if (!b.spread || !image || !PILOT.spread.includes(layout.template) || vertical ||
        c.kind !== 'body' || c.part || blockNoteIds(b).length || b.tracks || deferred.length) return false;
    const panel = m.span.parentElement!.getBoundingClientRect().width / PX_PER_MM;
    const geometry = spreadImageGeometry(panel,m.bodySize / PX_PER_MM * .65,image,b.width ?? 100);
    if (!geometry) return false;
    const cap = b.caption.length || b.label || b.credits?.length ? '<figcaption>' + (b.label && !b.captionHasOwn ? '<span class="ip-cl">'+esc(b.label)+'</span>' : '') + runsHTML(b.caption,ctxFor([]).label,vertical,deco) + rightsCreditHTML(b.credits) + '</figcaption>' : '';
    const halves = (['left','right'] as const).map(side => '<figure class="ip-spread-figure"><div class="ip-spread-panel" style="height:'+geometry.height+'mm"><img src="'+esc(image.src)+'" alt="'+(side==='left'?esc(b.alt ?? ''):'')+'" style="width:'+geometry.width+'mm;height:'+geometry.height+'mm;left:'+geometry[side]+'mm"></div>'+(side==='right'?cap:'')+'</figure>');
    for (const html of halves) {
      const el = m.append(m.span,html);
      const height = m.blockSize(el);
      el?.remove();
      if (!height || height > m.bodySize - 1) return false;
    }
    if (page.kind !== 'body' || !pageEmpty() || page.span) startPage(false);
    page.span = halves[0];
    page.spread = 'left';
    startPage(false);
    page.span = halves[1];
    page.spread = 'right';
    startPage(false);
    return true;
  };
  const placeTrackFigure = (b: Extract<Block, { type: 'figure' }>): boolean => {
    if (!b.tracks) return false;
    const grid = m.modularGrid;
    const rect = grid?.ok ? moduleSpanRect(grid.grid.tracks, b.tracks) : undefined;
    const fallback = () => {
      warnings.push(`「${c.title}」指定圖像軌道無法套用；保留原正文圖像。`);
      return false;
    };
    if (!rect || page.kind !== 'body' || deferred.length || blockNoteIds(b).length) return fallback();
    const raw = sliceOf(b, 0, Infinity, false, false);
    const html = `<div class="ip-module-band"><div class="ip-module-figure" data-track-start="${b.tracks.start + 1}" data-track-count="${b.tracks.count}" style="grid-column:${b.tracks.start + 1} / span ${b.tracks.count};--span-image-width:${b.width ?? 100}%">${raw.html}</div></div>`;
    const probe = m.append(m.span, html);
    const height = m.blockSize(probe);
    probe?.remove();
    if (!height || height > m.bodySize - m.lineH * 3) return fallback();
    // Keep manuscript order rather than queueing the figure past later text.
    if (!pageEmpty() || page.span) startPage(false);
    page.span = html;
    m.reset(page.kind, cols, page.span, page.marginNotes, page.caseRail, partCls());
    return true;
  };

  const placeSplittable = (b: Block) => {
    const n = blockUnits(b);
    let from = 0;
    let cont = false;
    while (from < n) {
      const whole = sliceOf(b, from, n, cont, false);
      if (tryPlace(whole)) return;
      // Keep a bibliography entry intact when it can fit an ordinary fresh
      // frame. Very long entries still use the ordinary lossless splitter.
      // 論點句同樣不拆開，整框移到下一欄。
      if(!cont && b.type==='para' && (b.role==='ref'||b.box?.kind==='thesis') && !frameEmpty() && !blockNoteIds(b).length && measureHeight(whole).height <= m.bodySize-m.lineH){
        nextFrame();
        if(tryPlace(sliceOf(b,from,n,cont,false)))return;
      }
      // 二分搜尋最多放得下幾個單位
      let lo = 0;
      let hi = n - from - 1;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (measureHeight(sliceOf(b, from, from + mid, cont, true)).fits) lo = mid;
        else hi = mid - 1;
      }
      let k = lo;
      if (k > 0) k = adjustBreak(b, from, k);
      // 孤行：段落第一行單獨留在頁底就整段移到下一頁（方框、引文、清單先扣掉外框的高度）
      const framedHead = b.type === 'para' && (b.role === 'quote' || b.role === 'li' || !!b.box);
      if (k > 0 && b.type === 'para' && !cont) {
        const { height } = measureHeight(sliceOf(b, from, from + k, cont, true));
        const chrome = framedHead ? Math.max(0, measureHeight(sliceOf(b, from, from + 1, cont, true)).height - m.lineH) : 0;
        if (height - chrome < m.lineH * 1.6 && !frameEmpty()) k = 0;
      }
      // 段落要在行尾斷開：切點被注釋或避頭尾往前推時，本頁最後一行沒排滿，
      // 兩端對齊會把它硬撐開。這時退回上一行的行尾，整行留到下一頁。
      let justifyLast = true;
      if (k > 0 && b.type === 'para' && from + k < n) {
        const h = measureHeight(sliceOf(b, from, from + k, cont, false)).height;
        const full = measureHeight(sliceOf(b, from, from + k + 1, cont, false)).height > h + 0.5;
        if (!full) {
          let lo2 = 0;
          let hi2 = k - 1;
          while (lo2 < hi2) {
            const mid = Math.ceil((lo2 + hi2) / 2);
            if (measureHeight(sliceOf(b, from, from + mid, cont, false)).height < h - 0.5) lo2 = mid;
            else hi2 = mid - 1;
          }
          if (lo2 > 0) {
            const k0 = k;
            k = adjustBreak(b,from,lo2);
            // 回退的切點也須再次符合禁則；不足一行不強制拉伸。
            justifyLast = k === lo2;
            // 退回後只剩一行：寧可保留原切點（末行只差標點擠壓的一兩字，拉伸很少），也不要整段移走、留下落底標題與空白
            if (!cont && !frameEmpty() && measureHeight(sliceOf(b, from, from + k, cont, false)).height < m.lineH * 1.6) { k = k0; justifyLast = true; }
          } else justifyLast = false;
        }
      }
      // Widow control for ordinary horizontal paragraphs: measure the tail
      // in the actual next-width frame (including asymmetric/modular grids).
      // Do not invent a line count for boxes, notes or opening-to-body changes.
      // 引文、清單與學術框也一樣，只是續排片段帶著框線、底色與縮排，先量出這些外框的高度再扣掉。
      const framed=b.type==='para' && (b.role==='quote' || b.role==='li' || !!b.box);
      // 帶注號的段落也做：前段連同自己的注釋一起量（measureHeight），尾段只看行數。
      // 章題與正文同頁的章首頁也做（旁註欄母版的章首頁與正文頁同寬）。
      if(k>0 && from+k<n && b.type==='para' && (!b.role || framed) &&
          (page.kind==='body'||(page.kind==='opening'&&!page.deco)) && !deferred.length){
        const next=m.frames[(fi+1)%cols]!;
        // 單欄時「下一欄」就是本欄的量測框，裡面可能還有繞排的圖；量尾段時先把浮動圖藏起來，量的是下一頁整欄寬
        const rawTail=(cut:number)=>{
          const floats=Array.from(next.querySelectorAll<HTMLElement>('.is-wrap'));
          for(const f of floats)f.style.display='none';
          const node=m.append(next,sliceOf(b,from+cut,n,true,false).html);
          const height=m.blockSize(node);
          node?.remove();
          for(const f of floats)f.style.display='';
          return height;
        };
        // 外框高度：只有一行時的高度減去一行行高
        const chrome=framed?Math.max(0,rawTail(n-1)-m.lineH):0;
        const tailHeight=(cut:number)=>rawTail(cut)-chrome;
        if(tailHeight(k)<m.lineH*1.6){
          // 逐行往回退：繞圖的窄行退一行，下一欄的整欄寬可能仍只有一行，最多退四行
          let candidate=k,h=measureHeight(sliceOf(b,from,from+k,cont,false)).height;
          for(let step=0;step<4&&candidate>0;step++){
            let lo3=0,hi3=candidate-1;
            while(lo3<hi3){
              const mid=Math.ceil((lo3+hi3)/2);
              if(measureHeight(sliceOf(b,from,from+mid,cont,false)).height<h-.5)lo3=mid;
              else hi3=mid-1;
            }
            candidate=lo3>0?adjustBreak(b,from,lo3):0;
            if(!candidate)break;
            h=measureHeight(sliceOf(b,from,from+candidate,cont,false)).height;
            if(h<m.lineH*1.6||tailHeight(candidate)>=m.lineH*1.6)break;
          }
          if(candidate>0 && h>=m.lineH*1.6 && tailHeight(candidate)>=m.lineH*1.6){
            k=candidate;justifyLast=false;
          }else if(!cont && !frameEmpty()){
            // 三行段落切成 2＋1：前段再退就成了孤行，整段移到下一欄（本欄最多空兩行），不留寡行
            k=0;
          }
        }
      }
      // 表格：本頁至少留三列（六列以內的小表不拆），續頁至少兩列，否則整個表移到下一欄
      if (b.type === 'table' && k > 0 && from + k < n) {
        const left = n - from;
        if (!frameEmpty() && k < (left <= 6 ? left : 3)) k = 0;
        else if (left - k < 2 && k - (2 - (left - k)) >= 3) k -= 2 - (left - k);
      }
      // 小表整個移到下一欄時，與圖一樣浮到下一欄頂端，後文先補上本頁空位（不在頁底留大片空白）
      if (b.type === 'table' && b.editorialGroup === undefined && k === 0 && from === 0 && !cont && !frameEmpty() && layout.floatFigures && !blockNoteIds(b).length &&
          measureHeight(whole).height <= m.bodySize * 0.6) {
        deferred.push(b);
        return;
      }
      if (b.type === 'table' && k === 0 && frameEmpty()) k = 1;
      // The final fragment can have different justification, notes and box
      // geometry from the binary-search probe. Never force an ordinary cut.
      if(k>0 && tryPlace(sliceOf(b,from,from+k,cont,from+k<n,justifyLast))){
        from+=k;cont=true;
        if(from<n)nextFrame();
        continue;
      }
      if(frameEmpty()&&pageEmpty()&&!page.span){
        // A token longer than a whole empty frame may need an emergency
        // break. Keep all source units; never force the entire remaining
        // paragraph into a clipped frame or silently discard after a guard.
        const emergency=Math.max(1,lo);
        const count=Math.min(n-from,emergency);
        const part=sliceOf(b,from,from+count,cont,from+count<n,false);
        if(!tryPlace(part))tryPlace(part,true);
        if(b.type==='para'&&safeFlowCut(unitChars(b.runs),from,count)!==count)
          warnings.push(`「${c.title}」第 ${pages.length} 頁有過長詞串；已保留原文並在必要位置續排。`);
        from+=count;cont=true;
        if(from<n)nextFrame();
        continue;
      }
      nextFrame();
    }
  };

  startPage(true);
  const masterOpening = usesMasterOpening(layout) && layout.chapterOpening !== 'inline' && c.kind === 'body' && !c.part && !c.specialRole;
  const cs = genericOpening(layout) ? layout.chapterStyle : undefined;
  const styled = cs && (c.part ? cs.parts : c.kind === 'body' && !c.specialRole ? true : cs.matter) ? cs : undefined;
  // 母版章首頁獨佔一頁（章名、插畫與裝飾），正文從下一頁起排
  // 編首頁用色帶、側圖、底圖等會蓋到正文的構圖時，編首語一定另起一頁（否則正文排到色帶底下）
  const partBreak = !!styled && c.part && chapterStyleForcesDedicated(styled.kind) && !partIntroOwnPage(layout);
  if ((masterOpening || (styled && !c.part && chapterStyleDedicated(styled)) || partBreak || verticalOpeningDedicated(c, layout)) && c.blocks.length) {
    // 獨立章首頁不排正文，不留旁註欄
    delete pages[pages.length - 1]!.marginNotes;
    startPage(false);
  }
  // 尾注：章末加「注釋」標題與各條注釋（沿用正文的分頁）
  const placeFacing = (b: Extract<Block, { type: 'parallel' }>): boolean => {
    if (!b.facing || !PILOT.facing.includes(layout.template) || vertical || c.kind !== 'body' || c.part ||
        blockNoteIds(b).length || deferred.length) return false;
    const labels = en ? ['Source','Translation'] : layout.script === 'tc' ? ['原文','譯文'] : ['原文','译文'];
    const continued = en ? ' (continued)' : layout.script === 'tc' ? '（續）' : '（续）';
    const makeSide = (runs: Run[], side: number, part: number, exhausted = false) =>
      '<section class="ip-facing-text" data-facing-part="'+(part+1)+'"><p class="ip-parallel-label">'+labels[side]+(part?continued:'')+'</p>'+
      (exhausted ? '<p class="ip-facing-empty">'+(en?'Text on this side has ended.':layout.script==='tc'?'本側文字已完。':'本侧文字已完。')+'</p>' :
      '<p class="ip-facing-prose">'+runsHTML(runs,ctxFor([]).label,vertical,deco)+'</p>')+'</section>';
    const fitsSide = (html: string) => {
      const el = m.append(m.span,html);
      const height = el?.getBoundingClientRect().height ?? 0;
      const wide = !!el && mathOverflow(el,m.span);
      el?.remove();
      return height > 0 && height <= m.bodySize - 1 && !wide;
    };
    // Preflight every slice before modifying any pages; an indivisible oversized
    // run or resource limit falls back without a partially committed pair.
    const splitSide = (runs: Run[], side: number): string[] | undefined => {
      const total = unitCount(runs);
      const chunks: string[] = [];
      const block: Block = { type:'para', runs };
      let from = 0;
      while (from < total) {
        if (chunks.length >= 256) return;
        const htmlFor = (count: number) => makeSide(sliceRuns(runs,from,from+count),side,chunks.length);
        const remaining = total-from;
        let count = remaining;
        if (!fitsSide(htmlFor(count))) {
          let lo=0, hi=remaining-1;
          while (lo<hi) {
            const mid=Math.ceil((lo+hi)/2);
            if(fitsSide(htmlFor(mid)))lo=mid;
            else hi=mid-1;
          }
          if(!lo)return;
          count=adjustBreak(block,from,lo);
          if(!count||!fitsSide(htmlFor(count)))return;
        }
        chunks.push(htmlFor(count));
        from+=count;
      }
      return chunks.length ? chunks : undefined;
    };
    const source = splitSide(b.left,0), translation = splitSide(b.right,1);
    if (!source || !translation) return false;
    const count = Math.max(source.length,translation.length);
    if (page.kind !== 'body' || !pageEmpty() || page.span) startPage(false);
    for (let i=0;i<count;i++) {
      page.span = source[i] ?? makeSide([],0,i,true);
      page.facing = 'source';
      startPage(false);
      page.span = translation[i] ?? makeSide([],1,i,true);
      page.facing = 'translation';
      startPage(false);
    }
    return true;
  };
  const placeParallel = (b: Extract<Block, { type: 'parallel' }>) => {
    if (b.facing && placeFacing(b)) return;
    if (b.facing) warnings.push(`「${c.title}」對頁內容無法安全同步續排；改用同頁對照或順序接排。`);
    // First pilot: full-width paired paragraphs, each pair kept together.
    // The ordinary body resumes beneath the pair. Oversized pairs and note-bearing
    // pairs remain in normal splittable reading order rather than clipping.
    const eligible = PILOT.facing.includes(layout.template) && cols === 2 && !vertical && c.kind === 'body' && !c.part
      && !blockNoteIds(b).length && !deferred.length;
    if (eligible) {
      const html = '<div class="ip-parallel-band">' + sliceOf(b, 0, Infinity, false, false).html + '</div>';
      const probe = m.append(m.span, html);
      const height = m.blockSize(probe);
      probe?.remove();
      if (height > 0 && height <= m.bodySize - m.lineH * 3) {
        if (page.kind !== 'body' || !pageEmpty() || (page.span && !page.span.startsWith('<div class="ip-parallel-band">'))) startPage(false);
        const trial = m.append(m.span, html);
        const total = m.span.getBoundingClientRect().height;
        trial?.remove();
        if (total > m.bodySize - m.lineH * 3 && page.span) startPage(false);
        page.span = (page.span ?? '') + html;
        m.reset(page.kind, cols, page.span, page.marginNotes, page.caseRail, partCls());
        return;
      }
    }
    warnings.push(`「${c.title}」對照段落無法同頁並排，改為原文、譯文順序接排。`);
    const labels = en ? ['Source: ', 'Translation: '] : layout.script === 'tc' ? ['原文：', '譯文：'] : ['原文：', '译文：'];
    [b.left, b.right].forEach((runs, j) => placeSplittable({ type: 'para', runs: [{ t: labels[j]! }, ...runs] }));
  };
  const placeDiagram = (b: Extract<Block,{type:'diagram'}>) => {
    // Measure a full-width page-top band, avoiding unreadably small SVG text
    // in narrow columns. Preserve all nodes/edges as prose if it cannot fit.
    const width=m.span.parentElement!.getBoundingClientRect().width/PX_PER_MM;
    if(!vertical&&c.kind==='body'&&!c.part&&width>=109.5&&!blockNoteIds(b).length&&!deferred.length){
      const html=sliceOf(b,0,Infinity,false,false).html;
      const probe=m.append(m.span,html);
      const h=m.blockSize(probe);
      probe?.remove();
      if(h>0&&h<=m.bodySize-m.lineH*3){
        if(page.kind!=='body'||!pageEmpty()||page.span)startPage(false);
        page.span=html;
        m.reset(page.kind,cols,page.span,page.marginNotes,page.caseRail,partCls());
        return;
      }
    }
    warnings.push('「'+c.title+'」研究路徑圖空間或配置不足，改用完整文字路徑表述。');
    placeSplittable({type:'para',runs:[{t:(b.label??'')+' '},...b.caption],...(b.id?{id:b.id}:{})});
    for(const line of diagramText(b.graph))placeSplittable({type:'para',runs:[{t:line}]});
  };
  const placePlate = (b: Extract<Block,{type:'figure'}>) => {
    const width=m.span.parentElement!.getBoundingClientRect().width/PX_PER_MM;
    if(!vertical&&c.kind==='body'&&!c.part&&width>=120&&findImage(images,b.src)&&!blockNoteIds(b).length&&!deferred.length){
      const html=sliceOf(b,0,Infinity,false,false).html;
      const probe=m.append(m.span,html);
      const h=m.blockSize(probe);
      probe?.remove();
      if(h>0&&h<=m.bodySize-m.lineH*3){
        if(page.kind!=='body'||!pageEmpty()||page.span)startPage(false);
        page.span=html;
        m.reset(page.kind,cols,page.span,page.marginNotes,page.caseRail,partCls());
        return;
      }
    }
    warnings.push('「'+c.title+'」圖版聯合排印空間或配置不足，依原順序排印圖像與著錄。');
    placeAtom({...b,record:undefined},false);
    for(const [key,value] of b.record!.rows)placeSplittable({type:'para',runs:[...key,{t:'：'},...value]});
  };
  const place = (b: Block, i: number, list: Block[], toc = true) => {
    // 單獨成頁的圖之後，下一個區塊從新頁開始（章末不多出空頁）
    if (closePage) { closePage = false; if (!pageEmpty() || page.span) startPage(false); }
    // 浮動的小表只讓普通段落與標題先補位；遇到圖、表、圖解等其他區塊，先把表排出來，保持圖表順序與各種版式的前提
    if (deferred.some((d) => d.type === 'table') && !(b.type === 'para' || b.type === 'heading')) {
      placeDeferred();
      while (deferred.some((d) => d.type === 'table')) nextFrame();
    }
    if(b.type==='figure'&&b.record){placePlate(b);return;}
    if(b.type==='diagram'){placeDiagram(b);return;}
    if (b.type === 'parallel') { placeParallel(b); return; }
    if (b.type === 'pagebreak') {
      // 頁首的跨欄表也算本頁內容（章首標題不算）
      if (b.force || !pageEmpty() || deferred.length || (page.span && page.kind !== 'opening')) startPage(false);
      placeDeferred();
      return;
    }
    if (b.type === 'heading') {
      let s = sliceOf(b, 0, Infinity, false, false);
      const isLast = i === list.length - 1;
      // Probe before committing: rolling back a committed heading would
      // leave note numbering, notes and pending continuation leaves behind.
      // 換欄後欄首可能先排入延後的圖，所以換欄後要再檢查一次（最多換兩次）
      const keepOk=():boolean=>{
        const probe=measureHeight(s);
        // 標題不落底：標題之後至少要放得下下一段的兩行；三行以內的短段要整段放得下（短段不拆 2＋1），
        // 方框、引文、清單連外框一起算。
        const need=m.lineH*2.2;
        let shortFits=true;
        const nb=list[i+1];
        if(probe.fits&&nb&&nb.type==='para'&&nb.role!=='blank'&&blockUnits(nb)>0){
          const head=m.append(m.frames[fi]!,s.html);
          const full=measureHeight(sliceOf(nb,0,Infinity,false,false));
          const one=measureHeight(sliceOf(nb,0,1,false,true)).height;
          const chrome=Math.max(0,one-m.lineH);
          // 短段連同它的注釋一起放得下才留標題；長段實際試排：標題之下（含標題下空與注釋）至少要排得下兩行
          if(full.height-chrome<=m.lineH*3.6)shortFits=full.fits;
          else if(!full.fits){
            let lo=0,hi=blockUnits(nb)-1;
            while(lo<hi){
              const mid=Math.ceil((lo+hi)/2);
              if(measureHeight(sliceOf(nb,0,mid,false,true)).fits)lo=mid;else hi=mid-1;
            }
            shortFits=lo>0&&measureHeight(sliceOf(nb,0,lo,false,true)).height-chrome>=m.lineH*1.6;
          }
          head?.remove();
        }
        return probe.fits && (isLast || (probe.remaining >= need && shortFits));
      };
      // 欄首通常不搬（搬了也一樣）；但章首頁的欄位只是章名下方剩的空間，節標題放這裡而下一段放不下時，
      // 節標題會孤零零留在章首頁（直排小開本最常見），所以章首頁也照樣把標題帶到下一欄
      const afterOpening=()=>page.kind==='opening'&&!!page.span&&pageEmpty();
      for(let tries=0;tries<2&&(!frameEmpty()||afterOpening())&&!keepOk();tries++){
        nextFrame();
        s=sliceOf(b,0,Infinity,false,false);
      }
      let placed=tryPlace(s);
      while(!placed&&(!frameEmpty()||page.span||!pageEmpty())){
        nextFrame();s=sliceOf(b,0,Infinity,false,false);
        placed=tryPlace(s);
      }
      if(!placed)tryPlace(s,true);
      if (toc && b.level <= 3) {
        const text = runsText(b.runs.filter((r) => !r.fn));
        const partIntro = !!c.part && isPartIntroTitle(text);
        headings.push({ level: b.level as 2 | 3, text, num: partIntro ? '' : b.num ?? '', page: pages.length - 1, ...(partIntro ? {partIntro:true} : {}), ...(b.alt ? { alt: b.alt } : {}) });
      }
      return;
    }
    // 原稿的空行也要跨欄續排，不能在頁首或頁尾丟棄。
    if (b.type === 'para' && b.role === 'blank') {
      const line = sliceOf(b, 0, Infinity, false, false);
      if (!tryPlace(line)) { nextFrame(); if (!tryPlace(line)) tryPlace(line, true); }
      return;
    }
    if(b.type==='figure'&&b.editorialGroup!==undefined&&(b.spread||b.tracks))warnings.push('「'+c.title+'」學術區塊內圖像保留正文順序，不使用獨立跨頁或跨軌浮動。');
    if (b.type === 'figure' && b.spread && b.editorialGroup===undefined) {
      if (placeSpreadFigure(b)) return;
      warnings.push('「' + c.title + '」跨頁圖片無法套用；保留正文圖片。');
    }
    if (b.type === 'figure' && b.tracks && b.editorialGroup===undefined && placeTrackFigure(b)) return;
    // 圖文繞排：圖就放在原稿位置（不往後挪），後面的段落從圖旁邊排起
    if (b.type === 'figure' && b.wrap && !vertical && b.editorialGroup === undefined && !b.record) { placeAtom(b, false); return; }
    if (b.type === 'figure' && b.place && b.editorialGroup === undefined && !b.spread && !b.tracks && placeFigureByChoice(b)) return;
    if (spanTable(b)) return;
    if (blockUnits(b) > 0) placeSplittable(b);
    else placeAtom(b, true);
  };
  for (let i = 0; i < c.blocks.length; i++) {
    const group = page.caseRail && m.aside ? caseGroup(c.blocks, i) : undefined;
    if (group && page.aside && m.aside) {
      const ref = 'case-' + c.id + '-' + i;
      const label = en ? 'See sidebar' : layout.script === 'tc' ? '見側欄' : '见侧栏';
      const text = group.map(b => blockHTML(b, ctxFor([]))).join('');
      const html = `<section class="ip-aside-block" id="${esc(ref)}">${text}</section>`;
      const el = m.append(m.aside, html);
      // Leave a real in-flow anchor at the manuscript position. If the entire
      // box and anchor do not fit together, keep the original box in body flow.
      if (el && m.fits(fi) && tryPlace({html: `<p class="ip-case-anchor"><a href="#${esc(ref)}">${label} ↗</a></p>`, noteIds: []})) {
        page.aside.push(html);
        i += group.length - 1;
        yield;
        continue;
      }
      el?.remove();
      warnings.push(`「${c.title}」第 ${pages.length} 頁案例側欄空間不足，保留正文區塊。`);
    }
    if (c.part && i === c.blocks.length - 1) { partTail = true; m.pageClass('is-part-last'); }
    place(c.blocks[i]!, i, c.blocks);
    yield;
  }
  // Every deferred figure eventually reaches a fresh frame. Do not silently
  // drop the remainder at an arbitrary queue length.
  while(deferred.length)nextFrame();
  if (endnotes && chapterNotes.size) {
    const title = en ? 'Notes' : layout.script === 'tc' ? '註釋' : '注释';
    const tail: Block[] = [
      { type: 'heading', level: 3, runs: [{ t: title }] },
      ...[...chapterNotes.entries()].sort((a, b) => a[1] - b[1]).map(([id, n]): Block => ({ type: 'para', role: 'endnote', marker: `${n}`, noteSource:id, runs: (c.notes.get(id) ?? [{ t: '（注釋內容缺漏）' }]).filter((r) => !r.fn) })),
    ];
    tail.forEach((b, i) => place(b, i, tail, false));
  }
  // A facing pair opens a fresh body page for following material; do not retain
  // that placeholder when the pair is the last content of the chapter.
  const last = pages[pages.length - 1];
  if (last?.kind === 'body' && !last.span && !last.notes.length && !last.aside?.length && last.frames.every(f => !f.length) && (pages[pages.length - 2]?.facing === 'translation' || pages[pages.length - 2]?.spread === 'right')) pages.pop();
  // Rebalance only the active, ordinary final leaf. Source ranges are
  // collected at successful placement, not reconstructed from rendered HTML.
  // Keep headings, notes, explicit breaks, figures and special layouts intact.
  if(layout.balanceLastColumns && cols===2 && !vertical && c.kind==='body' && !c.part &&
      last===page && pages[pages.length-1]===page && page.kind==='body' &&
      !page.span && !page.deco && !page.overflow && !page.facing && !page.spread &&
      !page.marginNotes && !page.caseRail && !page.noteContinuation &&
      !page.notes.length && !pendingNotePages.length && !page.aside?.length){
    const recorded=balanceRanges.get(page)??[];
    if(recorded.length>0 && recorded.length===page.frames.flat().length){
      const merged:BalanceRange[]=[];
      for(const range of recorded){
        const previous=merged[merged.length-1];
        if(previous && previous.block===range.block && previous.to===range.from)previous.to=range.to;
        else merged.push({...range});
      }
      const total=merged.reduce((sum,r)=>sum+r.to-r.from,0);
      const original=page.frames.map(f=>[...f]);
      const originalHeights=m.frames.map((_,i)=>m.frames[i]!.clientHeight-m.remaining(i));
      let bestScore=Math.abs(originalHeights[0]!-originalHeights[1]!);
      let best:string[][]|undefined;
      const tried=new Map<number,number>();
      // Map a candidate cut back onto original paragraph units. Preserve
      // formatting and paragraph indentation, including continuation from
      // the previous physical page. No arbitrary HTML slicing.
      const trial=(target:number)=>{
        let cursor=0;
        const left:BalanceRange[]=[],right:BalanceRange[]=[];
        let actual=0;
        let valid=true;
        for(const range of merged){
          const length=range.to-range.from;
          if(target>=cursor+length){left.push(range);actual+=length;}
          else if(target<=cursor)right.push(range);
          else{
            const count=safeFlowCut(unitChars(range.block.runs),range.from,target-cursor);
            if(count>0){left.push({...range,to:range.from+count});actual+=count;}
            right.push({...range,from:range.from+count});
          }
          cursor+=length;
        }
        if(!left.length||!right.length)return target<total/2?-Infinity:Infinity;
        const hit=tried.get(actual);if(hit!==undefined)return hit;
        m.reset('body',2);
        const html:string[][]=[[],[]];
        const halves=[left,right];
        for(let i=0;i<2;i++){
          for(const range of halves[i]!){
            const n=blockUnits(range.block);
            const fragment=sliceOf(range.block,range.from,range.to,range.from>0,range.to<n,false).html;
            const el=m.append(m.frames[i]!,fragment);
            if(!el){valid=false;continue;}
            html[i]!.push(el.outerHTML);
            const frame=m.frames[i]!;
            if(el.scrollWidth>el.clientWidth+1 || frame.scrollWidth>frame.clientWidth+1)valid=false;
          }
        }
        const heights=m.frames.map((f,i)=>f.clientHeight-m.remaining(i));
        const difference=heights[0]!-heights[1]!;
        tried.set(actual,difference);
        // Require at least two actual body lines on both sides and, when
        // cutting within a paragraph, two lines of that paragraph each side.
        const a=left[left.length-1]!,z=right[0]!;
        if(a.block===z.block){
          const first=m.frames[0]!.lastElementChild as HTMLElement|null;
          const second=m.frames[1]!.firstElementChild as HTMLElement|null;
          if(m.blockSize(first)<m.lineH*1.6||m.blockSize(second)<m.lineH*1.6)valid=false;
        }
        if(valid && m.fits(1) && heights.every(h=>h>=m.lineH*1.6) &&
            Math.abs(difference)<bestScore-.5){
          bestScore=Math.abs(difference);best=html;
        }
        return difference;
      };
      if(total>1 && bestScore>m.lineH){
        // Bounded measured search, supplemented by paragraph boundaries
        // near the midpoint. Never stretch type or change page count.
        let lo=1,hi=total-1;
        for(let attempt=0;attempt<20&&lo<=hi;attempt++){
          const mid=Math.floor((lo+hi)/2),diff=trial(mid);
          if(diff>0)hi=mid-1;else lo=mid+1;
        }
        let cursor=0;
        const boundaries=merged.slice(0,-1).map(r=>{cursor+=r.to-r.from;return cursor;});
        for(const point of boundaries.sort((a,b)=>Math.abs(a-lo)-Math.abs(b-lo)).slice(0,8))trial(point);
        if(best && bestScore+ m.lineH*.5 < Math.abs(originalHeights[0]!-originalHeights[1]!))page.frames=best;
        // Restore the actual chosen page in the measurer, even on fallback.
        m.reset('body',2);
        page.frames.forEach((fragments,i)=>{m.frames[i]!.innerHTML=fragments.join('');});
        if(!m.fits(1)){
          page.frames=original;
          m.reset('body',2);
          original.forEach((fragments,i)=>{m.frames[i]!.innerHTML=fragments.join('');});
        }
      }
    }
  }
  flushNotePages();
  // 編首語收尾線只畫在最後一頁（量測時每頁都預留了收尾的空間）
  if (c.part) {
    const text = pages.filter((p) => p.partIntro && p.frames.some((f) => f.length));
    if (text.length) { text[0]!.partStart = true; text[text.length - 1]!.partEnd = true; }
  }
  return { pages, headings, warnings };
}

/**
 * 依序排放已經寫好的 HTML（目錄、索引條目），放不下就換欄或換頁；第一頁有跨欄標題。
 * keep 的條目（索引的分組標題）不會單獨留在欄尾。
 */
const flowCache = new Map<string, PageData[]>();

export function flowAtoms(m: Measurer, firstKind: PageKind, restKind: PageKind, span: string, atoms: (string | { html: string; keep?: boolean })[], cols: 1 | 2 = 1): PageData[] {
  const pages: PageData[] = [];
  let page!: PageData;
  let fi = 0;
  const start = (first: boolean) => {
    page = { kind: first ? firstKind : restKind, span: first ? span : undefined, frames: Array.from({ length: cols }, () => []), notes: [] };
    pages.push(page);
    m.reset(page.kind, cols, page.span);
    fi = 0;
  };
  const next = () => {
    if (fi < cols - 1) fi++;
    else start(false);
  };
  start(true);
  const list = atoms.map((a) => (typeof a === 'string' ? { html: a } : a));
  // 目錄與索引每次組冊都要排好幾輪，內容沒變就直接用上次的結果
  const key = `${m.sig}\u0001${firstKind}\u0001${restKind}\u0001${cols}\u0001${span}\u0001${list.map((a) => (a.keep ? '!' : '') + a.html).join('\u0002')}`;
  const hit = flowCache.get(key);
  if (hit) return hit.map((p) => ({ ...p, frames: p.frames.map((f) => [...f]) }));
  // 一次放一批再量（每次量都會觸發排版，逐條量在幾百條的目錄或索引上很慢）
  let i = 0;
  let chunk = 48;
  while (i < list.length) {
    const frame = m.frames[fi]!;
    const before = frame.childElementCount;
    const batch = list.slice(i, i + chunk);
    frame.insertAdjacentHTML('beforeend', batch.map((a) => a.html).join(''));
    const els = [...frame.children].slice(before) as HTMLElement[];
    if (els.length !== batch.length) {
      // 有條目不是剛好一個元素：退回逐條量
      if (batch.length > 1) {
        for (const el of els) el.remove();
        chunk = 1;
        continue;
      }
      const fits = !els.length || m.fits(fi);
      if (fits || before === 0) {
        if(!fits)page.overflow=true;
        page.frames[fi]!.push(batch[0]!.html);
        i++;
        if (!fits && i < list.length) next();
        continue;
      }
      for (const el of els) el.remove();
      next();
      continue;
    }
    // 找第一條超出欄的（同一輪只讀版面，不改 DOM，只排版一次）
    const limit = frame.clientHeight + 0.5;
    let k = els.findIndex((el) => (m.vertical ? el.offsetLeft < -0.5 : el.offsetTop + el.offsetHeight > limit));
    if (k < 0) {
      for (const a of batch) page.frames[fi]!.push(a.html);
      i += batch.length;
      chunk = Math.min(chunk * 2, 400);
      continue;
    }
    // 欄是空的時，第一條放不下也照放（不然永遠排不完）
    if (k === 0 && before === 0) {k = 1;page.overflow=true;}
    // 上一批最後一條是分組標題、這一批第一條就放不下：標題一起移到下一欄
    else if (k === 0 && before > 1 && list[i - 1]?.keep) {
      els[0]!.previousElementSibling?.remove();
      page.frames[fi]!.pop();
      i--;
    }
    // 分組標題（keep）不單獨留在欄尾
    else if (k > 0 && batch[k - 1]!.keep && before + k - 1 > 0) k--;
    for (const el of els.slice(k)) el.remove();
    for (const a of batch.slice(0, k)) page.frames[fi]!.push(a.html);
    i += k;
    chunk = 48;
    if (i < list.length) next();
  }
  flowCache.set(key, pages.map((p) => ({ ...p, frames: p.frames.map((f) => [...f]) })));
  if (flowCache.size > 48) flowCache.delete(flowCache.keys().next().value!);
  return pages;
}
