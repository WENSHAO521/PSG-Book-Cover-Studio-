import { CATALOG } from './masters/catalog';
import { bookLanguage, isLatinLanguage, termsOf } from './language';
import { legacyValue, presetById } from './styles/registry';
import { resolveBookStyles, resolveSlot, styleClasses } from './styles/resolver';
import { MASTER } from './styles/types';
import { chapterEs, pageTypeOf } from './styles/apply';
import { formatChapterNumber, headingStyle, numberingOf } from './styles/numbering';
import { cjkFamilies, latinFamily, latinOnlyFamily } from './fontFaces';
import { familyOf, libraryFont, snapToWeights, variationSettings } from '../core/fontLibrary';
import { customFontMeta } from '../core/customFonts';
import { ensureFamilies } from '../core/fontLoader';
import { diagramText } from './researchDiagram';
import { markRuns } from './indexer';
import { DEFAULT_OPENING_ART, findImage, splitOwnNumber, specialChapterRole, appendixDesignator } from '../core/interior';
import { chapterRole, isPartIntroTitle } from '../core/structure';
import { BOX_DEFAULT, NUMBERED_BOXES, parseChapter, runsText } from './markdown';
import { fixRuns, quoteStyleFor } from './typography';
import { safeFlowCut } from './flowBreak';
import { blockHTML, blockNoteIds, blockUnits, circled, cnNumber, noteSymbol, esc, headingLabel, nativeAutospace, noteHTML, rightsCreditHTML, runsHTML, tableFontPt, textHTML, unitChars, sliceRuns, unitCount, pageRefCode } from './render';
import { ENGLISH_MASTERS, PILOT, isMasterId, masterBodyWeight, masterColumnGap, masterHeadSizes, masterVars, openingDecoHTML } from './masters';
import { chapterStyleDeco, chapterStyleDedicated, chapterStyleForcesDedicated, chapterStyleHead } from './chapterStyle';
import { genericOpening, usesMasterOpening } from './openingRule';
import { isRedesigned } from './design';
import { resolveEditorialGrid, resolveModularGrid, moduleSpanRect, baselineAdvance, spreadImageGeometry, resolveVerticalGrid } from './masters/gridGeometry';
import { SPECS } from './masters/specs';
import { paletteClass, paletteVars } from './palettes';
import { WORLD_SANS, WORLD_SERIF } from '../core/worldFonts';
// ---------- 字型與頁面變數 ----------
const WORLD = { serif: WORLD_SERIF, sans: WORLD_SANS, kai: WORLD_SERIF };
/**
 * 只含西文字母、數字與半形標點的字族（latin.css，和 Noto Serif／Noto Sans 同一份字檔，限定 unicode-range）。
 * 排在中文字族前面：英文用西文字體，而“”‘’—…這些中西共用的標點仍由中文字族排成全形。
 */
export const LATIN_ONLY = { serif: 'QJ Latin Serif', sans: 'QJ Latin Sans', kai: 'QJ Latin Serif' };
/** 字族堆疊：中文書中文字族在前（標點用全形，英數用西文字體），西文模板西文字族在前。 */
export function fontStack(role, layout) {
    const cjk = cjkFamilies(role, layout);
    const latin = latinFamily(role, layout);
    const list = isEnglishLayout(layout) ? [latin, ...cjk] : layout.latinFont === 'cjk' ? [...cjk, latin] : [latinOnlyFamily(role, layout), ...cjk, latin];
    return [...list, ...WORLD[role]];
}
/** 細宋的字族隔離於已存書稿依賴的 Noto Serif SC 字重之外。 */
const LIGHT_SC = 'PSG Noto Serif SC';
let lightFontCss;
function ensureLightFontCss() {
    return lightFontCss ??= import('./masters/fonts-light.css?inline').then(({ default: css }) => {
        const style = document.createElement('style');
        style.textContent = css.replace(/font-family:\s*(?:["'])?Noto Serif SC(?:["'])?(?=\s*;)/g, 'font-family:"' + LIGHT_SC + '"');
        document.head.append(style);
    }).catch((error) => {
        lightFontCss = undefined;
        throw error;
    });
}
function bodyFontStack(layout) {
    const base = fontStack(layout.bodyFont, layout);
    return layout.script === 'sc' && masterBodyWeight(layout) === 300
        ? base.flatMap((font) => font === 'Noto Serif SC' ? [LIGHT_SC, font] : [font])
        : base;
}
const cssStack = (list, generic) => [...list.map((f) => `"${f}"`), generic].join(', ');
/** 扉頁、版權頁獨立選的字體：選的字族在前，缺字退回本書宋體或黑體堆疊。 */
export function slotFamilies(slot, layout) {
    if (!slot)
        return undefined;
    const fam = familyOf(slot.font);
    if (!fam)
        return undefined;
    const base = libraryFont(slot.font)?.base ?? customFontMeta(slot.font)?.base ?? 'serif';
    return [fam, ...fontStack(base === 'sans' ? 'sans' : 'serif', layout)];
}
function slotVars(name, slot, layout) {
    const fams = slotFamilies(slot, layout);
    if (!fams || !slot)
        return {};
    const lib = libraryFont(slot.font);
    const axes = lib?.axes ?? customFontMeta(slot.font)?.axes;
    const fv = variationSettings(slot.axes, axes);
    const base = lib?.base ?? customFontMeta(slot.font)?.base ?? 'serif';
    return {
        [`--f-${name}`]: cssStack(fams, base === 'sans' ? 'sans-serif' : 'serif'),
        ...(slot.weight ? { [`--fw-${name}`]: String(snapToWeights(slot.weight, lib?.weights ?? customFontMeta(slot.font)?.weights ?? [400], axes?.find((a) => a.tag === 'wght'))) } : {}),
        ...(fv ? { [`--fv-${name}`]: fv } : {}),
    };
}
/** 有獨立字體的頁面加上 class，interior.css 依此覆寫模板字體 */
const slotClass = (layout) => ['titlePage', 'colophon']
    .filter((k) => slotFamilies(layout.fontSlots?.[k], layout))
    .map((k) => ` has-f-${k.toLowerCase()}${layout.fontSlots?.[k]?.weight ? ` has-fw-${k.toLowerCase()}` : ''}`).join('');
export const PX_PER_MM = 96 / 25.4;
export const PX_PER_PT = 96 / 72;
/** Horizontal outer note rail, respecting manually selected columns/endnotes.
 * The geometry kernel rejects narrow trims; a warning accompanies the footnote fallback. */
/**
 * 章節實際使用的版式：套用單章欄數例外。只有橫排、改欄數後也不會啟用特殊網格（旁註、側欄、不等寬、十二欄）的母版才允許，
 * 否則預覽樣式與量測會不一致；不允許時回傳全書版式與原因。
 */
export function chapterLayout(layout, size, opts) {
    const cols = opts?.columns;
    if (!cols || cols === layout.columns)
        return { layout };
    if (isVertical(layout))
        return { layout, refused: '直排書不支援單章改欄數' };
    const next = { ...layout, columns: cols };
    const special = (l) => !!(marginGrid(l, size) || caseGrid(l, size) || asymmetricGrid(l, size) || modularGrid(l, size));
    if (special(layout) || special(next))
        return { layout, refused: '這款母版的欄位是特殊網格，不支援單章改欄數' };
    return { layout: next };
}
export function marginGrid(layout, size) {
    const spec = SPECS[layout.template];
    if (isVertical(layout) || layout.columns !== 1 || layout.noteNumbering === 'endnote' || spec?.cols !== 'side')
        return undefined;
    return resolveEditorialGrid(spec, {
        ...size, margins: { t: layout.marginTop, b: layout.marginBottom, i: layout.marginInner, o: layout.marginOuter },
        outerEdge: 'right', direction: 'horizontal', lineHeightPt: layout.fontSize * layout.leading,
        minBodyWidthMm: 16 * layout.fontSize * 25.4 / 72,
    });
}
/** Case rail is distinct from marginal notes; ordinary footnotes stay below the page. */
export function caseGrid(layout, size) {
    const spec = SPECS[layout.template];
    if (isVertical(layout) || layout.columns !== 1 || spec?.cols !== 'aside')
        return undefined;
    return resolveEditorialGrid(spec, {
        ...size, margins: { t: layout.marginTop, b: layout.marginBottom, i: layout.marginInner, o: layout.marginOuter },
        outerEdge: 'right', direction: 'horizontal', lineHeightPt: layout.fontSize * layout.leading,
        minBodyWidthMm: 16 * layout.fontSize * 25.4 / 72,
    });
}
const caseKinds = new Set(['case', 'exercise', 'summary', 'note', 'editor']);
/** Only complete text boxes may float; preserve mixed blocks and all note-bearing text inline. */
export function caseGroup(blocks, index) {
    const start = blocks[index];
    if (start?.type !== 'para' || !start.box?.first || start.editorialGroup !== undefined || !caseKinds.has(start.box.kind))
        return;
    const group = [];
    for (let i = index; i < blocks.length; i++) {
        const b = blocks[i];
        if (b.type !== 'para' || b.box?.kind !== start.box.kind || (i !== index && b.box.first)
            || blockNoteIds(b).length || b.box.title?.some(r => r.fn))
            return;
        group.push(b);
        if (b.box.last)
            return group;
    }
}
/** R4 asymmetric flow pilot: Data Studies, seven + five proportional units.
 * No mirroring of flow order. Small trims revert to equal columns and report it. */
export function asymmetricGrid(layout, size) {
    const spec = SPECS[layout.template];
    if (!PILOT.asymmetric.includes(layout.template) || isVertical(layout) || layout.columns !== 2 || spec?.cols !== 2)
        return undefined;
    return resolveEditorialGrid({ ...spec, modules: [7, 5] }, {
        ...size, margins: { t: layout.marginTop, b: layout.marginBottom, i: layout.marginInner, o: layout.marginOuter },
        outerEdge: 'right', direction: 'horizontal', lineHeightPt: layout.fontSize * layout.leading,
        minBodyWidthMm: 12 * layout.fontSize * 25.4 / 72,
    });
}
/** Maritime Studies: twelve actual tracks, 8 + 4 flow spans. */
export function modularGrid(layout, size) {
    const spec = SPECS[layout.template];
    if (!PILOT.modular.includes(layout.template) || isVertical(layout) || layout.columns !== 2 || spec?.cols !== 2)
        return undefined;
    return resolveModularGrid({
        ...size, margins: { t: layout.marginTop, b: layout.marginBottom, i: layout.marginInner, o: layout.marginOuter },
        outerEdge: 'right', direction: 'horizontal', lineHeightPt: layout.fontSize * layout.leading,
        minBodyWidthMm: 12 * layout.fontSize * 25.4 / 72,
    }, spec.gutter ?? 6, [8, 4]);
}
/** Pilot masters: synchronize body line-box starts, without altering font metrics. */
export function baselineEnabled(layout) {
    return !isVertical(layout) && PILOT.baseline.includes(layout.template);
}
/** East Asian pilot uses right-bound horizontal margins and vertical-rl flow. */
export function verticalGrid(layout, size) {
    if (!isVertical(layout) || !PILOT.verticalGrid.includes(layout.template))
        return;
    return resolveVerticalGrid({
        ...size, margins: { t: layout.marginTop, b: layout.marginBottom, i: layout.marginInner, o: layout.marginOuter },
        outerEdge: 'left', direction: 'vertical', lineHeightPt: layout.fontSize * layout.leading,
        minBodyWidthMm: 12 * layout.fontSize * 25.4 / 72,
    }, layout.columns, masterColumnGap(layout));
}
/** 整本書共用的 CSS 變數（放在 .ip-book 上）。 */
export function bookVars(layout, size) {
    const grid = marginGrid(layout, size);
    const aside = caseGrid(layout, size);
    const asym = asymmetricGrid(layout, size);
    const modular = modularGrid(layout, size);
    const upright = verticalGrid(layout, size);
    return {
        ...(upright?.ok ? { '--vertical-grid-step': `${upright.grid.baselineStepMm}mm`, '--vertical-flow-gap': `${upright.grid.gutterMm}mm`, '--vertical-flow-tracks': `repeat(${layout.columns},minmax(0,1fr))` } : {}),
        ...(modular?.ok ? { '--module-tracks': 'repeat(12,minmax(0,1fr))', '--module-first': '1 / span 8', '--module-second': '9 / span 4', '--module-gap': `${modular.grid.gutterMm}mm`, '--module-rule': `${modular.grid.body[0].width + modular.grid.gutterMm / 2}mm` } : {}),
        ...(asym?.ok ? { '--asym-first': `${asym.grid.body[0].width}mm`, '--asym-second': `${asym.grid.body[1].width}mm`, '--asym-rule': `${asym.grid.body[0].width + asym.grid.gutterMm / 2}mm` } : {}),
        ...(aside?.ok && aside.grid.side ? { '--case-width': `${aside.grid.side.rect.width}mm`, '--case-gap': `${aside.grid.gutterMm}mm` } : {}),
        ...(grid?.ok && grid.grid.side ? { '--margin-note-width': `${grid.grid.side.rect.width}mm`, '--margin-note-gap': `${grid.grid.gutterMm}mm` } : {}),
        '--pw': `${size.width}mm`,
        '--ph': `${size.height}mm`,
        '--mt': `${layout.marginTop}mm`,
        '--mb': `${layout.marginBottom}mm`,
        '--mi': `${layout.marginInner}mm`,
        '--mo': `${layout.marginOuter}mm`,
        '--fs': `${layout.fontSize}pt`,
        '--lh': String(layout.leading),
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
        ...(layout.chapterLabelSize ? { '--c-label': `${layout.chapterLabelSize}pt` } : {}),
        ...(layout.chapterTitleSize ? { '--c-title': `${layout.chapterTitleSize}pt` } : {}),
        ...(layout.art && layout.art.opacity < 100 ? { '--art-opacity': String(layout.art.opacity / 100) } : {}),
    };
}
/** 編首語另起一頁（預設）；只有明確選「與編名同頁」才接排在編名下方。 */
export const partIntroOwnPage = (layout) => layout.partIntro !== 'same';
export const isVertical = (layout) => layout.direction === 'vertical';
/** 英文書：西文字族在前、Chapter 1 章號、彎引號 */
export const isEnglishLayout = (layout) => ENGLISH_MASTERS.has(layout.template) || (!!layout.language && isLatinLanguage(layout.language));
/**
 * 母版的章首構圖只用在橫排正文章：章首頁獨佔一頁（章名、插畫與裝飾），正文從下一頁起排。
 * 直排書沿用直排底層的章首。
 */
export { usesMasterOpening } from './openingRule';
/** Existing documents retain centered parts unless automatic design is selected. */
export function resolvedPartStyle(layout) {
    // 經由統一樣式解析器：舊欄位 partStyle 與 interior.styles 的全書層合併解析
    const slot = resolveSlot({ layout: layout, styles: layout.styles }, 'part');
    if (slot.preset !== MASTER) {
        const legacy = legacyValue(presetById(slot.preset)?.id ?? slot.preset, 'partStyle');
        if (legacy && legacy !== 'auto')
            return legacy;
        return 'center';
    }
    if (layout.direction === 'vertical')
        return 'center';
    const series = CATALOG.find(c => c.id === layout.template)?.series;
    switch (series) {
        case 'c': return 'left';
        default: return 'center';
    }
}
/** 排印機制需要的 class（各款共用，與外觀無關）。 */
const mechanicsClass = (layout) => `${layout.chapterOpening === 'inline' && !isVertical(layout) ? ' chapter-inline' : ''} part-${resolvedPartStyle(layout)}${layout.partStyle === 'auto' && !isVertical(layout) ? ' part-auto' : ''} script-${layout.script}${layout.justify ? ' is-justify' : ''}${layout.indent ? ' is-indent' : ''}${layout.columnRule === true ? ' has-column-rule' : ''} cols-${layout.columns} folio-${layout.folio} rh-${layout.runningHead}${isVertical(layout) ? ' is-vertical' : ''}${layout.autospace && bookLanguage(layout) !== 'ko' ? ' is-autospace' : ''}${layout.hyphenate === false ? ' no-hyphen' : ''}${isEnglishLayout(layout) ? ' is-latin' : ''} lang-${bookLanguage(layout)}${slotClass(layout)}`;
/** 正文模板 3.0：外觀只來自 design/interior/<id>/template.css。 */
const v3BookClass = (layout) => `ip-book psg-v3 tpl-${layout.template}${usesMasterOpening(layout) ? ' v3-master-opening' : genericOpening(layout) ? ' has-cs' : ''}${mechanicsClass(layout)}`;
/** 各款都是 3.0 模板；舊模板 ID 在讀檔時已換成新模板（resolveTemplateId）。 */
export const bookClass = (layout) => [v3BookClass(layout), paletteClass(layout), styleClasses(resolveBookStyles({ layout, styles: layout.styles }, ['part', 'chapter', 'running', 'paragraph', 'character', 'object']), layout.styles)].filter(Boolean).join(' ');
export const bookLang = (layout) => (ENGLISH_MASTERS.has(layout.template) ? 'en' : bookLanguage(layout));
/** 各字型描述已經載入過的字元：同一個字只載入一次 */
const loadedChars = new Map();
/**
 * 預先下載用到的字型切片，量測才準。
 * 只把還沒載入過的字交給 document.fonts.load：一章幾萬字時，每次重排都整章丟進去會卡住主執行緒好幾百毫秒，
 * 打字時每停一下就頓一次。
 */
export async function loadFonts(layout, text) {
    if (typeof document === 'undefined' || !document.fonts?.load)
        return;
    const bodyWeight = masterBodyWeight(layout);
    if (bodyWeight === 300 && layout.script === 'sc')
        await ensureLightFontCss().catch(() => undefined);
    const size = `${layout.fontSize}pt`;
    const unique = new Set(text || '永');
    const jobs = [];
    const roles = new Set([layout.bodyFont, layout.headFont, 'kai', 'sans']);
    if (layout.parenFont !== 'none')
        roles.add(layout.parenFont);
    const want = (font, chars) => {
        let seen = loadedChars.get(font);
        if (!seen)
            loadedChars.set(font, (seen = new Set()));
        let fresh = '';
        for (const ch of chars)
            if (!seen.has(ch)) {
                seen.add(ch);
                fresh += ch;
            }
        if (!fresh)
            return;
        jobs.push(document.fonts.load(font, fresh).catch(() => { for (const ch of fresh)
            seen.delete(ch); }));
    };
    // 字體庫「用到才載入」的字族：先插入樣式表，下面的 document.fonts.load 才找得到它們
    const slotFams = ['titlePage', 'colophon'].map((k) => slotFamilies(layout.fontSlots?.[k], layout)?.[0]).filter((f) => !!f);
    await ensureFamilies([...[...roles].flatMap((r) => fontStack(r, layout).slice(0, 4)), ...slotFams]);
    for (const fam of slotFams)
        for (const weight of [400, 700])
            want(`${weight} ${size} "${fam}"`, unique);
    for (const role of roles) {
        const families = fontStack(role, layout).slice(0, 4);
        for (const weight of [400, 700])
            want(`${weight} ${size} ${families.map((f) => `"${f}"`).join(', ')}`, unique);
    }
    if (bodyWeight === 300) {
        const family = layout.script === 'sc' ? LIGHT_SC : 'Noto Serif TC';
        for (const weight of [300, 400, 700])
            want(`${weight} ${size} "${family}"`, unique);
    }
    want(`400 ${size} "IBM Plex Mono"`, 'abc');
    await Promise.all(jobs);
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
export const hasOwnHeadingNumber = (text) => OWN_HEADING_NUM.test(text.trim().replace(/^[\s\u3000]+/, ''));
/** 去掉 runs 開頭的 n 個字（作者自寫的章號），保留後面的公式、粗體等格式。 */
function dropLeading(runs, n) {
    const out = [];
    for (const r of runs) {
        if (n > 0 && !r.fn && !r.ix && r.math === undefined && r.wari === undefined && r.ruby === undefined) {
            const cs = [...r.t];
            const k = Math.min(n, cs.length);
            n -= k;
            const t = cs.slice(k).join('').replace(n === 0 ? /^[\s\u3000]+/ : /^/, '');
            if (t)
                out.push({ ...r, t });
            continue;
        }
        if (n > 0 && (r.math !== undefined || r.wari !== undefined || r.ruby !== undefined))
            n -= runsText([r]).length;
        else
            out.push(r);
    }
    return out;
}
/** 圖號、表號與小標編號；排版與交叉引用共用，編號規則只寫一次。 */
/** 章號文字：經由編號系統（沒設定時與舊版 chapterLabel 相同）。 */
export function chapterNumberLabel(layout, n, ctx = {}) {
    return formatChapterNumber(n, numberingOf(layout, ctx), layout.chapterNumbering, termsOf(layout), cnNumber);
}
export function makeLabeler(kind, number, layout, appendix, part = false) {
    const hStyle = headingStyle(numberingOf(layout), layout.chapterNumbering);
    const en = isEnglishLayout(layout);
    const terms = termsOf(layout);
    let fig = 0;
    let tbl = 0;
    const boxes = {};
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
            const word = b.box.word || BOX_DEFAULT[b.box.kind][en ? 2 : layout.script === 'sc' ? 1 : 0];
            if (!NUMBERED_BOXES.includes(b.box.kind))
                return { ...b, box: { ...b.box, label: word } };
            const n = (boxes[b.box.kind] = (boxes[b.box.kind] ?? 0) + 1);
            return { ...b, box: { ...b.box, label: `${word} ${namespace ? `${namespace}.` : ''}${n}` } };
        }
        if (b.type === 'heading' && part && isPartIntroTitle(runsText(b.runs)))
            return { ...b, num: undefined };
        if (b.type === 'heading' && isRedesigned(layout.template) && (b.level === 2 || b.level === 3) && !b.num) {
            const text = runsText(b.runs);
            const authored = OWN_HEADING_NUM.exec(text);
            if (authored && text.slice(authored[0].length).trim() && !b.runs.some(r => r.fn || r.ix || r.math !== undefined || r.wari !== undefined || r.ruby !== undefined)) {
                if (layout.headingNumbers) {
                    const i = b.level - 2;
                    counters[i] = (counters[i] ?? 0) + 1;
                    for (let j = i + 1; j < counters.length; j++)
                        counters[j] = 0;
                }
                return { ...b, num: authored[0], runs: dropLeading(b.runs, authored[0].length) };
            }
        }
        if (b.type === 'heading' && layout.headingNumbers) {
            const i = b.level - 2;
            counters[i] = (counters[i] ?? 0) + 1;
            for (let j = i + 1; j < counters.length; j++)
                counters[j] = 0;
            if (hasOwnHeadingNumber(runsText(b.runs)))
                return b;
            if (hStyle === 'none')
                return b;
            return { ...b, num: appendix ? `${appendix}.${counters.slice(0, i + 1).join('.')}` : headingLabel(kind === 'body' ? number : 0, counters, b.level, hStyle, layout.script) };
        }
        return b;
    };
}
/** 交叉引用的錨點：{#名稱} → 印出來的文字（圖 2-1、表 3-2、第一節、第三章）。 */
export function collectAnchors(chapters, numbers, layout) {
    const out = new Map();
    const en = isEnglishLayout(layout);
    for (const ch of chapters) {
        const parsed = parseChapter(ch.md);
        const number = numbers.get(ch.id) ?? 0;
        const own = splitOwnNumber(parsed.titleText);
        const chLabel = own ? own.label : ch.kind === 'body' && chapterRole(ch) !== 'part' && !specialChapterRole(parsed.titleText) ? chapterNumberLabel(layout, number, { chapterId: ch.id }) : '';
        if (parsed.titleId)
            out.set(parsed.titleId, chLabel || (en ? parsed.titleText : `「${own?.title || parsed.titleText}」`));
        const label = makeLabeler(ch.kind, number, layout, appendixDesignator(parsed.titleText), chapterRole(ch) === 'part');
        for (const raw of parsed.blocks) {
            const b = label(raw);
            if (!('id' in b) || !b.id)
                continue;
            if (b.type === 'figure' || b.type === 'diagram' || b.type === 'table')
                out.set(b.id, (b.label ?? '').replace(/\.$/, ''));
            else if (b.type === 'para' && b.box?.first)
                out.set(b.id, b.box.label ?? b.box.word);
            else if (b.type === 'math')
                out.set(b.id, en ? `Eq. ${b.label ?? ''}` : `式${(b.label ?? '').replace('(', '（').replace(')', '）')}`);
            else if (b.type === 'heading')
                out.set(b.id, b.num ? b.num.replace(/[、.]$/, '') : en ? runsText(b.runs) : `「${runsText(b.runs)}」`);
        }
    }
    return out;
}
const PAGE_WORD = /^(?:頁|页|page|p)$/i;
/**
 * 把稿件裡的 [@名稱] 換成錨點的編號；找不到的換成「??」並記下。程式碼裡的不換。
 * [@名稱:頁] 換成該處所在頁的頁碼（分頁後填入）；pages 為 false（EPUB 沒有頁碼）時改印錨點編號。
 */
export function resolveRefs(md, anchors, missing = [], pages = true) {
    if (!md.includes('[@'))
        return md;
    return md.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/).map((part, i) => i % 2 ? part : part.replace(/\[@([^\s\]]+)\]/g, (_, full) => {
        // 錨點名稱本身可以有冒號（{#eq:名稱}）；整串不是錨點、結尾是「:頁」時才算頁碼引用
        const tail = /^(.+):([^:]+)$/.exec(full);
        const kind = !anchors.has(full) && tail && PAGE_WORD.test(tail[2]) ? tail[2] : undefined;
        const id = kind !== undefined ? tail[1] : full;
        const v = anchors.get(id);
        if (v === undefined)
            missing.push(id);
        if (kind !== undefined && v !== undefined)
            return pages ? pageRefCode(id) : v;
        return v ?? `??${id}`;
    })).join('');
}
/** 分頁後：找出每個錨點（id 屬性）所在頁的頁碼，填進 [@名稱:頁] 的佔位。找不到的填「??」。 */
export function fillPageRefs(volumes) {
    const has = (p) => [p.html ?? '', p.span ?? '', ...p.frames.flat(), ...(p.aside ?? []), ...p.notes].some((h) => h.includes('ip-pref'));
    if (!volumes.some((v) => v.pages.some(has)))
        return volumes;
    const where = new Map();
    for (const v of volumes)
        for (const p of v.pages) {
            const text = [p.html ?? '', p.span ?? '', ...p.frames.flat(), ...(p.aside ?? [])].join('');
            for (const m of text.matchAll(/\sid="([^"]+)"/g)) {
                const id = m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
                if (!where.has(id))
                    where.set(id, p.folio ?? '');
            }
        }
    const fill = (h) => h.includes('ip-pref') ? h.replace(/<span class="ip-pref" data-ref="([^"]*)">000<\/span>/g, (_, raw) => {
        const id = raw.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
        return `<span class="ip-pref" data-ref="${raw}">${esc(where.get(id) || '??')}</span>`;
    }) : h;
    return volumes.map((v) => ({ ...v, pages: v.pages.map((p) => has(p) ? { ...p, ...(p.html !== undefined ? { html: fill(p.html) } : {}), ...(p.span !== undefined ? { span: fill(p.span) } : {}), frames: p.frames.map((f) => f.map(fill)), ...(p.aside ? { aside: p.aside.map(fill) } : {}), notes: p.notes.map(fill) } : p) }));
}
export function prepareChapter(ch, number, layout, images, terms = null, rights, scope) {
    const parsed = parseChapter(ch.md);
    // 詞表裡的詞自動加上索引標記（正文、標題、圖表說明與注釋）
    if (terms) {
        parsed.blocks = parsed.blocks.map((b) => {
            if (b.type === 'parallel')
                return { ...b, left: markRuns(b.left, terms), right: markRuns(b.right, terms) };
            if (b.type === 'para' && b.box?.title)
                return { ...b, runs: markRuns(b.runs, terms), box: { ...b.box, title: markRuns(b.box.title, terms) } };
            if (b.type === 'para' || b.type === 'heading')
                return { ...b, runs: markRuns(b.runs, terms) };
            if (b.type === 'figure' && b.record)
                return { ...b, caption: markRuns(b.caption, terms), record: { ...b.record, rows: b.record.rows.map(([k, v]) => [markRuns(k, terms), markRuns(v, terms)]) } };
            if (b.type === 'figure' || b.type === 'diagram')
                return { ...b, caption: markRuns(b.caption, terms) };
            if (b.type === 'table')
                return { ...b, caption: markRuns(b.caption, terms), head: b.head?.map((c) => markRuns(c, terms)) ?? null, rows: b.rows.map((r) => r.map((c) => markRuns(c, terms))), ...(b.note ? { note: b.note.map((n) => markRuns(n, terms)) } : {}) };
            return b;
        });
        for (const [id, runs] of parsed.notes)
            parsed.notes.set(id, markRuns(runs, terms));
    }
    // 先標索引再整理標點：詞表照稿件原文比對，標點整理不會讓索引詞對不上
    // 標點與中英混排整理（只影響排版結果，不改稿件）
    let fixes = 0;
    // 韓文用半形標點、詞間有空格：中文標點整理與中英間距都不適用
    if (layout.punct && bookLanguage(layout) !== 'ko') {
        const opt = { quotes: quoteStyleFor(layout.quotes, layout.script), autospace: layout.autospace };
        const fix = (runs) => {
            const r = fixRuns(runs, opt);
            fixes += r.fixes;
            return r.runs;
        };
        parsed.title = fix(parsed.title);
        parsed.titleText = runsText(parsed.title).trim();
        parsed.blocks = parsed.blocks.map((b) => {
            if (b.type === 'parallel')
                return { ...b, left: fix(b.left), right: fix(b.right) };
            if (b.type === 'para' && b.box?.title)
                return { ...b, runs: fix(b.runs), box: { ...b.box, title: fix(b.box.title) } };
            if (b.type === 'para' || b.type === 'heading')
                return { ...b, runs: fix(b.runs) };
            if (b.type === 'figure' && b.record)
                return { ...b, caption: fix(b.caption), record: { ...b.record, rows: b.record.rows.map(([k, v]) => [fix(k), fix(v)]) } };
            if (b.type === 'figure' || b.type === 'diagram')
                return { ...b, caption: fix(b.caption) };
            if (b.type === 'table')
                return { ...b, caption: fix(b.caption), head: b.head?.map(fix) ?? null, rows: b.rows.map((r) => r.map(fix)), ...(b.note ? { note: b.note.map(fix) } : {}) };
            return b;
        });
        for (const [id, runs] of parsed.notes)
            parsed.notes.set(id, fix(runs));
    }
    const en = isEnglishLayout(layout);
    const own = splitOwnNumber(parsed.titleText);
    // 章名裡已經寫了「第一章」就用作者的章號，不再自動加
    const part = chapterRole(ch) === 'part';
    // 編不佔章號：作者寫了「第一編」就照用，沒寫就不加
    const specialRole = !own && !part ? specialChapterRole(parsed.titleText) : undefined;
    const label = own ? own.label : ch.kind === 'body' && !part && !specialRole ? chapterNumberLabel(layout, number, { chapterId: ch.id, volumeId: scope?.volumeId }) : '';
    const warnings = [];
    const title = own?.title || parsed.titleText || (en ? 'Untitled' : '未命名章節');
    const titleRuns = markRuns(own ? dropLeading(parsed.title, parsed.titleText.length - own.title.length) : parsed.title, terms);
    if (!parsed.titleText)
        warnings.push(`有一章沒有章名（第一行寫「# 章名」）`);
    const labeler = makeLabeler(ch.kind, number, layout, appendixDesignator(parsed.titleText), part);
    // 參考文獻：段落用懸掛縮排
    const isRefs = specialRole === 'bibliography' || /^(文獻|文献)$/.test(title.trim());
    // 編首語另頁：編名獨占一頁，後面的文字從下一頁開始
    if (part && partIntroOwnPage(layout) && parsed.blocks.length)
        parsed.blocks.unshift({ type: 'pagebreak', force: true });
    const blocks = parsed.blocks.map((b) => {
        if (isRefs && b.type === 'para' && !b.role)
            return { ...b, role: 'ref' };
        if (b.type === 'figure') {
            const image = findImage(images, b.src);
            if (!image)
                warnings.push(`「${title}」引用的圖片「${b.src}」還沒上傳`);
            const credits = image && rights?.image.get(image.id);
            if (credits?.length)
                return labeler({ ...b, credits });
        }
        return labeler(b);
    });
    for (const b of blocks) {
        for (const id of blockNoteIds(b))
            if (!parsed.notes.has(id))
                warnings.push(`「${title}」的注釋 [^${id}] 沒有內容`);
    }
    const text = [title, label, ...blocks.map((b) => (b.type === 'diagram' ? runsText(b.caption) + diagramText(b.graph).join('') + (b.label ?? '') : b.type === 'parallel' ? runsText(b.left) + runsText(b.right) + '原文譯文译文SourceTranslation' : b.type === 'para' ? runsText(b.runs) + (b.box?.first ? `${b.box.label ?? ''}${runsText(b.box.title ?? [])}（）∎` : '') : b.type === 'heading' ? runsText(b.runs) : b.type === 'table' ? [b.caption, ...(b.head ?? []), ...b.rows.flat(), ...(b.note ?? [])].map(runsText).join('') : b.type === 'figure' ? runsText(b.caption) + (b.label ?? '') + (b.record?.rows.flat().map(runsText).join('') ?? '') : '')), ...[...parsed.notes.values()].map(runsText)].join('');
    const credits = rights?.chapter.get(ch.id);
    const creditText = [...(credits ?? []), ...blocks.flatMap((b) => b.type === 'figure' ? b.credits ?? [] : [])].join('');
    const es = chapterEs(layout, { chapterId: ch.id, pageType: pageTypeOf(ch.kind, specialRole === 'appendix'), ...(scope?.volumeId ? { volumeId: scope.volumeId } : {}) }, part, ch.kind !== 'body' || !!specialRole);
    return { id: ch.id, kind: ch.kind, ...(Object.keys(es).length ? { es } : {}), ...(part ? { part } : {}), ...(specialRole ? { specialRole } : {}), ...(parsed.titleId ? { titleId: parsed.titleId } : {}), ...(parsed.titleAlt ? { titleAlt: parsed.titleAlt } : {}), ...(ch.opts?.art ? { artImage: ch.opts.art } : {}), number, label, title, titleRuns, credits, blocks, notes: parsed.notes, warnings, text: text + creditText, fixes };
}
/** 章首頁的標題區與裝飾層（插畫、色帶、大數字）。排版與樣式挑選器的縮圖共用。 */
export function openingPage(c, layout, images) {
    const masterOpening = usesMasterOpening(layout) && layout.chapterOpening !== 'inline' && c.kind === 'body' && !c.part && !c.specialRole;
    const cs = genericOpening(layout) ? layout.chapterStyle : undefined;
    const styled = cs && (c.part ? cs.parts : c.kind === 'body' && !c.specialRole ? true : cs.matter) ? cs : undefined;
    const styledHead = styled ? chapterStyleHead(styled, layout.chapterTitleSize ?? (isMasterId(layout.template) ? masterHeadSizes(layout.template).title : undefined), layout.chapterLabelSize ?? (isMasterId(layout.template) ? masterHeadSizes(layout.template).label : undefined)) : undefined;
    const out = { span: chapterHeadHTML(c, isVertical(layout), styledHead) };
    // 本章章首圖：換掉全書共用的章首插畫或通用章首圖片
    const ownArt = c.artImage ? images.find((i) => i.id === c.artImage) : undefined;
    const num = layout.chapterNumbering === 'none' || !c.label ? 0 : c.number;
    if (masterOpening) {
        const art = ownArt ? { ...(layout.art ?? DEFAULT_OPENING_ART), mode: 'custom', imageId: ownArt.id } : layout.art;
        out.deco = openingDecoHTML(layout.template, num, c.label, art, art?.mode === 'custom' && art.imageId ? images.find((i) => i.id === art.imageId) : undefined);
    }
    if (styled)
        out.deco = chapterStyleDeco(ownArt ? { ...styled, imageId: ownArt.id } : styled, num, images);
    return out;
}
export function chapterHeadHTML(c, vertical = false, styleIn) {
    const style = c.es?.head || c.es?.headVars ? { cls: [styleIn?.cls, c.es.head].filter(Boolean).join(' '), style: [styleIn?.style, c.es.headVars].filter(Boolean).join(';') } : styleIn;
    const n = c.label ? `<p class="ip-cnum"><span class="ip-cnum-t">${textHTML(c.label, vertical)}</span><span class="ip-cnum-n">${c.number > 0 ? String(c.number).padStart(2, '0') : esc(c.label)}</span></p>` : '';
    const title = c.titleRuns.length ? runsHTML(c.titleRuns.filter((r) => !r.fn), undefined, vertical, { paren: false, space: false }) : textHTML(c.title, vertical);
    return `<header class="ip-chead kind-${c.part ? 'part' : c.kind}${c.specialRole ? ' matter-' + c.specialRole : ''}${style ? ` ${style.cls}" style="${style.style}` : ''}"${c.titleId ? ` id="${esc(c.titleId)}"` : ''}>${n}<h1 class="ip-ctitle">${title}</h1>${rightsCreditHTML(c.credits)}<span class="ip-corn" aria-hidden="true"></span></header>`;
}
// ---------- 量測 ----------
export class Measurer {
    host;
    page;
    frames = [];
    notes;
    aside;
    lineH;
    /** 直排：欄內由右而左排，溢出看左邊界 */
    vertical;
    /** 版式與開本的簽名：同一簽名量出來的結果可以共用 */
    sig;
    marginalGrid;
    caseGrid;
    asymmetricGrid;
    modularGrid;
    baseline;
    verticalGrid;
    constructor(layout, size) {
        this.sig = JSON.stringify([layout, size]);
        this.marginalGrid = marginGrid(layout, size);
        this.caseGrid = caseGrid(layout, size);
        this.asymmetricGrid = asymmetricGrid(layout, size);
        this.modularGrid = modularGrid(layout, size);
        this.baseline = baselineEnabled(layout);
        this.verticalGrid = verticalGrid(layout, size);
        this.vertical = isVertical(layout);
        this.host = document.createElement('div');
        this.host.className = 'ip-measure';
        this.host.setAttribute('aria-hidden', 'true');
        const book = document.createElement('div');
        book.className = bookClass(layout);
        book.lang = bookLang(layout);
        for (const [k, v] of Object.entries(bookVars(layout, size)))
            book.style.setProperty(k, v);
        this.host.appendChild(book);
        document.body.appendChild(this.host);
        this.lineH = layout.fontSize * PX_PER_PT * layout.leading;
        this.book = book;
    }
    book;
    /** Use the same book variables, fonts and page classes as final print.
     * Keep the active measurement page intact. */
    specialOverflow(html, kind, recto) {
        const page = document.createElement('div');
        page.className = 'ip-page ' + (recto ? 'is-recto' : 'is-verso') + ' kind-' + kind;
        page.innerHTML = '<div class="ip-body ip-special">' + html + '</div>';
        this.book.append(page);
        try {
            const body = page.firstElementChild;
            const bounds = body.getBoundingClientRect();
            if (body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1)
                return true;
            return Array.from(body.querySelectorAll('.ip-t-main,.ip-t-sub,.ip-t-vol,.ip-t-authors,.ip-t-pub')).some(el => {
                const box = el.getBoundingClientRect();
                return box.left < bounds.left - 1 || box.right > bounds.right + 1 || box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1 || el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
            });
        }
        finally {
            page.remove();
        }
    }
    /** Check the actual decorated or in-flow chapter header on its final leaf.
     * Artwork can extend into trim margins; text cannot extend outside trim. */
    openingOverflow(html) {
        const wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        const page = wrapper.firstElementChild;
        if (!page)
            return false;
        this.book.append(page);
        try {
            const head = page.querySelector('.ip-chead');
            // 3.0 母版可把編章標題排進版口色帶，只要不超出成品尺寸
            const limit = page.classList.contains('has-deco') || this.book.classList.contains('psg-v3') ? page : page.querySelector('.ip-body');
            if (!head || !limit)
                return false;
            const bounds = limit.getBoundingClientRect();
            const artwork = page.querySelector('.psg-art.is-custom');
            if (artwork && page.closest('.psg-v3')) {
                // 只比對實際的章號與章名文字；章首標題容器常用上邊距讓出插畫位置，容器本身會蓋到插畫
                const a = artwork.getBoundingClientRect();
                const texts = Array.from(head.querySelectorAll('.ip-ctitle,.ip-cnum-t,.ip-cnum-n')).filter(el => el.getClientRects().length);
                if (texts.some(el => { const h = el.getBoundingClientRect(); return a.left < h.right && a.right > h.left && a.top < h.bottom && a.bottom > h.top; }))
                    return true;
                if (a.left < bounds.left - 1 || a.right > bounds.right + 1 || a.top < bounds.top - 1 || a.bottom > bounds.bottom + 1)
                    return true;
            }
            return [head, ...Array.from(head.querySelectorAll('.ip-ctitle,.ip-cnum-t,.ip-cnum-n'))].some(el => {
                if (!el.getClientRects().length)
                    return false;
                const box = el.getBoundingClientRect();
                return box.left < bounds.left - 1 || box.right > bounds.right + 1 || box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1;
            });
        }
        finally {
            page.remove();
        }
    }
    reset(kind, cols, span, marginNotes = false, caseRail = false, extra = '') {
        this.book.innerHTML = `<div class="ip-page is-recto kind-${kind}${extra}"><div class="ip-body${marginNotes ? ' is-margin-notes' : ''}${caseRail ? ' is-case-rail' : ''}"><div class="ip-span">${span ?? ''}</div><div class="ip-cols">${'<div class="ip-frame"></div>'.repeat(cols)}</div>${caseRail ? '<aside class="ip-aside"></aside>' : ''}<div class="ip-notes"></div></div></div>`;
        this.page = this.book.firstElementChild;
        this.frames = [...this.page.querySelectorAll('.ip-frame')];
        this.notes = this.page.querySelector('.ip-notes');
        this.aside = this.page.querySelector('.ip-aside');
    }
    /** 量測頁加上 class（編首語最後一段的收尾線要算進高度） */
    pageClass(cls) {
        this.page.classList.add(cls);
    }
    /** 頁首跨欄區（章首標題、跨欄表格） */
    get span() {
        return this.page.querySelector('.ip-span');
    }
    /** 版心在排列方向上的長度（橫排為高，直排為寬） */
    get bodySize() {
        const b = this.page.querySelector('.ip-body');
        return this.vertical ? b.clientWidth : b.clientHeight;
    }
    append(parent, html) {
        if (!html)
            return null;
        parent.insertAdjacentHTML('beforeend', html);
        const element = parent.lastElementChild;
        if ((this.baseline || this.verticalGrid?.ok) && this.page.classList.contains('kind-body') && parent.classList.contains('ip-frame')) {
            const body = this.page.querySelector('.ip-body');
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
                    margin += advance;
                    total += advance;
                    element.style.setProperty(this.vertical ? 'margin-block-start' : 'margin-top', `${margin.toFixed(4)}px`, 'important');
                    advance = baselineAdvance(offsetOf(), this.lineH);
                }
                element.dataset.baselineAdvance = total.toFixed(4);
            }
        }
        return element;
    }
    marginNotesFit() {
        if (!this.notes.parentElement?.classList.contains('is-margin-notes'))
            return true;
        const last = this.notes.lastElementChild;
        return !last || last.getBoundingClientRect().bottom <= this.notes.getBoundingClientRect().bottom + 0.5;
    }
    useFootnotes() {
        this.notes.parentElement?.classList.remove('is-margin-notes');
    }
    /** 第 upto 欄以前（含）的內容都在欄內，頁面也沒有被注釋撐破。 */
    fits(upto) {
        if (!this.marginNotesFit())
            return false;
        if (this.aside && (this.aside.scrollHeight > this.aside.clientHeight + 1 || this.aside.scrollWidth > this.aside.clientWidth + 1))
            return false;
        const body = this.notes.parentElement;
        if (body && !this.vertical && this.notes.childElementCount && this.notes.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom + 0.5)
            return false;
        for (let j = 0; j <= upto; j++) {
            const f = this.frames[j];
            const last = f.lastElementChild;
            if (!last)
                continue;
            if (this.vertical ? last.offsetLeft < -0.5 : last.offsetTop + last.offsetHeight > f.clientHeight + 0.5)
                return false;
        }
        return true;
    }
    remaining(fi) {
        const f = this.frames[fi];
        const last = f.lastElementChild;
        if (this.vertical)
            return last ? last.offsetLeft : f.clientWidth;
        return f.clientHeight - (last ? last.offsetTop + last.offsetHeight : 0);
    }
    /** 元素在排列方向上的厚度（橫排為高，直排為寬）。 */
    blockSize(el) {
        if (!el)
            return 0;
        return this.vertical ? el.offsetWidth : el.offsetHeight;
    }
    destroy() {
        this.host.remove();
    }
}
// ---------- 分頁 ----------
/** 橫排：元素裡的公式（KaTeX 不可斷開的段落）右緣超出欄框，表示縮到下限仍放不下。直排不檢查。 */
function mathOverflow(el, frame) {
    if (frame.closest('.is-vertical'))
        return false;
    const right = frame.getBoundingClientRect().right + 1;
    for (const b of el.querySelectorAll('.katex-html > .base, .katex-html > .tag'))
        if (b.getBoundingClientRect().right > right)
            return true;
    return false;
}
/** 排一章（同步）。 */
export function paginateChapter(c, m, layout, images) {
    const g = paginateSteps(c, m, layout, images);
    let r = g.next();
    while (!r.done)
        r = g.next();
    return r.value;
}
/** 讓出主執行緒（比 setTimeout(0) 快，不受 4ms 下限影響）；共用一個 MessageChannel，不留下沒關的連接埠 */
let yieldChannel = null;
const yieldWaiters = [];
const yieldToMain = () => new Promise((resolve) => {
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
export async function paginateChapterAsync(c, m, layout, images, alive, budget = 10) {
    const g = paginateSteps(c, m, layout, images);
    let t = performance.now();
    let r = g.next();
    while (!r.done) {
        if (performance.now() - t > budget) {
            await yieldToMain();
            if (!alive())
                return null;
            t = performance.now();
        }
        r = g.next();
    }
    return r.value;
}
function* paginateSteps(c, m, layout, images) {
    const cols = layout.columns;
    const en = isEnglishLayout(layout);
    const pages = [];
    // 編首語各頁帶模板的編首語樣式；量測頁照實際位置加上「第一頁」（開頭留白）與「最後一段」（收尾線）
    let partTail = false;
    const partCls = () => !c.part ? '' : ' is-part-leaf' +
        (pages.some((p) => p.partIntro && p.frames.some((f) => f.length)) ? '' : ' is-part-first') + (partTail ? ' is-part-last' : '');
    const headings = [{ level: 1, text: c.title, num: c.label, page: 0, ...(c.part ? { part: true } : {}), ...(c.specialRole === 'part-intro' ? { partIntro: true } : {}), ...(c.titleAlt ? { alt: c.titleAlt } : {}) }];
    const warnings = [...c.warnings];
    const balanceRanges = new WeakMap();
    // Track actual authored box groups, not their display names. Repeated
    // headings are pagination metadata and never become manuscript text.
    const boxGroups = new Map();
    const lastBoxPage = new Map();
    let activeBox;
    let boxSequence = 0;
    const mixedGroups = new Map();
    for (const block of c.blocks) {
        if (block.type !== 'para' || !block.box) {
            const group = block.editorialGroup === undefined ? undefined : mixedGroups.get(block.editorialGroup);
            if (group && ['table', 'figure', 'math', 'code', 'rule'].includes(block.type))
                boxGroups.set(block, group);
            continue;
        }
        if (block.box.first) {
            activeBox = { id: ++boxSequence, label: block.box.label ?? block.box.word, title: runsText((block.box.title ?? []).filter(run => !run.fn && !run.ix)) };
        }
        if (activeBox && block.editorialGroup !== undefined)
            mixedGroups.set(block.editorialGroup, activeBox);
        if (activeBox && block.role !== 'blank')
            boxGroups.set(block, activeBox);
        if (block.box.last)
            activeBox = undefined;
    }
    if (m.verticalGrid && !m.verticalGrid.ok)
        warnings.push('「' + c.title + '」直排行盒網格空間不足；保留原有直排。');
    if (m.modularGrid && !m.modularGrid.ok)
        warnings.push(`「${c.title}」十二欄模組空間不足（${m.modularGrid.reason}）；使用等寬雙欄。`);
    if (m.asymmetricGrid && !m.asymmetricGrid.ok)
        warnings.push(`「${c.title}」不等寬雙欄空間不足（${m.asymmetricGrid.reason}）；使用等寬雙欄。`);
    const hasCases = c.kind === 'body' && !c.part && c.blocks.some((_, i) => !!caseGroup(c.blocks, i));
    if (hasCases && m.caseGrid && !m.caseGrid.ok)
        warnings.push(`「${c.title}」側欄網格無法套用（${m.caseGrid.reason}）；案例保留正文。`);
    if (m.marginalGrid && !m.marginalGrid.ok)
        warnings.push(`「${c.title}」旁註網格無法套用（${m.marginalGrid.reason}）；保留頁下注。`);
    let page;
    let fi = 0;
    const chapterNotes = new Map();
    const deferred = [];
    // 注釋編號：頁下注每頁重新編號、每章連續，或章末尾注（每章連續）
    const continuous = layout.noteNumbering !== 'page';
    const endnotes = layout.noteNumbering === 'endnote';
    const placedNotes = new Set();
    let pageNoteOrder = [];
    // 每頁重新編號的注號：圈碼①②，或英式符號 * † ‡ §（母版 noteMarks）
    const pageMark = SPECS[layout.template]?.noteMarks === 'symbols' ? noteSymbol : circled;
    const makeLabel = (pending) => (id) => {
        if (continuous) {
            const n = chapterNotes.get(id) ?? chapterNotes.size + 1 + [...new Set(pending.filter((x) => !chapterNotes.has(x)))].indexOf(id);
            return String(n);
        }
        const idx = pageNoteOrder.indexOf(id);
        if (idx >= 0)
            return pageMark(idx + 1);
        return pageMark(pageNoteOrder.length + 1 + [...new Set(pending.filter((x) => !pageNoteOrder.includes(x)))].indexOf(id));
    };
    const vertical = isVertical(layout);
    const deco = { paren: layout.parenFont !== 'none' && bookLanguage(layout).startsWith('zh'), space: layout.autospace && bookLanguage(layout) !== 'ko' && !nativeAutospace(), hyphen: layout.hyphenate !== false && !isEnglishLayout(layout) };
    // 表格可用的行長（以表格字計），第一次開頁後量一次
    let tableMeasure;
    const headCls = c.es?.section || c.es?.subhead ? { 2: c.es.section, 3: c.es.subhead, 4: c.es.subhead } : undefined;
    const ctxFor = (pending) => ({ images, script: layout.script, en, continued: termsOf(layout).continued, label: makeLabel(pending), vertical, deco, tableMeasure, ...(headCls ? { headCls } : {}) });
    const updateTableMeasure = () => {
        const f = m.frames[fi];
        const px = f ? (vertical ? f.clientHeight : f.clientWidth) : 0;
        if (px > 0)
            tableMeasure = px / (tableFontPt(layout.fontSize) * PX_PER_PT);
    };
    const newNotes = (ids) => [...new Set(ids)].filter((id) => (continuous ? !placedNotes.has(id) : !pageNoteOrder.includes(id)));
    const notePlans = new Map();
    const pendingNotePages = [];
    const continuedLabel = en ? 'Note continued' : layout.script === 'tc' ? '續注' : '续注';
    const nextLabel = en ? ' (see continuation pages)' : layout.script === 'tc' ? '（見續注頁）' : '（见续注页）';
    // Probe in the existing full-width span; the initial note may instead use
    // the real marginal rail width. No probe mutates the committed page data.
    const notePlan = (id, label) => {
        const rail = page.marginNotes && m.marginalGrid?.ok ? m.marginalGrid.grid.side?.rect.width : undefined;
        const key = JSON.stringify([id, label, rail ?? 0, page.kind]);
        const cached = notePlans.get(key);
        if (cached)
            return cached;
        const runs = c.notes.get(id) ?? [{ t: '（注釋內容缺漏）' }];
        const ctx = { ...ctxFor([]), label: () => '' };
        const original = noteHTML(label, runs, ctx);
        const ordinary = { first: original, continuations: [] };
        if (vertical || endnotes || c.kind !== 'body' || c.part)
            return ordinary;
        const body = m.span.parentElement.getBoundingClientRect();
        const width = rail ?? body.width / PX_PER_MM;
        const limit = m.bodySize * (rail ? .70 : .28);
        const measure = (html, mm) => {
            const node = m.append(m.span, '<div class="ip-notes ip-note-probe" style="width:' + mm + 'mm;box-sizing:border-box">' + html + '</div>');
            const style = node ? getComputedStyle(node) : undefined;
            const h = (node?.getBoundingClientRect().height ?? 0) + (parseFloat(style?.marginTop ?? '0') || 0) + (parseFloat(style?.marginBottom ?? '0') || 0);
            const wide = !!node && (node.scrollWidth > node.clientWidth + 1 || mathOverflow(node, node));
            node?.remove();
            return wide ? Infinity : h;
        };
        const store = (plan) => { notePlans.set(key, plan); return plan; };
        if (measure(original, width) <= limit)
            return store(ordinary);
        const total = unitCount(runs);
        const block = { type: 'para', runs };
        const firstHTML = (n) => noteHTML(label, sliceRuns(runs, 0, n), ctx).replace(/<\/p>$/, '<span class="ip-note-next">' + esc(nextLabel) + '</span></p>');
        const maximum = (from, fit) => {
            let lo = 0, hi = total - from;
            while (lo < hi) {
                const mid = Math.ceil((lo + hi) / 2);
                if (fit(mid))
                    lo = mid;
                else
                    hi = mid - 1;
            }
            return lo ? adjustBreak(block, from, lo) : 0;
        };
        const firstCount = maximum(0, n => measure(firstHTML(n), width) <= limit);
        if (!firstCount || firstCount >= total || measure(firstHTML(firstCount), width) > limit)
            return store({ ...ordinary, failed: true });
        const continuations = [];
        const fullWidth = body.width / PX_PER_MM;
        let from = firstCount;
        while (from < total) {
            if (continuations.length >= 256)
                return store({ ...ordinary, failed: true });
            const part = continuations.length + 1;
            const content = (n) => '<section class="ip-note-continuation" data-note-part="' + part + '"><p class="ip-note-cont-title">' + esc(continuedLabel + ' ' + label + ' · ' + part) + '</p>' + noteHTML(label, sliceRuns(runs, from, from + n), ctx) + '</section>';
            const count = maximum(from, n => measure(content(n), fullWidth) <= m.bodySize - m.lineH);
            if (!count || measure(content(count), fullWidth) > m.bodySize - m.lineH)
                return store({ ...ordinary, failed: true });
            continuations.push('<div class="ip-notes ip-note-cont-page">' + content(count) + '</div>');
            from += count;
        }
        return store({ first: firstHTML(firstCount), continuations });
    };
    const notesHTML = (ids) => {
        if (endnotes)
            return [];
        const label = makeLabel(ids);
        return newNotes(ids).map(id => notePlan(id, label(id)).first);
    };
    const commitNotes = (ids, plans) => {
        const label = makeLabel(ids);
        let planIndex = 0;
        for (const id of newNotes(ids)) {
            if (!endnotes) {
                const plan = plans?.[planIndex++] ?? notePlan(id, label(id));
                pendingNotePages.push(...plan.continuations);
                if (plan.failed)
                    warnings.push('「' + c.title + '」長注無法安全切分，請拆分不可分割內容。');
            }
            placedNotes.add(id);
            pageNoteOrder.push(id);
            if (!chapterNotes.has(id))
                chapterNotes.set(id, chapterNotes.size + 1);
        }
    };
    // Wide tables and display equations retain source order. A full-width
    // fragment is measured together with its actual first-note fragments.
    let spanMeasure;
    const spanSlice = (b, from = 0, to = Infinity) => {
        const keep = tableMeasure;
        tableMeasure = spanMeasure;
        try {
            return sliceOf(b, from, to, from > 0, to < blockUnits(b));
        }
        finally {
            tableMeasure = keep;
        }
    };
    const trySpan = (s, commit = false, force = false) => {
        // Called only on a fresh body leaf: rollback is safe and changes no
        // committed note numbering or continuation queue.
        m.reset(page.kind, cols, s.html, page.marginNotes, page.caseRail, partCls());
        const plans = endnotes ? [] : newNotes(s.noteIds).map(id => notePlan(id, makeLabel(s.noteIds)(id)));
        const notes = plans.map(plan => plan.first);
        for (const h of notes)
            m.append(m.notes, h);
        const body = m.span.parentElement.getBoundingClientRect();
        const inside = (node) => {
            const rect = node.getBoundingClientRect();
            return rect.left >= body.left - 1 && rect.right <= body.right + 1 && rect.top >= body.top - 1 && rect.bottom <= body.bottom + 1;
        };
        const spanBox = m.span.getBoundingClientRect(), noteBox = m.notes.getBoundingClientRect();
        const separated = !notes.length || page.marginNotes || (vertical ? spanBox.left >= noteBox.right - 1 : spanBox.bottom <= noteBox.top + 1);
        const fits = m.fits(cols - 1) && separated && inside(m.span) && (!notes.length || inside(m.notes)) &&
            (vertical ? m.span.scrollHeight <= m.span.clientHeight + 1 : m.span.scrollWidth <= m.span.clientWidth + 1) &&
            !mathOverflow(m.span, m.span) &&
            Array.from(m.span.querySelectorAll('table')).every(inside);
        if (commit && (fits || force)) {
            page.span = s.html;
            page.notes.push(...notes);
            commitNotes(s.noteIds, plans);
            if (!fits) {
                page.overflow = true;
                warnings.push(`「${c.title}」第 ${pages.length} 頁跨欄內容或注釋超出版心；請拆分過大的資料列或公式。`);
            }
            return fits;
        }
        m.reset(page.kind, cols, page.span, page.marginNotes, page.caseRail, partCls());
        return fits;
    };
    const flushNotePages = () => {
        for (const html of pendingNotePages.splice(0))
            pages.push({ kind: 'body', span: html, frames: [[]], notes: [], chapter: c.id, noteContinuation: true });
    };
    const startPage = (opening) => {
        flushNotePages();
        const op = opening ? openingPage(c, layout, images) : undefined;
        page = { kind: opening ? 'opening' : 'body', span: op?.span, frames: Array.from({ length: cols }, () => []), notes: [], chapter: c.id, ...(c.part ? { partIntro: true } : {}) };
        if (op?.deco !== undefined)
            page.deco = op.deco;
        if (!opening && c.kind === 'body' && !c.part && m.marginalGrid?.ok)
            page.marginNotes = true;
        if (!opening && hasCases && m.caseGrid?.ok) {
            page.caseRail = true;
            page.aside = [];
        }
        pages.push(page);
        pageNoteOrder = [];
        m.reset(page.kind, cols, page.span, page.marginNotes, page.caseRail, partCls());
        fi = 0;
        if (tableMeasure === undefined || m.marginalGrid?.ok || m.caseGrid?.ok || m.asymmetricGrid?.ok || m.modularGrid?.ok) {
            updateTableMeasure();
            const sp = vertical ? m.span.parentElement.clientHeight : m.span.parentElement.clientWidth;
            if (sp > 0)
                spanMeasure = sp / (tableFontPt(layout.fontSize) * PX_PER_PT);
        }
    };
    const frameEmpty = () => !m.frames[fi].firstElementChild;
    const pageEmpty = () => m.frames.every((f) => !f.firstElementChild) && !m.notes.firstElementChild && !m.aside?.firstElementChild;
    /** 試放一段；放得下就保留在量測頁上並寫入頁面資料。 */
    const tryPlace = (s, force = false) => {
        const el = m.append(m.frames[fi], s.html);
        const plans = endnotes ? [] : newNotes(s.noteIds).map(id => notePlan(id, makeLabel(s.noteIds)(id)));
        const notes = plans.map(plan => plan.first);
        const noteEls = notes.map((h) => m.append(m.notes, h));
        // An indivisible oversized note must be surfaced rather than clipped silently.
        if (force && page.marginNotes && !m.marginNotesFit()) {
            page.marginNotes = false;
            m.useFootnotes();
            updateTableMeasure();
            warnings.push(`「${c.title}」第 ${pages.length} 頁旁註空間不足，改用頁下注。`);
        }
        if (force || m.fits(fi)) {
            page.frames[fi].push(el?.dataset.baselineAdvance ? el.outerHTML : s.html);
            if (s.balanceRange) {
                const ranges = balanceRanges.get(page) ?? [];
                ranges.push(s.balanceRange);
                balanceRanges.set(page, ranges);
            }
            page.notes.push(...notes);
            if (s.boxGroup !== undefined)
                lastBoxPage.set(s.boxGroup, page);
            commitNotes(s.noteIds, plans);
            if (s.html.includes('--mw:') && el && mathOverflow(el, m.frames[fi])) {
                warnings.push(`「${c.title}」第 ${pages.length} 頁有公式縮到一半仍比欄寬寬，超出部分會被裁切；請用 aligned 等環境拆成多行${cols > 1 ? '，或改為單欄' : ''}`);
            }
            if (force && !m.fits(fi)) {
                page.overflow = true;
                warnings.push(`「${c.title}」有內容超出版心（第 ${pages.length} 頁），請縮小圖片或拆開表格`);
            }
            return true;
        }
        el?.remove();
        noteEls.forEach((e) => e?.remove());
        return false;
    };
    const measureHeight = (s) => {
        const el = m.append(m.frames[fi], s.html);
        const noteEls = notesHTML(s.noteIds).map((h) => m.append(m.notes, h));
        const fits = m.fits(fi);
        const height = m.blockSize(el);
        const remaining = m.remaining(fi);
        el?.remove();
        noteEls.forEach((e) => e?.remove());
        return { fits, height, remaining };
    };
    const nextFrame = () => {
        if (fi < cols - 1) {
            fi++;
            updateTableMeasure();
        }
        else
            startPage(false);
        placeDeferred();
    };
    const sliceOf = (b, from, to, cont, split, justifyLast = split) => {
        const ids = blockNoteIds(b, from, to);
        let html = blockHTML(b, ctxFor(ids), from, to, cont, split, justifyLast);
        const group = boxGroups.get(b);
        if (group) {
            const previous = lastBoxPage.get(group.id);
            // 規劃原文是照錄的原文，左線延續到下一頁就看得出接續，不加「（續）」標題
            // 方框裡的表、圖照正文排（不加框），換頁時也不加方框的「（續）」；方框接回的段落才加
            if (b.type === 'para' && previous && previous !== page && !(b.box?.first && from === 0 && !cont) && b.box?.kind !== 'plan-text') {
                const suffix = en ? ' (continued)' : layout.script === 'tc' ? '（續）' : '（续）';
                const heading = group.label + (group.title ? ' · ' + group.title : '') + suffix;
                // Insert in the fragment itself, so probes and committed markup
                // use identical geometry; never duplicate title notes or anchors.
                html = html.replace(/^<(?:p|div)[^>]*>/, opening => opening + '<span class="ip-box-continued">' + esc(heading) + '</span>');
            }
        }
        const balanceRange = layout.balanceLastColumns && cols === 2 && !vertical && b.type === 'para' && !b.role && !b.box && !group &&
            !b.runs.some(r => r.fn || r.ix || r.br || r.code || r.math !== undefined || r.wari !== undefined || r.ruby !== undefined)
            ? { block: b, from, to: Math.min(to, blockUnits(b)) } : undefined;
        return { html, noteIds: ids, ...(group && b.type === 'para' ? { boxGroup: group.id } : {}), ...(balanceRange ? { balanceRange } : {}) };
    };
    const placeAtom = (b, allowDefer) => {
        let s = sliceOf(b, 0, Infinity, false, false);
        if (tryPlace(s))
            return;
        if (allowDefer && b.type === 'figure' && b.editorialGroup === undefined && layout.floatFigures && !frameEmpty()) {
            deferred.push(b);
            return;
        }
        // A cross-column band may consume the available height even when
        // the current column is empty. Advance to an actual fresh frame.
        while (!frameEmpty() || page.span || !pageEmpty()) {
            nextFrame();
            s = sliceOf(b, 0, Infinity, false, false);
            if (tryPlace(s))
                return;
        }
        tryPlace(s, true);
    };
    function placeDeferred() {
        while (deferred.length) {
            const b = deferred[0];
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
    const adjustBreak = (b, from, k) => b.type === 'para' ? safeFlowCut(unitChars(b.runs), from, k) : k;
    /** Move wide tables to the next fresh leaf before any later prose.
     * Split tall tables by rows using the actual full-width geometry and
     * note area. Repeat headers; render table notes only on the last fragment.
     */
    const spanTable = (b) => {
        if (cols < 2 || spanMeasure === undefined || b.editorialGroup !== undefined)
            return false;
        if (b.type !== 'table' && !(b.type === 'math' && !vertical))
            return false;
        const narrow = sliceOf(b, 0, Infinity, false, false);
        const el = m.append(m.frames[fi], narrow.html), f = m.frames[fi];
        const t = el?.querySelector('table');
        const wide = b.type === 'math' ? !!el && mathOverflow(el, f) : !!t &&
            (vertical ? t.offsetHeight > f.clientHeight + 1 : t.offsetWidth > f.clientWidth + 1);
        el?.remove();
        if (!wide)
            return false;
        // Earlier explicitly floating figures are drained before the wide
        // block; no later body fragment can overtake it.
        while (deferred.length)
            nextFrame();
        if (page.kind !== 'body' || !pageEmpty() || page.span)
            startPage(false);
        if (trySpan(spanSlice(b), true))
            return true;
        if (b.type !== 'table' || !b.rows.length) {
            trySpan(spanSlice(b), true, true);
            return true;
        }
        let from = 0;
        while (from < b.rows.length) {
            let lo = 0, hi = b.rows.length - from;
            while (lo < hi) {
                const mid = Math.ceil((lo + hi) / 2);
                if (trySpan(spanSlice(b, from, from + mid)))
                    lo = mid;
                else
                    hi = mid - 1;
            }
            // Avoid leaving a single final row alone if moving a row also fits.
            if (lo >= 3 && b.rows.length - from - lo === 1 && trySpan(spanSlice(b, from, from + lo - 1)))
                lo--;
            const count = Math.max(1, lo);
            trySpan(spanSlice(b, from, from + count), true, true);
            from += count;
            if (from < b.rows.length)
                startPage(false);
        }
        return true;
    };
    let closePage = false;
    /**
     * 作者指定的圖片排法。page：前面的文字排到哪裡就在下一頁單獨放這張圖，圖後的內容另起一頁；
     * span：雙欄時放在下一個新頁的頁頂、橫跨兩欄（與過寬表格相同），單欄時照一般圖片排。
     */
    const placeFigureByChoice = (b) => {
        if (b.place === 'page') {
            while (deferred.length)
                nextFrame();
            if (page.kind !== 'body' || !pageEmpty() || page.span)
                startPage(false);
            const raw = sliceOf(b, 0, Infinity, false, false);
            const s = { ...raw, html: `<div class="ip-fig-page">${raw.html}</div>` };
            if (!tryPlace(s))
                tryPlace(s, true);
            closePage = true;
            return true;
        }
        if (b.place === 'span') {
            if (cols < 2 || vertical)
                return false;
            while (deferred.length)
                nextFrame();
            if (page.kind !== 'body' || !pageEmpty() || page.span)
                startPage(false);
            if (trySpan(spanSlice(b), true))
                return true;
            warnings.push(`「${c.title}」跨欄圖片放不進頁頂，改排在欄內；請縮小圖片寬度。`);
            return false;
        }
        return false;
    };
    /** Author-selected track range; first pilot supports a measured page-top
     * figure band, not arbitrary overlapping frames or side-by-side body wrapping. */
    const placeSpreadFigure = (b) => {
        const image = findImage(images, b.src);
        if (!b.spread || !image || !PILOT.spread.includes(layout.template) || vertical ||
            c.kind !== 'body' || c.part || blockNoteIds(b).length || b.tracks || deferred.length)
            return false;
        const panel = m.span.parentElement.getBoundingClientRect().width / PX_PER_MM;
        const geometry = spreadImageGeometry(panel, m.bodySize / PX_PER_MM * .65, image, b.width ?? 100);
        if (!geometry)
            return false;
        const cap = b.caption.length || b.label || b.credits?.length ? '<figcaption>' + (b.label ? '<span class="ip-cl">' + esc(b.label) + '</span>' : '') + runsHTML(b.caption, ctxFor([]).label, vertical, deco) + rightsCreditHTML(b.credits) + '</figcaption>' : '';
        const halves = ['left', 'right'].map(side => '<figure class="ip-spread-figure"><div class="ip-spread-panel" style="height:' + geometry.height + 'mm"><img src="' + esc(image.src) + '" alt="' + (side === 'left' ? esc(b.alt ?? '') : '') + '" style="width:' + geometry.width + 'mm;height:' + geometry.height + 'mm;left:' + geometry[side] + 'mm"></div>' + (side === 'right' ? cap : '') + '</figure>');
        for (const html of halves) {
            const el = m.append(m.span, html);
            const height = m.blockSize(el);
            el?.remove();
            if (!height || height > m.bodySize - 1)
                return false;
        }
        if (page.kind !== 'body' || !pageEmpty() || page.span)
            startPage(false);
        page.span = halves[0];
        page.spread = 'left';
        startPage(false);
        page.span = halves[1];
        page.spread = 'right';
        startPage(false);
        return true;
    };
    const placeTrackFigure = (b) => {
        if (!b.tracks)
            return false;
        const grid = m.modularGrid;
        const rect = grid?.ok ? moduleSpanRect(grid.grid.tracks, b.tracks) : undefined;
        const fallback = () => {
            warnings.push(`「${c.title}」指定圖像軌道無法套用；保留原正文圖像。`);
            return false;
        };
        if (!rect || page.kind !== 'body' || deferred.length || blockNoteIds(b).length)
            return fallback();
        const raw = sliceOf(b, 0, Infinity, false, false);
        const html = `<div class="ip-module-band"><div class="ip-module-figure" data-track-start="${b.tracks.start + 1}" data-track-count="${b.tracks.count}" style="grid-column:${b.tracks.start + 1} / span ${b.tracks.count};--span-image-width:${b.width ?? 100}%">${raw.html}</div></div>`;
        const probe = m.append(m.span, html);
        const height = m.blockSize(probe);
        probe?.remove();
        if (!height || height > m.bodySize - m.lineH * 3)
            return fallback();
        // Keep manuscript order rather than queueing the figure past later text.
        if (!pageEmpty() || page.span)
            startPage(false);
        page.span = html;
        m.reset(page.kind, cols, page.span, page.marginNotes, page.caseRail, partCls());
        return true;
    };
    const placeSplittable = (b) => {
        const n = blockUnits(b);
        let from = 0;
        let cont = false;
        while (from < n) {
            const whole = sliceOf(b, from, n, cont, false);
            if (tryPlace(whole))
                return;
            // Keep a bibliography entry intact when it can fit an ordinary fresh
            // frame. Very long entries still use the ordinary lossless splitter.
            // 論點句同樣不拆開，整框移到下一欄。
            if (!cont && b.type === 'para' && (b.role === 'ref' || b.box?.kind === 'thesis') && !frameEmpty() && !blockNoteIds(b).length && measureHeight(whole).height <= m.bodySize - m.lineH) {
                nextFrame();
                if (tryPlace(sliceOf(b, from, n, cont, false)))
                    return;
            }
            // 二分搜尋最多放得下幾個單位
            let lo = 0;
            let hi = n - from - 1;
            while (lo < hi) {
                const mid = Math.ceil((lo + hi) / 2);
                if (measureHeight(sliceOf(b, from, from + mid, cont, true)).fits)
                    lo = mid;
                else
                    hi = mid - 1;
            }
            let k = lo;
            if (k > 0)
                k = adjustBreak(b, from, k);
            // 孤行：段落第一行單獨留在頁底就整段移到下一頁
            if (k > 0 && b.type === 'para' && !cont) {
                const { height } = measureHeight(sliceOf(b, from, from + k, cont, true));
                if (height < m.lineH * 1.6 && !frameEmpty())
                    k = 0;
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
                        if (measureHeight(sliceOf(b, from, from + mid, cont, false)).height < h - 0.5)
                            lo2 = mid;
                        else
                            hi2 = mid - 1;
                    }
                    if (lo2 > 0) {
                        k = adjustBreak(b, from, lo2);
                        // 回退的切點也須再次符合禁則；不足一行不強制拉伸。
                        justifyLast = k === lo2;
                        // 退回後只剩一行：同樣遵守孤行規則
                        if (!cont && !frameEmpty() && measureHeight(sliceOf(b, from, from + k, cont, false)).height < m.lineH * 1.6)
                            k = 0;
                    }
                    else
                        justifyLast = false;
                }
            }
            // Widow control for ordinary horizontal paragraphs: measure the tail
            // in the actual next-width frame (including asymmetric/modular grids).
            // Do not invent a line count for boxes, notes or opening-to-body changes.
            // 引文、清單與學術框也一樣，只是續排片段帶著框線、底色與縮排，先量出這些外框的高度再扣掉。
            const framed = b.type === 'para' && (b.role === 'quote' || b.role === 'li' || !!b.box);
            if (k > 0 && from + k < n && b.type === 'para' && (!b.role || framed) &&
                !vertical && page.kind === 'body' && !blockNoteIds(b).length && !deferred.length) {
                const next = m.frames[(fi + 1) % cols];
                const rawTail = (cut) => {
                    const node = m.append(next, sliceOf(b, from + cut, n, true, false).html);
                    const height = m.blockSize(node);
                    node?.remove();
                    return height;
                };
                // 外框高度：只有一行時的高度減去一行行高
                const chrome = framed ? Math.max(0, rawTail(n - 1) - m.lineH) : 0;
                const tailHeight = (cut) => rawTail(cut) - chrome;
                if (tailHeight(k) < m.lineH * 1.6) {
                    const h = measureHeight(sliceOf(b, from, from + k, cont, false)).height;
                    let lo3 = 0, hi3 = k - 1;
                    while (lo3 < hi3) {
                        const mid = Math.ceil((lo3 + hi3) / 2);
                        if (measureHeight(sliceOf(b, from, from + mid, cont, false)).height < h - .5)
                            lo3 = mid;
                        else
                            hi3 = mid - 1;
                    }
                    const candidate = lo3 > 0 ? adjustBreak(b, from, lo3) : 0;
                    if (candidate > 0 && measureHeight(sliceOf(b, from, from + candidate, cont, false)).height >= m.lineH * 1.6 &&
                        tailHeight(candidate) >= m.lineH * 1.6) {
                        k = candidate;
                        justifyLast = false;
                    }
                }
            }
            // 表格：本頁至少留三列（六列以內的小表不拆），續頁至少兩列，否則整個表移到下一欄
            if (b.type === 'table' && k > 0 && from + k < n) {
                const left = n - from;
                if (!frameEmpty() && k < (left <= 6 ? left : 3))
                    k = 0;
                else if (left - k < 2 && k - (2 - (left - k)) >= 3)
                    k -= 2 - (left - k);
            }
            if (b.type === 'table' && k === 0 && frameEmpty())
                k = 1;
            // The final fragment can have different justification, notes and box
            // geometry from the binary-search probe. Never force an ordinary cut.
            if (k > 0 && tryPlace(sliceOf(b, from, from + k, cont, from + k < n, justifyLast))) {
                from += k;
                cont = true;
                if (from < n)
                    nextFrame();
                continue;
            }
            if (frameEmpty() && pageEmpty() && !page.span) {
                // A token longer than a whole empty frame may need an emergency
                // break. Keep all source units; never force the entire remaining
                // paragraph into a clipped frame or silently discard after a guard.
                const emergency = Math.max(1, lo);
                const count = Math.min(n - from, emergency);
                const part = sliceOf(b, from, from + count, cont, from + count < n, false);
                if (!tryPlace(part))
                    tryPlace(part, true);
                if (b.type === 'para' && safeFlowCut(unitChars(b.runs), from, count) !== count)
                    warnings.push(`「${c.title}」第 ${pages.length} 頁有過長詞串；已保留原文並在必要位置續排。`);
                from += count;
                cont = true;
                if (from < n)
                    nextFrame();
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
    if ((masterOpening || (styled && !c.part && chapterStyleDedicated(styled)) || partBreak) && c.blocks.length)
        startPage(false);
    // 尾注：章末加「注釋」標題與各條注釋（沿用正文的分頁）
    const placeFacing = (b) => {
        if (!b.facing || !PILOT.facing.includes(layout.template) || vertical || c.kind !== 'body' || c.part ||
            blockNoteIds(b).length || deferred.length)
            return false;
        const labels = en ? ['Source', 'Translation'] : layout.script === 'tc' ? ['原文', '譯文'] : ['原文', '译文'];
        const continued = en ? ' (continued)' : layout.script === 'tc' ? '（續）' : '（续）';
        const makeSide = (runs, side, part, exhausted = false) => '<section class="ip-facing-text" data-facing-part="' + (part + 1) + '"><p class="ip-parallel-label">' + labels[side] + (part ? continued : '') + '</p>' +
            (exhausted ? '<p class="ip-facing-empty">' + (en ? 'Text on this side has ended.' : layout.script === 'tc' ? '本側文字已完。' : '本侧文字已完。') + '</p>' :
                '<p class="ip-facing-prose">' + runsHTML(runs, ctxFor([]).label, vertical, deco) + '</p>') + '</section>';
        const fitsSide = (html) => {
            const el = m.append(m.span, html);
            const height = el?.getBoundingClientRect().height ?? 0;
            const wide = !!el && mathOverflow(el, m.span);
            el?.remove();
            return height > 0 && height <= m.bodySize - 1 && !wide;
        };
        // Preflight every slice before modifying any pages; an indivisible oversized
        // run or resource limit falls back without a partially committed pair.
        const splitSide = (runs, side) => {
            const total = unitCount(runs);
            const chunks = [];
            const block = { type: 'para', runs };
            let from = 0;
            while (from < total) {
                if (chunks.length >= 256)
                    return;
                const htmlFor = (count) => makeSide(sliceRuns(runs, from, from + count), side, chunks.length);
                const remaining = total - from;
                let count = remaining;
                if (!fitsSide(htmlFor(count))) {
                    let lo = 0, hi = remaining - 1;
                    while (lo < hi) {
                        const mid = Math.ceil((lo + hi) / 2);
                        if (fitsSide(htmlFor(mid)))
                            lo = mid;
                        else
                            hi = mid - 1;
                    }
                    if (!lo)
                        return;
                    count = adjustBreak(block, from, lo);
                    if (!count || !fitsSide(htmlFor(count)))
                        return;
                }
                chunks.push(htmlFor(count));
                from += count;
            }
            return chunks.length ? chunks : undefined;
        };
        const source = splitSide(b.left, 0), translation = splitSide(b.right, 1);
        if (!source || !translation)
            return false;
        const count = Math.max(source.length, translation.length);
        if (page.kind !== 'body' || !pageEmpty() || page.span)
            startPage(false);
        for (let i = 0; i < count; i++) {
            page.span = source[i] ?? makeSide([], 0, i, true);
            page.facing = 'source';
            startPage(false);
            page.span = translation[i] ?? makeSide([], 1, i, true);
            page.facing = 'translation';
            startPage(false);
        }
        return true;
    };
    const placeParallel = (b) => {
        if (b.facing && placeFacing(b))
            return;
        if (b.facing)
            warnings.push(`「${c.title}」對頁內容無法安全同步續排；改用同頁對照或順序接排。`);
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
                if (page.kind !== 'body' || !pageEmpty() || (page.span && !page.span.startsWith('<div class="ip-parallel-band">')))
                    startPage(false);
                const trial = m.append(m.span, html);
                const total = m.span.getBoundingClientRect().height;
                trial?.remove();
                if (total > m.bodySize - m.lineH * 3 && page.span)
                    startPage(false);
                page.span = (page.span ?? '') + html;
                m.reset(page.kind, cols, page.span, page.marginNotes, page.caseRail, partCls());
                return;
            }
        }
        warnings.push(`「${c.title}」對照段落無法同頁並排，改為原文、譯文順序接排。`);
        const labels = en ? ['Source: ', 'Translation: '] : layout.script === 'tc' ? ['原文：', '譯文：'] : ['原文：', '译文：'];
        [b.left, b.right].forEach((runs, j) => placeSplittable({ type: 'para', runs: [{ t: labels[j] }, ...runs] }));
    };
    const placeDiagram = (b) => {
        // Measure a full-width page-top band, avoiding unreadably small SVG text
        // in narrow columns. Preserve all nodes/edges as prose if it cannot fit.
        const width = m.span.parentElement.getBoundingClientRect().width / PX_PER_MM;
        if (!vertical && c.kind === 'body' && !c.part && width >= 109.5 && !blockNoteIds(b).length && !deferred.length) {
            const html = sliceOf(b, 0, Infinity, false, false).html;
            const probe = m.append(m.span, html);
            const h = m.blockSize(probe);
            probe?.remove();
            if (h > 0 && h <= m.bodySize - m.lineH * 3) {
                if (page.kind !== 'body' || !pageEmpty() || page.span)
                    startPage(false);
                page.span = html;
                m.reset(page.kind, cols, page.span, page.marginNotes, page.caseRail, partCls());
                return;
            }
        }
        warnings.push('「' + c.title + '」研究路徑圖空間或配置不足，改用完整文字路徑表述。');
        placeSplittable({ type: 'para', runs: [{ t: (b.label ?? '') + ' ' }, ...b.caption], ...(b.id ? { id: b.id } : {}) });
        for (const line of diagramText(b.graph))
            placeSplittable({ type: 'para', runs: [{ t: line }] });
    };
    const placePlate = (b) => {
        const width = m.span.parentElement.getBoundingClientRect().width / PX_PER_MM;
        if (!vertical && c.kind === 'body' && !c.part && width >= 120 && findImage(images, b.src) && !blockNoteIds(b).length && !deferred.length) {
            const html = sliceOf(b, 0, Infinity, false, false).html;
            const probe = m.append(m.span, html);
            const h = m.blockSize(probe);
            probe?.remove();
            if (h > 0 && h <= m.bodySize - m.lineH * 3) {
                if (page.kind !== 'body' || !pageEmpty() || page.span)
                    startPage(false);
                page.span = html;
                m.reset(page.kind, cols, page.span, page.marginNotes, page.caseRail, partCls());
                return;
            }
        }
        warnings.push('「' + c.title + '」圖版聯合排印空間或配置不足，依原順序排印圖像與著錄。');
        placeAtom({ ...b, record: undefined }, false);
        for (const [key, value] of b.record.rows)
            placeSplittable({ type: 'para', runs: [...key, { t: '：' }, ...value] });
    };
    const place = (b, i, list, toc = true) => {
        // 單獨成頁的圖之後，下一個區塊從新頁開始（章末不多出空頁）
        if (closePage) {
            closePage = false;
            if (!pageEmpty() || page.span)
                startPage(false);
        }
        if (b.type === 'figure' && b.record) {
            placePlate(b);
            return;
        }
        if (b.type === 'diagram') {
            placeDiagram(b);
            return;
        }
        if (b.type === 'parallel') {
            placeParallel(b);
            return;
        }
        if (b.type === 'pagebreak') {
            // 頁首的跨欄表也算本頁內容（章首標題不算）
            if (b.force || !pageEmpty() || deferred.length || (page.span && page.kind !== 'opening'))
                startPage(false);
            placeDeferred();
            return;
        }
        if (b.type === 'heading') {
            let s = sliceOf(b, 0, Infinity, false, false);
            const isLast = i === list.length - 1;
            // Probe before committing: rolling back a committed heading would
            // leave note numbering, notes and pending continuation leaves behind.
            if (!frameEmpty()) {
                const probe = measureHeight(s);
                if (!probe.fits || (!isLast && probe.remaining < m.lineH * 2.2)) {
                    nextFrame();
                    s = sliceOf(b, 0, Infinity, false, false);
                }
            }
            let placed = tryPlace(s);
            while (!placed && (!frameEmpty() || page.span || !pageEmpty())) {
                nextFrame();
                s = sliceOf(b, 0, Infinity, false, false);
                placed = tryPlace(s);
            }
            if (!placed)
                tryPlace(s, true);
            if (toc && b.level <= 3) {
                const text = runsText(b.runs.filter((r) => !r.fn));
                const partIntro = !!c.part && isPartIntroTitle(text);
                headings.push({ level: b.level, text, num: partIntro ? '' : b.num ?? '', page: pages.length - 1, ...(partIntro ? { partIntro: true } : {}), ...(b.alt ? { alt: b.alt } : {}) });
            }
            return;
        }
        // 稿件裡多空的行：只在欄中間留白，排到欄首或本欄放不下就略去，不把空白帶到下一頁
        if (b.type === 'para' && b.role === 'blank') {
            if (!frameEmpty())
                tryPlace(sliceOf(b, 0, Infinity, false, false));
            return;
        }
        if (b.type === 'figure' && b.editorialGroup !== undefined && (b.spread || b.tracks))
            warnings.push('「' + c.title + '」學術區塊內圖像保留正文順序，不使用獨立跨頁或跨軌浮動。');
        if (b.type === 'figure' && b.spread && b.editorialGroup === undefined) {
            if (placeSpreadFigure(b))
                return;
            warnings.push('「' + c.title + '」跨頁圖片無法套用；保留正文圖片。');
        }
        if (b.type === 'figure' && b.tracks && b.editorialGroup === undefined && placeTrackFigure(b))
            return;
        // 圖文繞排：圖就放在原稿位置（不往後挪），後面的段落從圖旁邊排起
        if (b.type === 'figure' && b.wrap && !vertical && b.editorialGroup === undefined && !b.record) {
            placeAtom(b, false);
            return;
        }
        if (b.type === 'figure' && b.place && b.editorialGroup === undefined && !b.spread && !b.tracks && placeFigureByChoice(b))
            return;
        if (spanTable(b))
            return;
        if (blockUnits(b) > 0)
            placeSplittable(b);
        else
            placeAtom(b, true);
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
            if (el && m.fits(fi) && tryPlace({ html: `<p class="ip-case-anchor"><a href="#${esc(ref)}">${label} ↗</a></p>`, noteIds: [] })) {
                page.aside.push(html);
                i += group.length - 1;
                yield;
                continue;
            }
            el?.remove();
            warnings.push(`「${c.title}」第 ${pages.length} 頁案例側欄空間不足，保留正文區塊。`);
        }
        if (c.part && i === c.blocks.length - 1) {
            partTail = true;
            m.pageClass('is-part-last');
        }
        place(c.blocks[i], i, c.blocks);
        yield;
    }
    // Every deferred figure eventually reaches a fresh frame. Do not silently
    // drop the remainder at an arbitrary queue length.
    while (deferred.length)
        nextFrame();
    if (endnotes && chapterNotes.size) {
        const title = en ? 'Notes' : layout.script === 'tc' ? '註釋' : '注释';
        const tail = [
            { type: 'heading', level: 3, runs: [{ t: title }] },
            ...[...chapterNotes.entries()].sort((a, b) => a[1] - b[1]).map(([id, n]) => ({ type: 'para', role: 'endnote', marker: `${n}`, runs: (c.notes.get(id) ?? [{ t: '（注釋內容缺漏）' }]).filter((r) => !r.fn) })),
        ];
        tail.forEach((b, i) => place(b, i, tail, false));
    }
    // A facing pair opens a fresh body page for following material; do not retain
    // that placeholder when the pair is the last content of the chapter.
    const last = pages[pages.length - 1];
    if (last?.kind === 'body' && !last.span && !last.notes.length && !last.aside?.length && last.frames.every(f => !f.length) && (pages[pages.length - 2]?.facing === 'translation' || pages[pages.length - 2]?.spread === 'right'))
        pages.pop();
    // Rebalance only the active, ordinary final leaf. Source ranges are
    // collected at successful placement, not reconstructed from rendered HTML.
    // Keep headings, notes, explicit breaks, figures and special layouts intact.
    if (layout.balanceLastColumns && cols === 2 && !vertical && c.kind === 'body' && !c.part &&
        last === page && pages[pages.length - 1] === page && page.kind === 'body' &&
        !page.span && !page.deco && !page.overflow && !page.facing && !page.spread &&
        !page.marginNotes && !page.caseRail && !page.noteContinuation &&
        !page.notes.length && !pendingNotePages.length && !page.aside?.length) {
        const recorded = balanceRanges.get(page) ?? [];
        if (recorded.length > 0 && recorded.length === page.frames.flat().length) {
            const merged = [];
            for (const range of recorded) {
                const previous = merged[merged.length - 1];
                if (previous && previous.block === range.block && previous.to === range.from)
                    previous.to = range.to;
                else
                    merged.push({ ...range });
            }
            const total = merged.reduce((sum, r) => sum + r.to - r.from, 0);
            const original = page.frames.map(f => [...f]);
            const originalHeights = m.frames.map((_, i) => m.frames[i].clientHeight - m.remaining(i));
            let bestScore = Math.abs(originalHeights[0] - originalHeights[1]);
            let best;
            const tried = new Map();
            // Map a candidate cut back onto original paragraph units. Preserve
            // formatting and paragraph indentation, including continuation from
            // the previous physical page. No arbitrary HTML slicing.
            const trial = (target) => {
                let cursor = 0;
                const left = [], right = [];
                let actual = 0;
                let valid = true;
                for (const range of merged) {
                    const length = range.to - range.from;
                    if (target >= cursor + length) {
                        left.push(range);
                        actual += length;
                    }
                    else if (target <= cursor)
                        right.push(range);
                    else {
                        const count = safeFlowCut(unitChars(range.block.runs), range.from, target - cursor);
                        if (count > 0) {
                            left.push({ ...range, to: range.from + count });
                            actual += count;
                        }
                        right.push({ ...range, from: range.from + count });
                    }
                    cursor += length;
                }
                if (!left.length || !right.length)
                    return target < total / 2 ? -Infinity : Infinity;
                const hit = tried.get(actual);
                if (hit !== undefined)
                    return hit;
                m.reset('body', 2);
                const html = [[], []];
                const halves = [left, right];
                for (let i = 0; i < 2; i++) {
                    for (const range of halves[i]) {
                        const n = blockUnits(range.block);
                        const fragment = sliceOf(range.block, range.from, range.to, range.from > 0, range.to < n, false).html;
                        const el = m.append(m.frames[i], fragment);
                        if (!el) {
                            valid = false;
                            continue;
                        }
                        html[i].push(el.outerHTML);
                        const frame = m.frames[i];
                        if (el.scrollWidth > el.clientWidth + 1 || frame.scrollWidth > frame.clientWidth + 1)
                            valid = false;
                    }
                }
                const heights = m.frames.map((f, i) => f.clientHeight - m.remaining(i));
                const difference = heights[0] - heights[1];
                tried.set(actual, difference);
                // Require at least two actual body lines on both sides and, when
                // cutting within a paragraph, two lines of that paragraph each side.
                const a = left[left.length - 1], z = right[0];
                if (a.block === z.block) {
                    const first = m.frames[0].lastElementChild;
                    const second = m.frames[1].firstElementChild;
                    if (m.blockSize(first) < m.lineH * 1.6 || m.blockSize(second) < m.lineH * 1.6)
                        valid = false;
                }
                if (valid && m.fits(1) && heights.every(h => h >= m.lineH * 1.6) &&
                    Math.abs(difference) < bestScore - .5) {
                    bestScore = Math.abs(difference);
                    best = html;
                }
                return difference;
            };
            if (total > 1 && bestScore > m.lineH) {
                // Bounded measured search, supplemented by paragraph boundaries
                // near the midpoint. Never stretch type or change page count.
                let lo = 1, hi = total - 1;
                for (let attempt = 0; attempt < 20 && lo <= hi; attempt++) {
                    const mid = Math.floor((lo + hi) / 2), diff = trial(mid);
                    if (diff > 0)
                        hi = mid - 1;
                    else
                        lo = mid + 1;
                }
                let cursor = 0;
                const boundaries = merged.slice(0, -1).map(r => { cursor += r.to - r.from; return cursor; });
                for (const point of boundaries.sort((a, b) => Math.abs(a - lo) - Math.abs(b - lo)).slice(0, 8))
                    trial(point);
                if (best && bestScore + m.lineH * .5 < Math.abs(originalHeights[0] - originalHeights[1]))
                    page.frames = best;
                // Restore the actual chosen page in the measurer, even on fallback.
                m.reset('body', 2);
                page.frames.forEach((fragments, i) => { m.frames[i].innerHTML = fragments.join(''); });
                if (!m.fits(1)) {
                    page.frames = original;
                    m.reset('body', 2);
                    original.forEach((fragments, i) => { m.frames[i].innerHTML = fragments.join(''); });
                }
            }
        }
    }
    flushNotePages();
    // 編首語收尾線只畫在最後一頁（量測時每頁都預留了收尾的空間）
    if (c.part) {
        const text = pages.filter((p) => p.partIntro && p.frames.some((f) => f.length));
        if (text.length) {
            text[0].partStart = true;
            text[text.length - 1].partEnd = true;
        }
    }
    return { pages, headings, warnings };
}
/**
 * 依序排放已經寫好的 HTML（目錄、索引條目），放不下就換欄或換頁；第一頁有跨欄標題。
 * keep 的條目（索引的分組標題）不會單獨留在欄尾。
 */
const flowCache = new Map();
export function flowAtoms(m, firstKind, restKind, span, atoms, cols = 1) {
    const pages = [];
    let page;
    let fi = 0;
    const start = (first) => {
        page = { kind: first ? firstKind : restKind, span: first ? span : undefined, frames: Array.from({ length: cols }, () => []), notes: [] };
        pages.push(page);
        m.reset(page.kind, cols, page.span);
        fi = 0;
    };
    const next = () => {
        if (fi < cols - 1)
            fi++;
        else
            start(false);
    };
    start(true);
    const list = atoms.map((a) => (typeof a === 'string' ? { html: a } : a));
    // 目錄與索引每次組冊都要排好幾輪，內容沒變就直接用上次的結果
    const key = `${m.sig}\u0001${firstKind}\u0001${restKind}\u0001${cols}\u0001${span}\u0001${list.map((a) => (a.keep ? '!' : '') + a.html).join('\u0002')}`;
    const hit = flowCache.get(key);
    if (hit)
        return hit.map((p) => ({ ...p, frames: p.frames.map((f) => [...f]) }));
    // 一次放一批再量（每次量都會觸發排版，逐條量在幾百條的目錄或索引上很慢）
    let i = 0;
    let chunk = 48;
    while (i < list.length) {
        const frame = m.frames[fi];
        const before = frame.childElementCount;
        const batch = list.slice(i, i + chunk);
        frame.insertAdjacentHTML('beforeend', batch.map((a) => a.html).join(''));
        const els = [...frame.children].slice(before);
        if (els.length !== batch.length) {
            // 有條目不是剛好一個元素：退回逐條量
            if (batch.length > 1) {
                for (const el of els)
                    el.remove();
                chunk = 1;
                continue;
            }
            const fits = !els.length || m.fits(fi);
            if (fits || before === 0) {
                if (!fits)
                    page.overflow = true;
                page.frames[fi].push(batch[0].html);
                i++;
                if (!fits && i < list.length)
                    next();
                continue;
            }
            for (const el of els)
                el.remove();
            next();
            continue;
        }
        // 找第一條超出欄的（同一輪只讀版面，不改 DOM，只排版一次）
        const limit = frame.clientHeight + 0.5;
        let k = els.findIndex((el) => (m.vertical ? el.offsetLeft < -0.5 : el.offsetTop + el.offsetHeight > limit));
        if (k < 0) {
            for (const a of batch)
                page.frames[fi].push(a.html);
            i += batch.length;
            chunk = Math.min(chunk * 2, 400);
            continue;
        }
        // 欄是空的時，第一條放不下也照放（不然永遠排不完）
        if (k === 0 && before === 0) {
            k = 1;
            page.overflow = true;
        }
        // 上一批最後一條是分組標題、這一批第一條就放不下：標題一起移到下一欄
        else if (k === 0 && before > 1 && list[i - 1]?.keep) {
            els[0].previousElementSibling?.remove();
            page.frames[fi].pop();
            i--;
        }
        // 分組標題（keep）不單獨留在欄尾
        else if (k > 0 && batch[k - 1].keep && before + k - 1 > 0)
            k--;
        for (const el of els.slice(k))
            el.remove();
        for (const a of batch.slice(0, k))
            page.frames[fi].push(a.html);
        i += k;
        chunk = 48;
        if (i < list.length)
            next();
    }
    flowCache.set(key, pages.map((p) => ({ ...p, frames: p.frames.map((f) => [...f]) })));
    if (flowCache.size > 48)
        flowCache.delete(flowCache.keys().next().value);
    return pages;
}
