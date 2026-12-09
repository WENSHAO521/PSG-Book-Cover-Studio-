import { publicationTemplate, publicationOrder, type PublicationSection } from './publicationRecord';
import { colophonText, type ColophonText, type ColophonMedium } from './colophon';
import { FIT_LIMITS } from './colophonFields';
import { colophonMasterClass, colophonMasterFamilies, colophonMasterFontKind } from './colophonMasters';
import { colophonAlignmentOf, justifyColophonText, colophonNoticeParagraphs } from './colophonAlignment';
import { customFontMeta } from './customFonts';
import { familyOf, libraryFont, snapToWeights, variationSettings } from './fontLibrary';
import { ensureFamilies } from './fontLoader';
import {isOnlineFontId} from './onlineFontIdentity';
import {pinnedBookFamily} from './onlineFontReference';
import type { LanguageTag } from './languages';
import { bookOf } from './project';
import type { ColophonLayout, Project } from './types';

/**
 * 版權頁的唯一排法。封面工作區的預覽與列印、內文排版的書頁、「版權頁」頁面、獨立 PDF、整書 PDF 與「全套」頁的預覽
 * 都用這裡產生的 HTML 與 src/styles/colophon.css，資料一律來自 colophonText()。
 *
 * fitColophon() 是正式輸出的入口：先照設定排；放不下時依序
 *   1. 合併重複資訊（即使選了詳細版）；
 *   2. 在合理範圍內縮小區塊、欄位、段落間距與行距；
 *   3. 在可讀性範圍內縮小字號（不低於 6.5 pt 或使用者設定的最小字號）；
 *   4. 仍放不下就分頁（不截斷、不裁切、不隱藏）。
 * 每一步都記錄在 steps 裡，預覽與品質檢查據此說明做了什麼。
 */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** 全景印務標誌（與 QjywMark 相同的圖形），版權頁裡提到全景印務的那一行前面用。 */
const MARK_SVG = '<svg class="cp-mark" viewBox="0 0 64 64" aria-hidden="true"><rect x="8" y="4" width="48" height="56" rx="5" fill="#c8102e"/><rect x="2" y="24" width="60" height="16" fill="#ffffff"/><path d="M2 36.5C10 36.5 13 30 19 30S26 34.5 32 34.5 40 27 46 27 55 33 62 33" fill="none" stroke="#16181d" stroke-width="3.2"/></svg>';

/** 兼容需要逐行讀取舊版聲明的呼叫端。 */
export const noticeLines = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

const mentionsQjyw = (s: string) => /全景印[務务]/.test(s);

type Section = PublicationSection;

/** Explicit language stacks also cover a secondary Chinese language block. */
const langStack = (lang: LanguageTag, master?: ColophonLayout['master']) =>
  colophonMasterFamilies(master,lang).map(f => '&quot;' + f + '&quot;').join(',') + ',' + (colophonMasterFontKind(master) === 'sans' ? 'sans-serif' : 'serif');

function fontStyle(lang: LanguageTag, master?: ColophonLayout['master']): string {
  return 'font-family:' + langStack(lang,master);
}

/**
 * 內文「版權頁」字體角色（layout.fontSlots.colophon）：選的字族在前，缺字退回語言字體。
 * 寫在 .cp 上，獨立版權頁、封面列印與內文書頁因此用同一種字體量度與輸出。
 */
function slotFont(project: Project, lang: LanguageTag): { css: string; family?: string; weight?: number } {
  const slot = project.interior?.layout.fontSlots?.colophon;
  const online=!!slot&&isOnlineFontId(slot.font);
  const fam=slot?(online?pinnedBookFamily(slot.font,slot.onlinePin):familyOf(slot.font)):undefined;
  if (!slot || !fam) return { css: '' };
  const lib = libraryFont(slot.font);
  const meta = customFontMeta(slot.font);
  const axes = lib?.axes ?? meta?.axes;
  const fallback = lang === 'zh-Hans' ? '&quot;QJ Latin Serif&quot;,&quot;Noto Serif SC&quot;,&quot;Noto Serif TC&quot;,serif'
    : lang === 'zh-Hant' ? '&quot;QJ Latin Serif&quot;,&quot;Noto Serif TC&quot;,&quot;Noto Serif SC&quot;,serif' : langStack(lang);
  const fv = online?undefined:variationSettings(slot.axes, axes);
  const weight = slot.weight ? (online?slot.weight:snapToWeights(slot.weight, lib?.weights ?? meta?.weights ?? [400], axes?.find((a) => a.tag === 'wght'))) : undefined;
  return {
    family: fam, weight,
    css: 'font-family:&quot;' + fam + '&quot;,' + fallback
      + (weight !== undefined ? ';font-weight:' + weight : '')
      + (fv ? ';font-variation-settings:' + fv.replace(/"/g, '&quot;') : '') + ';font-synthesis:none',
  };
}

/** 版式參數：字號、行距與間距縮放（自動適配時改變）。 */
interface Look { fontSize: number; leading: number; gapScale: number; labelWidth?: number }
const lookOf = (layout: ColophonLayout): Look => ({ fontSize: layout.fontSize, leading: layout.leading, gapScale: 1 });

function styleVars(layout: ColophonLayout, look: Look): string {
  const r = (n: number) => String(Math.round(n * 1000) / 1000);
  return [
    '--cp-size:' + r(look.fontSize) + 'pt', '--cp-leading:' + r(look.leading),
    ...(look.labelWidth === undefined ? [] : ['--cp-label-track:min(' + r(look.labelWidth) + 'px,var(--cp-label-cap))']),
    '--cp-gap:' + r(layout.paragraphGap * look.gapScale) + 'mm',
    '--cp-block-gap:' + r((layout.blockGap ?? layout.paragraphGap) * look.gapScale) + 'mm',
    // 欄位間距：未設定時不寫，表格式欄位用 CSS 預設 0.15 mm、逐行式為 0
    ...(layout.fieldGap !== undefined || look.gapScale !== 1 ? ['--cp-field-gap:' + r((layout.fieldGap ?? 0.15) * look.gapScale) + 'mm'] : []),
    '--cp-top:' + layout.marginTop + 'mm', '--cp-side:' + layout.marginSide + 'mm', '--cp-bottom:' + layout.marginBottom + 'mm',
    '--cp-rule:' + (layout.rules ? '0.4pt solid currentColor' : '0'),
    '--cp-double-rule:' + (layout.rules ? '1.2pt double currentColor' : '0'),
    '--cp-rights-rule:' + (layout.rules ? '1.2pt solid currentColor' : '0'),
  ].join(';');
}

/** 一頁的內容切片：CIP 行、欄位、聲明段落（皆為原文的連續片段）。 */
interface Slice { cip: string[]; cipHead: boolean; rows: [string, string][]; keys?: (string | undefined)[]; notice: string }
const wholeSlice = (t: ColophonText): Slice => ({ cip: t.cip, cipHead: true, rows: t.rows, keys: t.keys, notice: t.notice });

/** 一種語言的版權頁段落（CIP、欄位、聲明），依模板排序。 */
function sectionHTML(t: Slice, order: Section[], mark: boolean, alignment: ColophonLayout['alignment']): string {
  const prose = (value: string, kind: 'rights' | 'catalog' | 'value', fieldKey?: string) => justifyColophonText(value, kind, alignment, fieldKey) ? ' class="cp-prose"' : '';
  const notice = colophonNoticeParagraphs(t.notice).map((p) => '<p' + prose(p,'rights') + '>' + esc(p).replace(/\r?\n/g, '<br>') + '</p>').join('');
  const catalog = t.cip.map((line, i) => '<p' + (i === 0 && t.cipHead ? ' class="cp-cip-head"' : prose(line,'catalog')) + '>' + (line ? esc(line) : '<br>') + '</p>').join('');
  const rows = t.rows.map(([key, value], i) => '<div><dt>' + esc(key) + '</dt><dd' + prose(value,'value',t.keys?.[i]) + '>' + (mark && mentionsQjyw(value) ? MARK_SVG : '') + esc(value) + '</dd></div>').join('');
  const sections: Record<Section, string> = {
    catalog: catalog ? '<div class="cp-cip">' + catalog + '</div>' : '',
    rows: rows ? '<dl class="cp-rows">' + rows + '</dl>' : '',
    rights: t.notice ? '<div class="cp-notice">' + notice + '</div>' : '',
  };
  return order.map((section) => sections[section]).join('');
}

const templateOf = (p: Project) => publicationTemplate(p.content.colophon);
const orderOf = (p: Project) => publicationOrder(p.content.colophon);

/** 外框 .cp：字號、間距、語言字體與版權頁字體角色。 */
function shell(p: Project, lang: LanguageTag, dir: string, look: Look, body: string, extra = '', attrs = ''): string {
  const { layout } = p.content.colophon;
  const slot = slotFont(p, lang).css;
  return '<div class="cp' + (layout.markTone === 'mono' ? ' cp-mono' : '') + ' cp-template-' + templateOf(p) + (layout.autoJurisdictionTemplate && p.content.colophon.jurisdiction !== 'legacy' ? ' cp-publication-record' : '') + colophonMasterClass(layout.master) + ' cp-align-' + colophonAlignmentOf(layout.alignment) + extra
    + '" lang="' + lang + '" dir="' + dir + '"' + attrs + ' style="' + styleVars(layout, look) + ';' + (slot || fontStyle(lang, layout.master)) + '">' + body + '</div>';
}

/** 雙語同頁（上下或左右）。 */
function bilingualHTML(p: Project, t: ColophonText, look: Look, attrs = ''): string {
  const { mark, bilingual } = p.content.colophon;
  const mode = bilingual ?? 'stack';
  const part = (x: ColophonText, cls: string) => {
    const slot = slotFont(p, x.lang).css;
    return '<div class="cp-lang ' + cls + '" lang="' + x.lang + '" dir="' + x.dir + '" style="' + (slot || fontStyle(x.lang, p.content.colophon.layout.master)) + '">' + sectionHTML(wholeSlice(x), orderOf(p), mark, p.content.colophon.layout.alignment) + '</div>';
  };
  return shell(p, t.lang, t.dir, look, part(t, 'cp-lang-1') + part(t.second!, 'cp-lang-2'), ' cp-bilingual cp-bilingual-' + mode, attrs);
}

const sliceHTML = (p: Project, t: ColophonText, s: Slice, look: Look, attrs = '') => shell(p, t.lang, t.dir, look, sectionHTML(s, orderOf(p), p.content.colophon.mark, p.content.colophon.layout.alignment), '', attrs);

/**
 * 版權頁內容（CIP、版權欄位、版權聲明），照設定排、不做自動適配；不含頁面框，內容貼齊下方。
 * 雙語版權頁：stack＝上下排列，columns＝左右兩欄；pages＝第二語言另起一頁（由 colophonSecondHTML 輸出）。
 * 正式輸出請用 colophonPages()（含溢出處理）。
 */
export function colophonBlockHTML(project: Project, volume: number, draftPreview = false): string {
  const t = colophonText(project, volume, 'print', draftPreview);
  const look = lookOf(project.content.colophon.layout);
  const mode = t.second ? project.content.colophon.bilingual ?? 'stack' : null;
  return t.second && mode !== 'pages' ? bilingualHTML(project, t, look) : sliceHTML(project, t, wholeSlice(t), look);
}

/** 雙語版權頁設為「分頁」時，第二語言那一頁的內容（照設定排）；其他情況回傳空字串。 */
export function colophonSecondHTML(project: Project, volume: number, draftPreview = false): string {
  const t = colophonText(project, volume, 'print', draftPreview);
  if (!t.second || project.content.colophon.bilingual !== 'pages') return '';
  return sliceHTML(project, t.second, wholeSlice(t.second), lookOf(project.content.colophon.layout));
}

/* ------------------------------------------------------------------ */
/* 自動版面適配與分頁                                                    */
/* ------------------------------------------------------------------ */

export type FitStepKind = 'merge' | 'spacing' | 'font' | 'split';
export interface FitStep { kind: FitStepKind; message: string }

export interface ColophonFit {
  /** 每頁一段 .cp HTML（放進成品尺寸的頁面框） */
  pages: string[];
  /** 依序套用的處理 */
  steps: FitStep[];
  fontSize: number;
  leading: number;
  gapScale: number;
  /** 套用了溢出處理第一步（合併重複資訊） */
  merged: boolean;
  /** 仍有內容超出版心：單一不可分的項目比整頁還高，或關閉了分頁 */
  overflow: boolean;
  /** 有實際量度（瀏覽器環境）；沒有時只照設定排 */
  measured: boolean;
}

let fontEpoch = 0;
let epochListening = false;
function listenFonts() {
  if (epochListening || typeof document === 'undefined' || !document.fonts?.addEventListener) return;
  epochListening = true;
  document.fonts.addEventListener('loadingdone', () => { fontEpoch++; });
}

const PRINT_SAFETY_MM = 2;

/** 量度器：一張隱藏的成品尺寸頁面，回傳某段 HTML 是否放得下。 */
function createMeasurer(project: Project, volume: number): { fits: (html: string) => boolean; labelWidth: (html: string) => number | undefined; done: () => void } | null {
  if (typeof document === 'undefined' || !document.body) return null;
  const { trimWidth, trimHeight } = bookOf(project, volume).block;
  const sheet = document.createElement('div');
  sheet.className = 'cp-page';
  Object.assign(sheet.style, {
    position: 'absolute', visibility: 'hidden', pointerEvents: 'none',
    // 列印時的斷行與螢幕量度可能差一點：量度時頁高少 2 mm 作安全餘量，避免列印溢到下一頁
    inset: '0 auto auto 0', width: trimWidth + 'mm', height: (trimHeight - PRINT_SAFETY_MM) + 'mm',
  });
  document.body.append(sheet);
  return {
    fits: (html) => {
      sheet.innerHTML = html;
      const page=sheet.getBoundingClientRect();
      const content=sheet.firstElementChild?.getBoundingClientRect();
      return !!content && content.top>=page.top-0.5 && content.bottom<=page.bottom+0.5 && content.left>=page.left-0.5 && content.right<=page.right+0.5 && !(sheet.scrollHeight - sheet.clientHeight > 1 || sheet.scrollWidth - sheet.clientWidth > 1);
    },
    // Measure the full language record at the same page width, type size and
    // font as the candidate pages. Only aligned grid masters have two tracks.
    labelWidth: (html) => {
      sheet.innerHTML = html;
      const rows = sheet.querySelector<HTMLElement>('.cp-rows');
      if (!rows || getComputedStyle(rows).display !== 'grid') return undefined;
      const tracks = getComputedStyle(rows).gridTemplateColumns.trim().split(/\s+/);
      if (tracks.length !== 2 || !tracks.every(t => /^\d+(?:\.\d+)?px$/.test(t))) return undefined;
      const width = parseFloat(tracks[0]!);
      return Number.isFinite(width) && width > 0 ? width : undefined;
    },
    done: () => sheet.remove(),
  };
}

type Unit =
  | { kind: 'cip'; from: number; to: number }
  | { kind: 'row'; i: number }
  | { kind: 'para'; p: number; from: number; to: number };

const paragraphs = colophonNoticeParagraphs;

function unitsOf(t: ColophonText, order: Section[]): Unit[] {
  const paras = paragraphs(t.notice);
  return order.flatMap((section): Unit[] => {
    if (section === 'catalog') return t.cip.length ? [{ kind: 'cip', from: 0, to: t.cip.length }] : [];
    if (section === 'rows') return t.rows.map((_, i) => ({ kind: 'row', i }));
    return paras.map((para, p) => ({ kind: 'para', p, from: 0, to: para.split(/\r?\n/).length }));
  });
}

/** 把不可再放進空白頁的單元拆成逐行單元。 */
function explode(u: Unit): Unit[] {
  if (u.kind === 'cip' && u.to - u.from > 1) return Array.from({ length: u.to - u.from }, (_, k) => ({ kind: 'cip', from: u.from + k, to: u.from + k + 1 }));
  if (u.kind === 'para' && u.to - u.from > 1) return Array.from({ length: u.to - u.from }, (_, k) => ({ kind: 'para', p: u.p, from: u.from + k, to: u.from + k + 1 }));
  return [u];
}

function sliceOf(t: ColophonText, units: Unit[]): Slice {
  const paras = paragraphs(t.notice);
  const cip: string[] = [];
  let cipHead = false;
  const rows: [string, string][] = [];
  const keys: (string | undefined)[] = [];
  const notice: string[] = [];
  let lastP = -1;
  for (const u of units) {
    if (u.kind === 'cip') {
      if (!cip.length && u.from === 0) cipHead = true;
      cip.push(...t.cip.slice(u.from, u.to));
    } else if (u.kind === 'row') { rows.push(t.rows[u.i]!); keys.push(t.keys?.[u.i]); }
    else {
      const lines = paras[u.p]!.split(/\r?\n/).slice(u.from, u.to).join('\n');
      if (u.p === lastP) notice[notice.length - 1] += '\n' + lines;
      else notice.push(lines);
      lastP = u.p;
    }
  }
  return { cip, cipHead, rows, keys, notice: notice.join('\n\n') };
}

/** 依序填頁；單一單元放不下空白頁時先拆行，仍放不下就獨佔一頁並標記溢出（內容不刪）。 */
function paginate(p: Project, t: ColophonText, look: Look, fits: (html: string) => boolean): { slices: Slice[]; overflow: boolean } {
  const queue = unitsOf(t, orderOf(p));
  const pages: Unit[][] = [];
  let current: Unit[] = [];
  let overflow = false;
  const ok = (units: Unit[]) => fits(sliceHTML(p, t, sliceOf(t, units), look));
  while (queue.length) {
    const u = queue.shift()!;
    if (ok([...current, u])) { current.push(u); continue; }
    if (current.length) { pages.push(current); current = []; queue.unshift(u); continue; }
    const parts = explode(u);
    if (parts.length > 1) { queue.unshift(...parts); continue; }
    overflow = true;
    pages.push([u]);
  }
  if (current.length) pages.push(current);
  return { slices: pages.map((units) => sliceOf(t, units)), overflow };
}

const fitCache = new Map<string, ColophonFit>();
const FIT_CACHE_MAX = 40;

const fmt = (n: number) => String(Math.round(n * 100) / 100);

/** Try every descending step and the exact configured floor, even when the
 * starting value is not on the step lattice. Never go below that floor. */
export function fitDescending(start: number, floor: number, step: number): number[] {
  if (start <= floor || step <= 0) return [];
  const values: number[] = [];
  for (let i = 1; ; i++) {
    const candidate = Math.round((start - step * i) * 1000) / 1000;
    if (candidate <= floor) break;
    if (candidate < start && candidate !== values.at(-1)) values.push(candidate);
  }
  return [...values, floor];
}
const spacingLabel = (base: Look, l: Look) => '間距 ' + Math.round(l.gapScale * 100) + '%' + (l.leading < base.leading ? '、行距 ' + fmt(l.leading) + ' 倍' : '');

/**
 * 版權頁正式排法（含自動版面適配與分頁）。預覽、內文書頁、獨立 PDF、整書 PDF 都用這個結果。
 * 結果依內容、版式、成品尺寸與字體載入狀態快取。
 */
export function fitColophon(project: Project, volume: number, draftPreview = false, medium: ColophonMedium = 'print'): ColophonFit {
  listenFonts();
  const col = project.content.colophon;
  const layout = col.layout;
  const t0 = colophonText(project, volume, medium, draftPreview);
  const t1 = colophonText(project, volume, medium, draftPreview, true);
  const block = bookOf(project, volume).block;
  const key = JSON.stringify([t0, t1, layout, col.jurisdiction, templateOf(project), orderOf(project), col.bilingual, col.mark, block.trimWidth, block.trimHeight, project.interior?.layout.fontSlots?.colophon ?? null, medium, draftPreview, typeof document !== 'undefined' && !!document.body, fontEpoch]);
  const onlineSlot=isOnlineFontId(project.interior?.layout.fontSlots?.colophon?.font);
  const hit=onlineSlot?undefined:fitCache.get(key);
  if (hit) return hit;

  const base = lookOf(layout);
  const pagesMode = !!t0.second && col.bilingual === 'pages';
  const parts = (t: ColophonText): ColophonText[] => (t.second ? [{ ...t, second: undefined }, t.second] : [t]);
  // 照目前狀態排出的頁面（未分頁）：雙語分頁時每種語言一頁
  const render = (t: ColophonText, look: Look): string[] => (t.second
    ? pagesMode ? parts(t).map((x) => sliceHTML(project, x, wholeSlice(x), look)) : [bilingualHTML(project, t, look)]
    : [sliceHTML(project, t, wholeSlice(t), look)]);
  const label = (pages: string[]) => pages.map((html, i) => html.replace('<div class="cp', '<div data-cp-page="' + (i + 1) + '" data-cp-pages="' + pages.length + '" class="cp'));

  const m = createMeasurer(project, volume);
  const finish = (fit: ColophonFit) => {
    m?.done();
    const out = { ...fit, pages: label(fit.pages) };
    // 字體還在載入時量到的結果不快取：載入完成後下一次排版會重新量度
    if (onlineSlot || (typeof document !== 'undefined' && document.fonts?.status === 'loading')) return out;
    if (fitCache.size >= FIT_CACHE_MAX) fitCache.delete(fitCache.keys().next().value!);
    fitCache.set(key, out);
    return out;
  };
  const result = (pages: string[], look: Look, steps: FitStep[], merged: boolean, overflow = false): ColophonFit =>
    ({ pages, steps, fontSize: look.fontSize, leading: look.leading, gapScale: look.gapScale, merged, overflow, measured: !!m });

  const first = render(t0, base);
  if (!m) return finish(result(first, base, [], false));
  const allFit = (pages: string[]) => pages.every((html) => m.fits(html));
  if (allFit(first)) return finish(result(first, base, [], false));

  const steps: FitStep[] = [];
  let text = t0;
  let look = base;
  const auto = layout.autoFit !== false;
  if (auto) {
    // 1. 合併重複資訊
    if (JSON.stringify(t1) !== JSON.stringify(t0)) {
      text = t1;
      steps.push({ kind: 'merge', message: '合併重複資訊（原著初版一行、底本與版本一行、版次印次一行、同名職務一行）' });
      const pages = render(text, look);
      if (allFit(pages)) return finish(result(pages, look, steps, true));
    }
    // 2. 縮小區塊、欄位與段落間距，再收緊行距（不低於 1.3 倍）
    const minLeading = Math.min(base.leading, FIT_LIMITS.minLeading);
    const spacing: Look[] = [];
    for (const g of [0.75, 0.5, FIT_LIMITS.minGapScale]) spacing.push({ ...base, gapScale: g });
    for (const l of fitDescending(base.leading, minLeading, 0.05)) spacing.push({ ...base, gapScale: FIT_LIMITS.minGapScale, leading: l });
    let spaced: Look | null = null;
    for (const s of spacing) {
      look = s;
      if (allFit(render(text, s))) { spaced = s; break; }
    }
    const spacingMsg = (l: Look) => '縮小間距至 ' + Math.round(l.gapScale * 100) + '%' + (l.leading < base.leading ? '、行距 ' + fmt(base.leading) + '→' + fmt(l.leading) + ' 倍' : '');
    if (spaced) {
      steps.push({ kind: 'spacing', message: spacingMsg(spaced) });
      return finish(result(render(text, spaced), spaced, steps, text === t1));
    }
    if (spacing.length) steps.push({ kind: 'spacing', message: spacingMsg(look) });
    // 3. 在可讀性範圍內縮小字號
    const minFont = Math.min(base.fontSize, Math.max(FIT_LIMITS.minFontSize, layout.minFontSize ?? FIT_LIMITS.minFontSize));
    for (const f of fitDescending(base.fontSize, minFont, 0.25)) {
      const s = { ...look, fontSize: f };
      if (allFit(render(text, s))) {
        steps.push({ kind: 'font', message: '字號 ' + fmt(base.fontSize) + '→' + fmt(s.fontSize) + ' pt' });
        return finish(result(render(text, s), s, steps, text === t1));
      }
      look = s;
    }
    if (look.fontSize < base.fontSize) steps.push({ kind: 'font', message: '字號已縮至可讀下限 ' + fmt(look.fontSize) + ' pt 仍放不下' });
  }
  // 4a. 雙語同頁放不下：先改為每種語言各一頁（剛好兩頁），同樣依序試設定值、縮間距、縮字號
  if (layout.allowSplit !== false && text.second && !pagesMode && auto) {
    const minLeading = Math.min(base.leading, FIT_LIMITS.minLeading);
    const minFont = Math.min(base.fontSize, Math.max(FIT_LIMITS.minFontSize, layout.minFontSize ?? FIT_LIMITS.minFontSize));
    const tries: Look[] = [base, ...[0.75, 0.5, FIT_LIMITS.minGapScale].map((g) => ({ ...base, gapScale: g }))];
    for (const l of fitDescending(base.leading, minLeading, 0.05)) tries.push({ ...base, gapScale: FIT_LIMITS.minGapScale, leading: l });
    const tight = tries.at(-1)!;
    for (const f of fitDescending(base.fontSize, minFont, 0.25)) tries.push({ ...tight, fontSize: f });
    for (const s of tries) {
      const pages = parts(text).map((x) => sliceHTML(project, x, wholeSlice(x), s));
      if (allFit(pages)) {
        steps.push({ kind: 'split', message: '雙語分為 2 頁（每種語言一頁' + (s.fontSize < base.fontSize ? '，字號 ' + fmt(s.fontSize) + ' pt' : s !== base ? '，' + spacingLabel(base, s) : '') + '）' });
        return finish(result(pages, s, steps, text === t1));
      }
    }
  }
  // 4b. 分頁：回到設定的字號與間距（合併保留），依序填頁，不截斷
  if (layout.allowSplit !== false) {
    const slices = parts(text).map((x) => {
      // Freeze the label track once per language for the entire multi-page record.
      // Use this identical width during pagination and final rendering.
      const labelWidth = m.labelWidth(sliceHTML(project, x, wholeSlice(x), base));
      const pageLook = { ...base, labelWidth };
      return { x, pageLook, ...paginate(project, x, pageLook, m.fits) };
    });
    const pages = slices.flatMap(({ x, pageLook, slices: s }) => s.map((slice) => sliceHTML(project, x, slice, pageLook)));
    const overflow = slices.some((s) => s.overflow);
    steps.push({ kind: 'split', message: '分為 ' + pages.length + ' 頁（字號與間距恢復設定值，內容完整保留）' });
    return finish(result(pages, base, steps, text === t1, overflow));
  }
  return finish(result(render(text, look), look, steps, text === t1, true));
}

/** 正式輸出的版權頁各頁 HTML（含自動適配與分頁）。 */
export const colophonPages = (project: Project, volume: number, draftPreview = false, medium: ColophonMedium = 'print'): string[] => fitColophon(project, volume, draftPreview, medium).pages;

/** 等實際出版語言所需的字型切片到位（含版權頁字體角色），再量度或輸出。 */
export async function loadColophonFonts(project: Project, volume: number, draftPreview = false, medium: ColophonMedium = 'print'): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const text = colophonText(project, volume, medium, draftPreview);
  await import('../styles/fonts.css');
  const parts = text.second ? [text, text.second] : [text];
  const slotFamily = slotFont(project, text.lang).family;
  if (slotFamily) await ensureFamilies([slotFamily]).catch(() => undefined);
  const master = project.content.colophon.layout.master;
  await ensureFamilies(parts.flatMap(t => [...colophonMasterFamilies(master,t.lang), ...(slotFamily ? colophonMasterFamilies(undefined,t.lang) : [])])).catch(() => undefined);
  const loads = parts.flatMap((t) => {
    const sample = [...t.cip, ...t.rows.flat(), t.notice].join('\n');
    const families = [...new Set([...colophonMasterFamilies(master,t.lang), ...(slotFamily ? [...colophonMasterFamilies(undefined,t.lang),slotFamily] : [])])];
    const weights = [...new Set([400, 500, 700, slotFont(project, t.lang).weight ?? 400])];
    return weights.flatMap((weight) => families.map((font) => document.fonts.load(weight + ' 12px "' + font + '"', sample).catch(() => [])));
  });
  await Promise.all(loads);
  fontEpoch++;
}

/** 正式輸出前的檢查：自動適配與分頁後仍有內容超出版心（或關閉了分頁）才算溢出。 */
export function colophonOverflows(project: Project, volume: number, draftPreview = false, medium: ColophonMedium = 'print'): boolean {
  return fitColophon(project, volume, draftPreview, medium).overflow;
}

/** 測試用：清除排版快取。 */
export const clearColophonFitCache = () => fitCache.clear();
