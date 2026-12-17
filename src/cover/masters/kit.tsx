import { createContext, Fragment, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import qrcode from 'qrcode-generator';
import { ean13Modules, humanReadable } from '../../core/isbn';
import logoRaw from '../../template/psg-logo.svg?raw';
import { mentionsQjyw, QjywMark } from '../../template/QjywMark';
import { VOL_LABELS } from './content';
import type { Ctx, CoverText } from './types';
import { EDITOR_FIELD, type ElemEdit, type ElemEdits } from '../engine/edits';
import { img as artImg, thumbUrl } from './artworks';
import { isFontCssLoaded } from '../../ui/fontCss';
import { isLatinText, WORLD_SANS, WORLD_SERIF, worldCss } from '../../core/worldFonts';
import { bookLanguage, isLatinLanguage } from '../../interior/language';
import { cjkFamilies, latinFamily, latinOnlyFamily } from '../../interior/fontFaces';
import { computeSpineLayout, type SpineInput, type SpineLayout, type SpineText } from '../engine/spineLayout';
import { cjkName, type SpineCredits } from '../engine/spineCredits';
import { SPINE_BAND_MM, spineInputOfBook } from '../engine/spineInput';
import { useCutMask } from '../../finish/cutMask';
import { TITLE_FONTS, type TitleFontDef, type TypeFont } from '../engine/titleFonts';
import { familyOf, isFontId, libraryFont, snapToWeights, variationSettings } from '../../core/fontLibrary';
import { ensureFont, ensureStack, onOnlineFonts } from '../../core/fontLoader';
import {isOnlineFontId,onlineIdFromFamily} from '../../core/onlineFontIdentity';
import {parsePinnedBookFamily,pinnedBookFamily,type OnlineFontPin} from '../../core/onlineFontReference';
import { customFontMeta } from '../../core/customFonts';
import type { SlotFont } from '../engine/coverType';
import { DEFAULT_THRESHOLDS, estimateTextHeight, liftTop, largestFitting, PT_MM, PT_PX } from '../../adaptive';

/* ---------------- 字體 ---------------- */

/**
 * 字族堆疊：繁體書以 TC 字型優先，簡體書（Ctx.book.style.script = 'sc'）由 Flat 設定 --cm-* 變數換成 SC 優先。
 * HTML 與 SVG 都經 style 套用（SVG 的 font-family 屬性不能用 var()）。mono 只排拉丁字母與數字，不分繁簡。
 */
const W_SERIF = worldCss(WORLD_SERIF);
const W_SANS = worldCss(WORLD_SANS);
/** 文衡出版社識別字體；不隨書籍語言、正文或封面字體變動。 */
export const PRESS_FONTS = {
  zh: `'Noto Serif TC', 'Noto Serif SC', ${W_SERIF}, serif`,
  en: `'Noto Serif', 'Noto Serif TC', ${W_SERIF}, serif`,
} as const;
export const FONT_STACKS = {
  tc: {
    serif: `'QJ Latin Serif', 'Noto Serif TC', 'Noto Serif SC', ${W_SERIF}, serif`,
    sans: `'QJ Latin Sans', 'Noto Sans TC', 'Noto Sans SC', ${W_SANS}, sans-serif`,
    kai: `'QJ Latin Serif', 'LXGW WenKai TC', 'Noto Serif TC', 'Noto Serif SC', ${W_SERIF}, serif`,
  },
  sc: {
    serif: `'QJ Latin Serif', 'Noto Serif SC', 'Noto Serif TC', ${W_SERIF}, serif`,
    sans: `'QJ Latin Sans', 'Noto Sans SC', 'Noto Sans TC', ${W_SANS}, sans-serif`,
    kai: `'QJ Latin Serif', 'LXGW WenKai TC', 'Noto Serif SC', 'Noto Serif TC', ${W_SERIF}, serif`,
  },
} as const;

/**
 * 封面字體跟著書籍語言（正文「版式」分頁設定的書籍語言與字體選擇）：
 * 日文、韓文書把日、韓字族排在最前（漢字用該語言的字形），西文書（英、德、法）把西文字族排在最前，
 * 中文書維持中文字族在前、西文字母用正文選的西文字體。其餘文字一律由 Noto 世界字族補字。
 * 沒有書稿（樣張庫）時維持繁體或簡體預設。
 */
export function coverFontVars(layout: Pick<import('../../core/types').InteriorLayout, 'language' | 'script' | 'fontFaces'>): Record<'--cm-serif' | '--cm-sans' | '--cm-kai', string> {
  const lang = bookLanguage(layout);
  const latin = isLatinLanguage(lang);
  const q = (fs: string[]) => fs.map((f) => `'${f}'`).join(', ');
  const stack = (role: 'serif' | 'sans' | 'kai', world: string, generic: string) => {
    const cjk = cjkFamilies(role, layout);
    const head = latin ? [latinFamily(role, layout)] : [latinOnlyFamily(role, layout)];
    if(typeof document!=='undefined')for(const family of [...head,...cjk]){const id=onlineIdFromFamily(family);if(id)void ensureFont(id);}
    return `${q([...head, ...cjk])}, ${world}, ${generic}`;
  };
  return { '--cm-serif': stack('serif', W_SERIF, 'serif'), '--cm-sans': stack('sans', W_SANS, 'sans-serif'), '--cm-kai': stack('kai', W_SERIF, 'serif') };
}

const titleStacks = Object.fromEntries(
  TITLE_FONTS.filter((f) => 'family' in f).map((f) => {
    const def = f as TitleFontDef;
    const fallback = def.base === 'sans' ? `var(--cm-sans, ${FONT_STACKS.tc.sans})` : `var(--cm-serif, ${FONT_STACKS.tc.serif})`;
    // 中文書名字體的西文字母用正文西文字體（跟原本的明體、毛筆一致）；其他語言的字體用自己的字母
    const latinHead = def.langs !== 'all' && def.langs.every((l) => l.startsWith('zh')) ? `'QJ Latin ${def.base === 'sans' ? 'Sans' : 'Serif'}', ` : '';
    return [f.key, `${latinHead}'${def.family}', ${fallback}`];
  }),
) as Record<Exclude<TypeFont, 'serif' | 'sans' | 'kai'>, string>;

export const FONT = {
  serif: `var(--cm-serif, ${FONT_STACKS.tc.serif})`,
  sans: `var(--cm-sans, ${FONT_STACKS.tc.sans})`,
  kai: `var(--cm-kai, ${FONT_STACKS.tc.kai})`,
  /** 封面書名可選的特色字體（目錄見 engine/titleFonts）；缺字時退回書籍語言的宋體或黑體 */
  ...titleStacks,
  mono: `'IBM Plex Mono', 'Noto Sans TC', ${W_SANS}, monospace`,
} as const;
export type FontKey = keyof typeof FONT;
/** 字體參數：FONT 的鍵，或已組好的 CSS font-family 字串（字體庫、自訂字體） */
export type FontArg = FontKey | (string & {});
const seenStacks = new Set<string>();
export function fontCss(f: FontArg): string {
  const s = (FONT as Record<string, string>)[f] ?? f;
  // 堆疊裡有字體庫的 lazy 字體就載入它的樣式表；同一個堆疊只檢查一次
  if (!seenStacks.has(s)) { seenStacks.add(s); void ensureStack(s); }
  return s;
}

/**
 * 字體庫或自訂字體的 CSS 字族堆疊：選的字族在前，缺字退回書籍語言的宋體或黑體（--cm-serif／--cm-sans），
 * 再由 Noto 世界字族補字。lazy 字體在這裡觸發樣式表載入（只載入一次）。
 */
export function slotStack(id: string, base0?: 'serif' | 'sans', pin?:OnlineFontPin): string {
  const lib = libraryFont(id);
  const base = base0 ?? lib?.base ?? customFontMeta(id)?.base ?? 'serif';
  const fallback = base === 'sans' ? `var(--cm-sans, ${FONT_STACKS.tc.sans})` : `var(--cm-serif, ${FONT_STACKS.tc.serif})`;
  const ref=parsePinnedBookFamily(id);
  const online=ref?.font??(isOnlineFontId(id)?id:undefined);
  const fam=ref?id:online?pinnedBookFamily(online,pin):familyOf(id);
  if (!fam) return fallback;
  if(online&&typeof document!=='undefined')void ensureFont(online);
  if (lib) void ensureFont(lib.id);
  // 沒有西文字母的中文字體：西文用本書的西文字體（與書名特色字體相同）
  const latinHead = lib && !lib.scripts.includes('latin') && lib.scripts.every((x) => x === 'hant' || x === 'hans') ? `'QJ Latin ${base === 'sans' ? 'Sans' : 'Serif'}', ` : '';
  return `${latinHead}'${fam}', ${fallback}`;
}

/** 元素字體設定 → 字族、實際字重與可變軸（不假加粗）。 */
export function slotFace(slot: SlotFont | undefined, weight: number, base?: 'serif' | 'sans'): { font: string; weight: number; style: CSSProperties } | undefined {
  if(!slot)return undefined;
  if(isOnlineFontId(slot.font)){
    if(!pinnedBookFamily(slot.font,slot.onlinePin))return undefined;
    return {font:slotStack(slot.font,base,slot.onlinePin),weight:slot.weight??weight,style:{fontSynthesis:'none'}};
  }
  if(!isFontId(slot.font))return undefined;
  const lib = libraryFont(slot.font);
  const meta = lib ? undefined : customFontMeta(slot.font);
  const axes = lib?.axes ?? meta?.axes;
  const ws = lib?.weights ?? meta?.weights ?? [400];
  const wAxis = axes?.find((a) => a.tag === 'wght');
  const wt = snapToWeights(slot.weight ?? weight, ws, wAxis);
  return { font: slotStack(slot.font, base), weight: wt, style: { fontSynthesis: 'none', fontVariationSettings: variationSettings(slot.axes, axes) } };
}

/** 1 pt 在 CSS 中的像素數（不受縮放影響的版面尺寸） */

let fontsVersion = 0;
const fontSubs = new Set<() => void>();
if (typeof document !== 'undefined' && document.fonts) {
  // 中文字型按字元切片載入，一次會連續觸發多個 loadingdone；同一畫格只通知一次
  let queued = false;
  const bump = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      fontsVersion++;
      fontSubs.forEach((f) => f());
    });
  };
  document.fonts.ready.then(bump);
  document.fonts.addEventListener?.('loadingdone', bump);
  onOnlineFonts(bump);
}
/** 字型載入後重新量測自動縮字的文字。 */
export function useFontsVersion() {
  const [v, setV] = useState(fontsVersion);
  useEffect(() => {
    const f = () => setV(fontsVersion);
    fontSubs.add(f);
    return () => void fontSubs.delete(f);
  }, []);
  return v;
}

/**
 * 自動縮字的量測結果：內容、框的尺寸、實際字族與字型版本都沒變時，上次縮好的字級仍然正確，不必重量。
 * 量測會反覆強迫瀏覽器重排版面；母版瀏覽器同時有上百個縮字框，每次重繪都重量會整頁卡住。
 */
function fitSignature(box: HTMLElement, inner: HTMLElement, params: string, max: number): string {
  const cs = getComputedStyle(inner);
  const own = inner.style.cssText.replace(/font-size:[^;]*;?/, '');
  // 已縮小的文字：網路字型換掉後備字型，字形變窄時文字尺寸可能不變，卻放得下更大字級，所以字型載入後要重量。
  // 維持最大字級的文字只可能因字型變寬而放不下，那會反映在下面的文字尺寸上（只讀不寫，不會反覆重排）。
  const shrunk = parseFloat(inner.style.fontSize) < max - 0.001;
  return [params, shrunk || cs.fontFamily.includes('PSG Online ') || inner.innerHTML.includes('PSG Online ') ? fontsVersion : '', box.clientWidth, box.clientHeight, inner.offsetWidth, inner.offsetHeight, inner.scrollWidth, inner.scrollHeight, cs.fontFamily, cs.fontWeight, cs.writingMode, own, inner.innerHTML].join('\u0001');
}

/**
 * 縮字結果的共用快取：同一段文字、同一個框（毫米尺寸與樣式）、同樣字族字重，縮出來的字級必定相同。
 * 書庫書架、封面工作台、母版瀏覽器常常同時或先後畫同一本書的同一個框，
 * 命中快取就直接套用字級，不必反覆試排（每次試排都會強迫瀏覽器重排版面，是開頁卡頓的主因）。
 * 只收字型全部載入完成後量到的結果；存在 localStorage，重新整理後書庫第一次打開也不必重量。
 */
const FIT_STORE = 'psg-fit-cache-v4';
const FIT_MAX = 3000;
let fitCache: Map<string, string> | null = null;
let fitSaveQueued = false;
function fitStore(): Map<string, string> {
  if (fitCache) return fitCache;
  fitCache = new Map();
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(FIT_STORE) : null;
    const arr = raw ? (JSON.parse(raw) as [string, string][]) : [];
    if (Array.isArray(arr)) for (const [k, v] of arr) if (typeof k === 'string' && typeof v === 'string') fitCache.set(k, v);
  } catch { /* 讀不到就從空的開始 */ }
  return fitCache;
}
function fitSave() {
  if (fitSaveQueued) return;
  fitSaveQueued = true;
  const run = () => {
    fitSaveQueued = false;
    try { localStorage.setItem(FIT_STORE, JSON.stringify([...fitStore()])); } catch { /* 存不下就只留在記憶體 */ }
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1000);
}
function fitGet(key: string): { size: number; over: boolean } | null {
  const v = fitStore().get(key);
  if (!v) return null;
  const [size, over] = v.split('|');
  const n = parseFloat(size!);
  return Number.isFinite(n) ? { size: n, over: over === '1' } : null;
}
function fitPut(key: string, size: number, over: boolean) {
  const m = fitStore();
  m.delete(key);
  m.set(key, size + '|' + (over ? '1' : '0'));
  while (m.size > FIT_MAX) m.delete(m.keys().next().value!);
  fitSave();
}
/**
 * 字型都已載入（量到的是正式字型，不是後備字型）。字型樣式表（fonts.css）在首屏後才非同步載入，
 * 載入前 document.fonts 沒有宣告、狀態也是 loaded，那時量到的是後備字型，不能存。
 */
const fontsSettled = () => isFontCssLoaded() && (typeof document === 'undefined' || !document.fonts || document.fonts.status === 'loaded');
/**
 * 不讀版面就能算出的量測條件：框的寬高都以毫米寫在樣式上才可用（否則框大小要看版面，回傳 null 改走舊的量測簽名）。
 * 只讀樣式與 innerHTML，不會強迫重排。
 */
function fitKey(kind: string, box: HTMLElement, inner: HTMLElement, params: string): string | null {
  if (!box.style.width || !box.style.height) return null;
  const cs = getComputedStyle(inner);
  // A late local font registration must never persist fallback geometry.
  if(cs.fontFamily.includes('PSG Online ')||inner.innerHTML.includes('PSG Online '))return null;
  const own = inner.style.cssText.replace(/font-size:[^;]*;?/, '');
  const scope = (box.closest('[data-master]')?.getAttribute('data-master') ?? '') + '/' + (box.closest('[data-layout]')?.getAttribute('data-layout') ?? '');
  return [kind, params, scope, box.className, box.style.cssText, own, cs.fontFamily, cs.fontWeight, cs.fontStyle, cs.writingMode, cs.textTransform, inner.innerHTML].join('\u0001');
}

/**
 * 縮圖只露出封面的一部分（例如只看正面），被裁在外面的文字框不必量測：縮字結果看不到，
 * 而封底長文的每次試排都很耗時。
 */
function clippedOut(box: HTMLElement): boolean {
  const thumb = box.closest<HTMLElement>('.thumb');
  if (!thumb) return false;
  // 單面縮圖：其他面板不排版（display: none），直接判定，不必讀版面位置（每次讀都會強迫重排）
  const face = thumb.dataset.face;
  const panel = face ? box.closest<HTMLElement>('.cm-panel')?.dataset.panel : undefined;
  if (face && panel) return panel !== face;
  const t = thumb.getBoundingClientRect();
  const r = box.getBoundingClientRect();
  return r.right <= t.left || r.left >= t.right || r.bottom <= t.top || r.top >= t.bottom;
}

/** 依書稿繁簡選字樣（母版的固定字樣與圖片署名）。 */
export const zh = (t: CoverText, tc: string, sc: string) => (t.sc ? sc : tc);

/* ---------------- 元素：永久 ID 與逐元素調整 ---------------- */

/**
 * 這張展開面的書稿文字與逐元素調整。Flat 一律提供（樣張庫與正式編輯器相同），
 * 所以每個出版元素在任何畫面都帶同一個永久 ID（data-el）。
 * showAll 為驗收用：把母版預設隱藏的元素也顯示出來，檢查打開後不會與其他元素重疊。
 */
export interface EditState {
  t: CoverText;
  edits: ElemEdits;
  showAll: boolean;
}
export const EditCtx = createContext<EditState | null>(null);
/** 目前所在的面板（front、back、spine、frontFlap、backFlap）；圖像層不在面板裡，用 art.* 鍵。 */
export const PanelCtx = createContext<string | null>(null);
/** 疊印的副本（例如跨黑白分界的書名上半）：套用同一元素的調整，但不另外成為可選取的元素。 */
const GhostCtx = createContext(false);

export interface ElemRef {
  key: string;
  field: string;
  e?: ElemEdit;
  hidden: boolean;
  /** 母版預設隱藏（使用者可打開） */
  defHidden: boolean;
  ghost?: boolean;
}

/**
 * 一個出版元素：鍵由母版明確指定的欄位組成（面板．欄位），不看文字內容。
 * hide 為母版預設隱藏；使用者的 hidden 設定優先。
 */
export function useElem(field: string, hide = false): ElemRef | null {
  const ed = useContext(EditCtx);
  const panel = useContext(PanelCtx);
  const ghost = useContext(GhostCtx);
  if (!ed || !panel) return null;
  const key = `${panel}.${field}`;
  const e = ed.edits[key];
  return { key, field, e, hidden: e?.hidden ?? (hide && !ed.showAll), defHidden: hide, ghost };
}

/** 圖像元素（art.<id>），不分面板。 */
export function useArt(id: string, hide = false): ElemRef | null {
  const ed = useContext(EditCtx);
  if (!ed) return null;
  const key = `art.${id}`;
  const e = ed.edits[key];
  return { key, field: id, e, hidden: e?.hidden ?? (hide && !ed.showAll), defHidden: hide };
}

const baseField = (f: string) => f.split('#')[0]!;

/**
 * 元素的 DOM 屬性與疊加樣式（位移、顏色、字重、對齊、透明度、隱藏）。字級與字體由各元件自行套用。
 * flow 為段落流裡的元素：隱藏時不佔位置（display: none），讓其他段落補上。
 */
export function elemProps(el: ElemRef | null, o: { color?: string; flow?: boolean; svg?: boolean } = {}) {
  if (!el) return { attrs: {} as Record<string, string | undefined>, style: (o.color ? { color: o.color } : {}) as CSSProperties };
  const { e } = el;
  const attrs: Record<string, string | undefined> = el.ghost ? { 'aria-hidden': 'true', 'data-ghost-of': el.key } : {
    'data-el': el.key,
    'data-field': EDITOR_FIELD[baseField(el.field)],
    'data-hidden': el.hidden ? '' : undefined,
    'data-default-hidden': el.defHidden ? '' : undefined,
    // 位移、字級、字體或圖框經過專業編輯，印前檢查據此提示重疊與還原
    'data-edited': e && (e.dx || e.dy || e.size || e.font || e.scale || e.zoom || e.weight || e.tracking !== undefined || e.leading !== undefined) ? '' : undefined,
  };
  const style: CSSProperties = {};
  if (e?.dx || e?.dy) style.translate = o.svg ? `${e.dx ?? 0}px ${e.dy ?? 0}px` : `${e.dx ?? 0}mm ${e.dy ?? 0}mm`;
  if (e?.color) style.color = e.color;
  else if (o.color) style.color = o.color;
  if (e?.opacity !== undefined) style.opacity = e.opacity / 100;
  if (e?.weight) style.fontWeight = e.weight;
  if (e?.tracking !== undefined) style.letterSpacing = e.tracking + 'em';
  if (e?.leading !== undefined) style.lineHeight = e.leading;
  if (e?.align) style.textAlign = e.align;
  if (e?.font) style.fontFamily = fontCss(e.font in FONT ? e.font : slotStack(e.font));
  if (e?.font && (isFontId(e.font)||parsePinnedBookFamily(e.font))) style.fontSynthesis = 'none';
  if (el.hidden) {
    if (o.flow) style.display = 'none';
    else style.visibility = 'hidden';
  }
  return { attrs, style };
}

/* ---------------- 定位 ---------------- */

interface BoxProps {
  x: number;
  y: number;
  w?: number;
  h?: number;
  children?: ReactNode;
  style?: CSSProperties;
  className?: string;
}

const boxStyle = (x: number, y: number, w?: number, h?: number): CSSProperties => ({ left: x + 'mm', top: y + 'mm', width: w === undefined ? undefined : w + 'mm', height: h === undefined ? undefined : h + 'mm' });

/** 以毫米定位的方塊（相對所在版面）；版面結構用，不是出版元素。 */
export function B({ x, y, w, h, children, style, className }: BoxProps) {
  return (
    <div className={'cm-b' + (className ? ' ' + className : '')} style={{ ...boxStyle(x, y, w, h), ...style }}>
      {children}
    </div>
  );
}

/* ---------------- 圖像（可點選、替換、裁切、縮放、移動、透明度與圖層） ---------------- */

export interface Img {
  url: string;
  w: number;
  h: number;
}

/** 圖層插槽：art 元素的 z 設為 bottom／top 時移到這裡（Flat 提供）。 */
export interface ZSlots {
  svgBottom: SVGGElement | null;
  svgTop: SVGGElement | null;
  htmlBottom: HTMLDivElement | null;
  htmlTop: HTMLDivElement | null;
}
export const ZCtx = createContext<ZSlots | null>(null);

/** 縮圖裡改用館藏圖的小尺寸版本（只影響畫面縮圖，主畫布與輸出仍用原圖）。 */
export const ThumbArtCtx = createContext(false);
function useSrc(src: Img): Img {
  const thumb = useContext(ThumbArtCtx);
  return thumb ? { ...src, url: thumbUrl(src.url) } : src;
}

/** 館藏圖庫的作品（編號不在圖庫裡時退回母版原圖）。 */
function libImg(met: number): Img | null {
  try {
    return artImg(met);
  } catch {
    return null;
  }
}

/** 依調整計算圖框與圖像位置（毫米）：scale 以圖框中心縮放；zoom、fx、fy 決定裁切。 */
export function artGeometry(e: ElemEdit | undefined, src: Img, x: number, y: number, w: number, h: number) {
  const k = (e?.scale ?? 100) / 100;
  const bw = w * k;
  const bh = h * k;
  const bx = x + (w - bw) / 2;
  const by = y + (h - bh) / 2;
  const lib = !e?.src && e?.met ? libImg(e.met) : null;
  const im = e?.src ? { url: e.src.url, w: e.src.w, h: e.src.h } : lib ?? src;
  const custom = !!e && (e.zoom !== undefined || e.fx !== undefined || e.fy !== undefined || !!e.src || !!lib || e.scale !== undefined);
  const s = Math.max(bw / im.w, bh / im.h) * ((e?.zoom ?? 100) / 100);
  const dw = im.w * s;
  const dh = im.h * s;
  return { bx, by, bw, bh, im, custom, dw, dh, ox: bx + (bw - dw) * ((e?.fx ?? 50) / 100), oy: by + (bh - dh) * ((e?.fy ?? 50) / 100) };
}

/** 縮圖裡換上的館藏圖也用小尺寸版本。 */
function useThumbIm<G extends { im: Img }>(g: G): G {
  const thumb = useContext(ThumbArtCtx);
  return thumb ? { ...g, im: { ...g.im, url: thumbUrl(g.im.url) } } : g;
}

function useZ(e: ElemEdit | undefined, kind: 'svg' | 'html') {
  const z = useContext(ZCtx);
  if (!z || !e?.z) return null;
  return kind === 'svg' ? (e.z === 'top' ? z.svgTop : z.svgBottom) : e.z === 'top' ? z.htmlTop : z.htmlBottom;
}

/**
 * HTML 圖版：以背景圖填滿毫米方框（cover 裁切，pos 為 CSS background-position）。
 * id 是永久的圖像元素 ID（art.<id>）。
 */
/** 圖區邊緣淡出（CSS 遮罩）：x 左右、y 上下；圖仍是原圖，只是邊緣漸隱到底色。 */
const fadeMask = (dir: 'to right' | 'to bottom'): CSSProperties => {
  const image = `linear-gradient(${dir}, transparent 0, #000 16%, #000 84%, transparent 100%)`;
  return { maskImage: image, WebkitMaskImage: image };
};

export function Plate({ id, src: src0, x, y, w, h, pos = 'center', style, hide, cut, fade }: { id: string; src: Img; x: number; y: number; w: number; h: number; pos?: string; style?: CSSProperties; hide?: boolean; cut?: 'ink' | 'object' | 'none'; fade?: 'x' | 'y' | 'xy' }) {
  const src = useSrc(src0);
  const a = useArt(id, hide);
  const e = a?.e;
  const g = useThumbIm(artGeometry(e, src, x, y, w, h));
  const { attrs, style: es } = elemProps(a);
  const bg: CSSProperties = g.custom
    ? { backgroundImage: `url(${g.im.url})`, backgroundSize: `${g.dw}mm ${g.dh}mm`, backgroundPosition: `${g.ox - g.bx}mm ${g.oy - g.by}mm`, backgroundRepeat: 'no-repeat' }
    : { backgroundImage: `url(${src.url})`, backgroundSize: style?.backgroundSize ?? 'cover', backgroundPosition: pos, backgroundRepeat: 'no-repeat' };
  // 特殊工藝的有效輪廓（art.<id>.cut）：同一張圖、同一位置，以算出的遮罩只留器物或筆觸；平時透明，只在工藝效果與分版時顯示
  const cutMask = useCutMask(cut && cut !== 'none' && !a?.ghost ? (g.custom ? g.im.url : src.url) : undefined, cut === 'none' ? undefined : cut);
  const cutNode = cutMask && a && !a.ghost ? (
    <div aria-hidden="true" data-fx={`art.${id}.cut`} data-hidden={a.hidden ? '' : undefined} className="cm-b cm-plate cm-fx-cut" style={{
      ...boxStyle(g.bx, g.by, g.bw, g.bh), ...style, ...bg, ...es, pointerEvents: 'none', opacity: 0,
      maskImage: `url(${cutMask})`, WebkitMaskImage: `url(${cutMask})`, maskSize: bg.backgroundSize as string, WebkitMaskSize: bg.backgroundSize as string,
      maskPosition: bg.backgroundPosition as string, WebkitMaskPosition: bg.backgroundPosition as string, maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat',
    }} />
  ) : null;
  // 四邊淡出要兩層遮罩疊起來：同一元素兩道 mask-image 加 mask-composite:intersect，
  // Chromium 列印成 PDF 時橫向那道會被壓縮、邊緣幾乎不淡（畫面與點陣快照卻正常），
  // 原生 PDF 與 CMYK 就對不上。拆成外層 x、內層 y 各一道，兩邊都正確；
  // multiply 與 opacity 放外層，內層只負責圖與 y 淡出，疊底才不會被外層的遮罩隔離掉。
  const plate = fade === 'xy' ? (
    <div {...attrs} className="cm-b cm-plate" style={{
      ...boxStyle(g.bx, g.by, g.bw, g.bh), mixBlendMode: style?.mixBlendMode, opacity: style?.opacity,
      borderRadius: style?.borderRadius, ...fadeMask('to right'), ...es,
    }}>
      <div style={{ position: 'absolute', inset: 0, ...style, ...bg, mixBlendMode: undefined, opacity: undefined, ...fadeMask('to bottom') }} />
    </div>
  ) : (
    <div {...attrs} className="cm-b cm-plate" style={{
      ...boxStyle(g.bx, g.by, g.bw, g.bh), ...style, ...bg,
      ...(fade === 'x' ? fadeMask('to right') : fade === 'y' ? fadeMask('to bottom') : {}), ...es,
    }} />
  );
  const node = <>{plate}{cutNode}</>;
  const slot = useZ(e, 'html');
  return slot ? createPortal(node, slot) : node;
}

/* ---------------- 自動縮字文字欄 ---------------- */

/** 開本字級適配係數（見 engine/geometry.ts designScale），由 Flat 提供。 */
export const ScaleCtx = createContext(1);
/** 所在書名欄允許的行數（TitleText 據此決定兩行書名要不要分行） */
const LinesCtx = createContext(2);

interface FitProps extends BoxProps {
  /** 元素欄位（永久 ID 的後半，例如 title、subtitle、pinyin、deco:table） */
  field: string;
  /** 母版預設隱藏 */
  hide?: boolean;
  /** 最大／最小字級（pt） */
  max: number;
  min?: number;
  /** 最多行數（直排為最多列數） */
  lines?: number;
  lh?: number;
  /** 直排 */
  v?: boolean;
  font?: FontArg;
  weight?: number;
  color?: string;
  align?: 'left' | 'center' | 'right' | 'justify' | 'start' | 'end';
  /** 橫排時在框內的垂直位置；直排時的水平位置 */
  place?: 'start' | 'center' | 'end';
  tracking?: number;
  /** 先以單行排到最小字級，仍放不下才換行 */
  oneFirst?: boolean;
  /** 按已計算的直排列數呈現；放不下時提示，不自動增加列數。 */
  fixedRows?: boolean;
  /** 縮字過度時最多可再多排幾行（列）；0 為不增加 */
  extraLines?: number;
  /** 疊印副本（不成為可選取元素，見 GhostCtx） */
  ghost?: boolean;
  /** 沒有編輯情境時也要輸出的 data-field（舊 Jacket 模板的特殊工藝靠它選取，例如 volumeLabel） */
  dataField?: string;
}

/**
 * 自動縮字文字欄：依序縮小字級、換行，仍放不下時標示「文字過長」，不讓文字溢出。
 * 量測用 offset 尺寸，不受畫面縮放影響。標了 data-fit-extra 的附加行（書名下的冊次）不計入行數。
 */
/** 內容是否為空（空字串、null、false 或全為空的陣列）。 */
export const isEmptyNode = (n: ReactNode): boolean =>
  n === null || n === undefined || n === false || n === true || (typeof n === 'string' && !n.trim()) || (Array.isArray(n) && n.every(isEmptyNode));

export function Fit({ x, y, w, h, max: max0, min: min0, lines = 3, lh: lh0 = 1.2, v = false, font = 'serif', weight = 400, color, align, place = 'start', tracking = 0, field, hide, oneFirst = false, fixedRows = false, extraLines = 0, ghost = false, dataField, children, style, className }: FitProps) {
  const el1 = useElem(field, hide);
  const g0 = useContext(GhostCtx);
  const el0 = el1 && ghost ? { ...el1, ghost: true } : el1;
  const ek = (el0?.e?.size ?? 100) / 100;
  const lh = el0?.e?.leading ?? lh0;
  const trk = el0?.e?.tracking ?? tracking;
  const sc = useContext(ScaleCtx);
  const k = sc * ek;
  // 開本縮小時最大字級跟著縮，但不低於可印刷下限（設計本來就更小的保留原值）；
  // 使用者在專業編輯設定的字級百分比 ek 仍照套用（尊重使用者設定）
  // 母版給了 min 時以 min 為準（欄位本身要求的最小字級，例如拼音 4.5 pt），上限仍是可印刷下限
  const printFloor = Math.min(DEFAULT_THRESHOLDS.minPt, Math.max(max0, min0 ?? 0));
  const max = Math.max(max0 * sc, printFloor) * ek;
  // 最小字級跟著縮，但不低於 6 pt（原本就更小的保留原值）
  const min = min0 === undefined ? undefined : Math.max(min0 * k, Math.min(min0, 6));
  const { attrs, style: es } = elemProps(el0, { color });
  const box = useRef<HTMLDivElement>(null);
  const el = useRef<HTMLDivElement>(null);
  // 字型載入後重新渲染，觸發下方量測
  useFontsVersion();
  const [over, setOver] = useState(false);
  const measured = useRef('');
  // 每次渲染都檢查（文字、字型或尺寸任一改變都會影響結果），但量測條件沒變就沿用上次的字級；setOver 值不變時不會再觸發渲染
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const b = box.current;
    const e = el.current;
    // A hidden tree has no layout. Never read/write fit cache from it.
    if (!b || !e || b.getClientRects().length === 0) return;
    // 縮圖裁在外面的框看不到：先判定，省掉計算樣式與序列化內容（每次重繪都要做）
    if (clippedOut(b)) return;
    const params = [max, min, lines, lh, trk, v, w, h, oneFirst, fixedRows, extraLines, align, field === 'spineTitle'].join(',');
    const key = fitKey('fit', b, e, params);
    if (key !== null) {
      // 字型還在載入時量到的結果不可靠：記下字型版本，載入後再量
      if (measured.current === key || measured.current === key + fontsVersion) return;
      const hit = fitGet(key);
      if (hit) {
        e.style.fontSize = hit.size + 'pt';
        measured.current = key;
        setOver(hit.over);
        return;
      }
    } else if (measured.current && measured.current === fitSignature(b, e, params, max)) return;
    const done = (o: boolean) => {
      if (key === null) measured.current = fitSignature(b, e, params, max);
      else if (fontsSettled()) {
        measured.current = key;
        fitPut(key, parseFloat(e.style.fontSize), o);
      } else measured.current = key + fontsVersion;
      setOver(o);
    };
    let limit = lines;
    const extra = () => [...e.querySelectorAll<HTMLElement>('[data-fit-extra]')].reduce((n, x) => n + (v ? x.offsetWidth : x.offsetHeight), 0);
    const test = (s: number) => {
      e.style.fontSize = s + 'pt';
      const line = s * PT_PX * lh;
      const ext = (v ? e.offsetWidth : e.offsetHeight) - extra();
      if (Math.round(ext / line) > limit) return false;
      // The centered vertical title may overflow on the start edge, which
      // scrollHeight alone can miss. Measure the actual rendered text as well.
      if (field === 'spineTitle' && fixedRows) {
        const range = document.createRange();
        range.selectNodeContents(e);
        // Range geometry is unavailable in non-layout DOMs. Retain the existing scroll-bound checks there.
        if(typeof range.getBoundingClientRect==='function'){
          const textRect = range.getBoundingClientRect();
          const boxRect = b.getBoundingClientRect();
          const toleranceX = boxRect.width / Math.max(1, b.clientWidth);
          const toleranceY = boxRect.height / Math.max(1, b.clientHeight);
          if (textRect.width > boxRect.width + toleranceX || textRect.height > boxRect.height + toleranceY) return false;
        }
      }
      if (v) return e.scrollHeight <= b.clientHeight + 1 && (w === undefined || e.offsetWidth <= b.clientWidth + 1);
      return e.scrollWidth <= b.clientWidth + 1 && (h === undefined || e.offsetHeight <= b.clientHeight + 1);
    };
    // A minimum must never enlarge a text run beyond its requested maximum.
    const floor = Math.min(max, min ?? Math.max(6, max * 0.45));
    // 書脊等窄欄：先試單行（單列），放不下才允許換行
    if (oneFirst && lines > 1) {
      limit = 1;
      if (!largestFitting(floor, max, test).over) return done(false);
      limit = lines;
    }
    let r = largestFitting(floor, max, test);
    // 內容驅動：長文字縮到設計字級的 60% 以下仍要縮時，先試多排一行（列），字級較大就採用。
    // 行數上限由母版給（extraLines），不無限增加；最後以採用的行數與字級重新排一次。
    if (extraLines > 0 && (r.over || r.value < max * DEFAULT_THRESHOLDS.minScale)) {
      let best = lines;
      for (let n = 1; n <= extraLines; n++) {
        limit = lines + n;
        const r2 = largestFitting(floor, max, test);
        if (!r2.over && (r.over || r2.value > r.value + 0.25)) { r = r2; best = limit; }
      }
      limit = best;
      test(r.value);
    }
    // 容量規則：設計下限仍放不下時，依序試「多排一行」與「縮到設計字級 50%」，取字級最大的可行解。
    // 書脊單列（oneFirst）與固定列數的書脊書名由書脊引擎處理，不在此加行。
    if (r.over) {
      const cap = Math.min(floor, Math.max(DEFAULT_THRESHOLDS.minPt, max * DEFAULT_THRESHOLDS.capacityScale));
      const addLine = !oneFirst && !fixedRows && field !== 'spineTitle';
      const tries: [number, number][] = [];
      if (addLine) tries.push([lines + extraLines + 1, floor]);
      if (cap < floor - 0.05) { tries.push([lines + extraLines, cap]); if (addLine) tries.push([lines + extraLines + 1, cap]); }
      let best: { n: number; r: typeof r } | null = null;
      for (const [n, f0] of tries) {
        limit = n;
        const r2 = largestFitting(f0, max, test);
        if (!r2.over && (!best || r2.value > best.r.value + 0.25)) best = { n, r: r2 };
      }
      if (best) { limit = best.n; test(best.r.value); r = best.r; }
      else { limit = lines + extraLines; test(r.value); }
    }
    done(r.over);
  });
  // 書稿沒有這項資料就不輸出元素
  if (field && isEmptyNode(children)) return null;
  const justify = { start: 'flex-start', center: 'center', end: 'flex-end' }[place];
  // 專業編輯選的字體庫或自訂字體 ID 要換成字族堆疊
  const ef = el0?.e?.font;
  const f = ef ? (ef in FONT ? ef : slotStack(ef)) : font;
  return (
    <div
      ref={box}
      className={'cm-b cm-fit' + (v ? ' cm-v' : '') + (className ? ' ' + className : '')}
      data-over={over ? '' : undefined}
      {...attrs}
      data-field={(attrs as Record<string, string | undefined>)['data-field'] ?? dataField}
      style={{
        ...boxStyle(x, y, w, h),
        display: 'flex', flexDirection: 'column', justifyContent: justify,
        color, ...style, ...es, fontFamily: undefined,
      }}
    >
      <div ref={el} className="cm-fit-in" data-fit-max={max} style={{ fontFamily: fontCss(f), fontWeight: el0?.e?.weight ?? weight, ...(f.includes('PSG Online ')?{fontSynthesis:'none'}:{}), lineHeight: lh, textAlign: el0?.e?.align ?? align, letterSpacing: trk ? trk + 'em' : undefined, fontSize: max + 'pt', whiteSpace: fixedRows ? (lines > 1 ? 'pre' : 'nowrap') : undefined, textWrap: fixedRows ? 'nowrap' : undefined }}>
        <GhostCtx.Provider value={ghost || g0}><LinesCtx.Provider value={lines}>{children}</LinesCtx.Provider></GhostCtx.Provider>
      </div>
      {over && <span className="cm-over">{field === 'title' || field === 'spineTitle' ? '書名過長' : '文字過長'}</span>}
    </div>
  );
}

/** 單行小字 */
export function Txt({ x, y, w, h, field, hide, size = 8, font = 'serif', weight = 400, color, align, tracking = 0, lh = 1.35, v = false, children, style, className }: BoxProps & { field: string; hide?: boolean; size?: number; font?: FontArg; weight?: number; color?: string; align?: CSSProperties['textAlign']; tracking?: number; lh?: number; v?: boolean }) {
  const el = useElem(field, hide);
  const { attrs, style: es } = elemProps(el, { color });
  const e = el?.e;
  if (isEmptyNode(children)) return null;
  return (
    <div {...attrs} className={'cm-b cm-txt' + (v ? ' cm-v' : '') + (className ? ' ' + className : '')}
      style={{ ...boxStyle(x, y, w, h), fontSize: size * ((e?.size ?? 100) / 100) + 'pt', fontFamily: fontCss(font), fontWeight: weight, color, textAlign: align, letterSpacing: tracking ? tracking + 'em' : undefined, lineHeight: lh, ...style, ...es }}>
      {children}
    </div>
  );
}

/* ---------------- 段落流（封底、勒口的長文字） ---------------- */

/**
 * 段落流：一個固定大小的框，裡面依序排多個出版元素（Para）。內容放不下時整框一起縮字（到 min 為止），
 * 仍放不下時標示「文字過長」。每個 Para 仍是獨立元素，可個別選取、調整與隱藏（隱藏的段落不佔位置）。
 */
export function Flow({ x, y, w, h, size, min = 6, lh = 1.7, font = 'serif', color, align, place = 'start', style, inner: innerStyle, className, onSize, children }: BoxProps & { h: number; size: number; min?: number; lh?: number; font?: FontArg; color?: string; align?: CSSProperties['textAlign']; place?: 'start' | 'end' | 'between'; inner?: CSSProperties; /** 量完後回報採用的字級（pt），供同一面的其他元素對齊層次 */ onSize?: (pt: number) => void }) {
  const k = useContext(ScaleCtx);
  const max = size * k;
  const floor = Math.max(Math.min(min, size), Math.min(min * k, max));
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useFontsVersion();
  const [over, setOver] = useState(false);
  const measured = useRef('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const b = box.current;
    const e = inner.current;
    // A hidden tree has no layout. Never read/write fit cache from it.
    if (!b || !e || b.getClientRects().length === 0) return;
    if (clippedOut(b)) return;
    const params = [max, floor].join(',');
    const key = fitKey('flow', b, e, params);
    if (key !== null) {
      // 字型還在載入時量到的結果不可靠：記下字型版本，載入後再量
      if (measured.current === key || measured.current === key + fontsVersion) return;
      const hit = fitGet(key);
      if (hit) {
        e.style.fontSize = hit.size + 'pt';
        measured.current = key;
        setOver(hit.over);
        onSize?.(hit.size);
        return;
      }
    } else if (measured.current && measured.current === fitSignature(b, e, params, max)) return;
    const done = (o: boolean) => {
      if (key === null) measured.current = fitSignature(b, e, params, max);
      else if (fontsSettled()) {
        measured.current = key;
        fitPut(key, parseFloat(e.style.fontSize), o);
      } else measured.current = key + fontsVersion;
      setOver(o);
      onSize?.(parseFloat(e.style.fontSize));
    };
    const test = (s: number) => {
      e.style.fontSize = s + 'pt';
      return e.scrollHeight <= b.clientHeight + 1 && e.scrollWidth <= b.clientWidth + 1;
    };
    let r = largestFitting(floor, max, test, 0.2);
    // 容量規則：小開本或長文字在設計下限仍放不下時，可再縮到設計字級 50%。
    // 框內最小的子文字（例如關鍵詞 0.92em）也不得低於 4.5 pt，所以下限按最小子字級比例換算。
    const smallest = () => {
      e.style.fontSize = max + 'pt';
      const base = parseFloat(getComputedStyle(e).fontSize) || 1;
      let k = 1;
      for (const c of e.querySelectorAll<HTMLElement>('*')) {
        if (!c.textContent?.trim() || !c.getClientRects().length) continue;
        const f = parseFloat(getComputedStyle(c).fontSize);
        if (f > 0) k = Math.min(k, f / base);
      }
      return k;
    };
    let cap = floor;
    if (r.over) {
      cap = Math.min(floor, Math.max(DEFAULT_THRESHOLDS.minPt / smallest(), max * DEFAULT_THRESHOLDS.capacityScale));
      test(r.value);
    }
    if (r.over && cap < floor - 0.05) {
      const r2 = largestFitting(cap, max, test, 0.2);
      if (!r2.over) r = r2; else test(floor);
    }
    done(r.over);
  });
  const jc = place === 'end' ? 'flex-end' : 'flex-start';
  return (
    <div ref={box} className={'cm-b cm-flow' + (className ? ' ' + className : '')} data-over={over ? '' : undefined}
      style={{ ...boxStyle(x, y, w, h), display: 'flex', flexDirection: 'column', justifyContent: jc, color, ...style }}>
      <div ref={inner} className="cm-flow-in" data-fit-max={max} style={{ fontFamily: fontCss(font), fontSize: max + 'pt', lineHeight: lh, textAlign: align, display: 'flex', flexDirection: 'column', minHeight: place === 'between' ? '100%' : undefined, ...innerStyle }}>
        {children}
      </div>
      {over && <span className="cm-over">文字過長</span>}
    </div>
  );
}

/** 段落流裡的一個出版元素（標題、內容提要、關鍵詞…）；size 調整以 em 套用，跟著整框縮字。 */
export function Para({ field, hide, className, style, children, foot, lang }: { field: string; hide?: boolean; className?: string; style?: CSSProperties; children?: ReactNode; foot?: boolean; lang?: string }) {
  const el = useElem(field, hide);
  const { attrs, style: es } = elemProps(el, { flow: true });
  const e = el?.e;
  return (
    <div {...attrs} lang={lang} className={'cm-para' + (className ? ' ' + className : '')} style={{ ...(foot ? { marginTop: 'auto' } : {}), ...style, ...(e?.size ? { fontSize: e.size / 100 + 'em' } : {}), ...es }}>
      {children}
    </div>
  );
}

/** 行內的子元素（主書名兩行與連接字、署名）。位移時改成 inline-block 才能套用。 */
export function Span({ field, hide, className, style, children, extra }: { field: string; hide?: boolean; className?: string; style?: CSSProperties; children?: ReactNode; extra?: boolean }) {
  const el = useElem(field, hide);
  const { attrs, style: es } = elemProps(el, { flow: extra });
  const e = el?.e;
  return (
    <span {...attrs} data-fit-extra={extra ? '' : undefined} className={'cm-span' + (className ? ' ' + className : '')}
      style={{ ...style, ...(e?.size ? { fontSize: e.size / 100 + 'em' } : {}), ...(e?.dx || e?.dy ? { display: extra ? 'block' : 'inline-block' } : {}), ...es }}>
      {children}
    </span>
  );
}

/* ---------------- 書稿文字片段 ---------------- */

/** 書脊、封面要不要印冊次：多冊，或單冊書稿另填了分冊名稱（例如單獨出版的「上册」）。 */
export const hasVolMark = (c: Ctx) => c.vols > 1 || (!!c.book && !!c.t.volLabel);
export const volText = (c: Ctx) => c.t.volLabel || (VOL_LABELS[c.vol] ?? String(c.vol + 1));

export function TitleText({ c, vol = true, accent2 }: { c: Ctx; vol?: boolean; accent2?: string }) {
  const lines = useContext(LinesCtx);
  const { title1, connector, title2, title } = c.t;
  const split = title1 || title2 || connector;
  return (
    <>
      {split ? (
        <>
          {title1 && <Span field="title1">{title1}</Span>}
          {title1 && (title2 || connector) && lines > 1 ? <br /> : null}
          {connector && <Span field="connector" className="cm-conn">{connector}</Span>}
          {title2 && <Span field="title2" style={accent2 ? { color: accent2 } : undefined}>{title2}</Span>}
        </>
      ) : title}
      {vol && hasVolMark(c) && <Span field="volume" extra className="cm-vol-line">{volText(c)}</Span>}
    </>
  );
}

/** 次要署名（整理者、導讀、譯者……）：每組一行，獨立元素 byline2（可單獨調字級、顏色、位置或隱藏）。 */
export function SecondaryCredits({ c, style }: { c: Ctx; style?: CSSProperties }) {
  const t = c.t;
  const lines = [...(t.credits ?? []).map((x) => x.text), ...(t.credits2 ?? [])];
  if (!lines.length) return null;
  // 次要貢獻者姓名、次要角色可各自選字體（字體與間距面板）；角色另選字體時姓名與角色分開排
  const nf = slotFace(c.ty?.fonts?.author2, 400);
  const rf = slotFace(c.ty?.fonts?.role2, 400);
  const face = (f: typeof nf): CSSProperties => (f ? { fontFamily: fontCss(f.font), fontWeight: f.weight, ...f.style } : {});
  const sep = t.creditLatin ? ', ' : '　';
  return (
    <>
      <br />
      <Span field="byline2" style={{ fontSize: '0.82em', fontWeight: 400, ...style, ...face(nf) }}>
        {(t.credits ?? []).map((x, i) => (
          <span key={i} dir={t.creditDir}>
            {i > 0 && <br />}
            {rf && x.role ? (
              <>
                {x.roleFirst && <span style={face(rf)}>{x.role} </span>}
                {x.names.join(sep)}
                {!x.roleFirst && <span style={face(rf)}>{t.creditLatin ? ' ' : '　'}{x.role}</span>}
              </>
            ) : x.text}
          </span>
        ))}
        {(t.credits2 ?? []).map((line, i) => (
          <span key={'b' + i} dir={t.creditDir}>
            {(i > 0 || (t.credits?.length ?? 0) > 0) && <br />}
            {line}
          </span>
        ))}
      </Span>
    </>
  );
}

/* ---------------- 條碼、標誌、QR Code ---------------- */

const LOGO = logoRaw
  .replace(/viewBox="[^"]*"/, 'viewBox="88 88 190 198"')
  .replace(/#000000/gi, 'currentColor')
  .replace(/<g fill="(?:currentColor|#e30613)" fill-opacity="1"><g transform="translate\([^"]*337[^]*$/, '</svg>');

/** 出版社標誌（黑色部分隨文字色，紅色保留）。 */
export function Logo({ x, y, s = 7, color, red = true, field = 'logo', hide }: { x: number; y: number; s?: number; color?: string; red?: boolean; field?: string; hide?: boolean }) {
  const el = useElem(field, hide);
  const { attrs, style: es } = elemProps(el, { color });
  const svg = red ? LOGO : LOGO.replace(/#e30613/gi, 'currentColor');
  const k = (el?.e?.size ?? 100) / 100;
  return (
    <div {...attrs} className="cm-b cm-logo" style={{ ...boxStyle(x, y, s * k, s * k), color, ...es }}>
      <span dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
}

/** 英文社名的估算寬度（每 pt 字級的毫米數，襯線體平均字寬約 0.5 em）。只用來決定組合寬度，實際寬度由 textLength 鎖定。 */
const enWidth = (s: string, pt: number) => [...s].reduce((n, ch) => n + (ch === ' ' ? 0.27 : /[A-Z]/.test(ch) ? 0.68 : /[ilj.,]/.test(ch) ? 0.28 : 0.5), 0) * pt * PT_MM;

/** 封底內容提要往上移時，離成品頂端的最小距離（毫米） */
export const BACK_TOP_MIN = 12;

/** 封面出版社組合中文社名的最小字級（pt）。英文社名以 SVG textLength 鎖寬，另按比例。 */
export const PRESS_MIN_PT = 5;
/** 出版社組合向外延伸時離面板裁切線或折線的最小距離（毫米，與安全區檢查一致）。 */
const PRESS_SAFE = 3;

/** 目前面板的成品寬度（毫米）；不在面板裡時為 0。 */
function panelWidth(c: Ctx, key: string | null): number {
  const g = c.g;
  if (key === 'front' || key === 'back') return g.W;
  if (key === 'spine') return g.S;
  if (key === 'backFlap') return g.F;
  if (key === 'frontFlap') return g.Ff;
  return 0;
}

/** 出版社組合的幾何（毫米）：標誌高度＝中英兩行社名的總高，中英文社名左右兩端對齊。 */
export function pressGeom(t: { publisher: string; publisherEn: string }, size: number, en = true, logo = true) {
  const zhN = [...t.publisher.trim()].length;
  const zhPt = size;
  const enPt = size * 0.58;
  const zhH = zhPt * PT_MM;
  const enH = en && t.publisherEn ? enPt * PT_MM * 1.05 : 0;
  const gap = enH ? zhH * 0.42 : 0;
  const H = zhH + gap + enH;
  const zhW = zhN * zhPt * PT_MM * 1.12;
  const enW = enH ? enWidth(t.publisherEn.trim(), enPt) : 0;
  const nw = Math.max(zhW, enW);
  const lw = logo ? H * 0.96 : 0;
  const lg = logo ? H * 0.36 : 0;
  return { zhPt, enPt, zhH, enH, gap, H, nw, lw, lg, total: lw + lg + nw };
}

/**
 * 出版社標誌＋中英文社名：固定組合（依文衡）。三個元素 logo、publisher、publisherEn 仍可逐一調整。
 * - 標誌高度等於中英兩行社名的總高：上緣對齊中文頂、下緣對齊英文底。
 * - 中文社名逐字撐開、英文社名以 textLength 鎖定，兩行左右兩端對齊。
 * - 放不下時整組等比縮小，不拆開。
 * layout：row 標誌在左；rowR 整組靠右（標誌仍在社名左邊）；rowC 整組置中；col 標誌在上、社名在下置中。
 */
export function Press({ c, x, y, w, color, red = true, layout = 'row', size = 7, en = true, logo = true, design }: {
  c: Ctx; x: number; y: number; w: number; s?: number; color?: string; red?: boolean; layout?: 'row' | 'rowR' | 'rowC' | 'col'; size?: number; en?: boolean; logo?: boolean | 'hide'; tracking?: number;
  /** 母版在設計開本的字級（pt）：開本縮小時的下限不高於它 */
  design?: number;
}) {
  const t = c.t;
  const sc = useContext(ScaleCtx);
  const showEn = en && !!t.publisherEn;
  const hasLogo = logo !== false;
  const panel = useContext(PanelCtx);
  const row = hasLogo && layout !== 'col';
  // 開本縮小時字級跟著縮，但不低於「設計字級與 PRESS_MIN_PT 較小者」（設計本來就更小的保留原值）
  const floor = Math.min(design ?? size, PRESS_MIN_PT);
  let g = pressGeom(t, Math.max(size * sc, floor), showEn, row);
  const span = (gg: typeof g) => (layout === 'col' ? gg.nw : gg.total);
  // 放不下時整組等比縮小（不拆開），但中文社名不低於可印刷下限 PRESS_MIN_PT。
  // 到下限仍比母版給的欄寬寬：組合向面板安全區內延伸（靠左、靠右、置中照原對齊），
  // 安全區也放不下才繼續縮到剛好放進安全區。字級只由成品尺寸決定，不看視窗。
  let ww = w;
  let xx = x;
  if (span(g) > w && span(g) > 0) {
    const fitPt = (g.zhPt * w) / span(g);
    if (fitPt >= floor) g = pressGeom(t, fitPt, showEn, row);
    else {
      const pw = panelWidth(c, panel);
      // 精裝書殼：靠書脊一側還要讓出書槽（左翻是封面左緣、封底右緣，右翻相反）
      const hinge = c.g.hinge ?? 0;
      const spineLeft = panel === (c.g.rtl ? 'back' : 'front');
      const spineRight = panel === (c.g.rtl ? 'front' : 'back');
      const lo = pw > 0 ? PRESS_SAFE + (spineLeft ? hinge : 0) : -Infinity;
      const hi = pw > 0 ? pw - PRESS_SAFE - (spineRight ? hinge : 0) : Infinity;
      g = pressGeom(t, floor, showEn, row);
      if (span(g) > hi - lo) g = pressGeom(t, (floor * (hi - lo)) / span(g), showEn, row);
      ww = span(g);
      xx = layout === 'rowR' ? x + w - ww : layout === 'rowC' || layout === 'col' ? x + (w - ww) / 2 : x;
      xx = Math.min(Math.max(xx, lo), hi - ww);
    }
  }
  x = xx;
  w = ww;
  const elZh = useElem('publisher');
  const elEn = useElem('publisherEn', !en);
  const zh = elemProps(elZh, { color });
  const enp = elemProps(elEn, { color });
  // 專業編輯的字級百分比：只縮放該行，組合位置不變
  const kz = (elZh?.e?.size ?? 100) / 100;
  const ke = (elEn?.e?.size ?? 100) / 100;
  let lx: number, ly: number, ls: number, nx: number, ny: number;
  if (layout === 'col') {
    ls = Math.min(g.H * 1.3, 12);
    lx = x + (w - ls) / 2;
    ly = y;
    nx = x + (w - g.nw) / 2;
    ny = y + (hasLogo ? ls + g.H * 0.4 : 0);
  } else {
    const x0 = layout === 'rowR' ? x + w - g.total : layout === 'rowC' ? x + (w - g.total) / 2 : x;
    ls = g.H;
    lx = x0;
    ly = y;
    nx = x0 + g.lw + g.lg;
    ny = y;
  }
  // 英文社名預設隱藏時仍放一個元素（逐元素編輯可打開），高度照正常字級
  const eh = g.enH || g.enPt * PT_MM * 1.05;
  return (
    <>
      {hasLogo && <Logo x={lx} y={ly} s={ls} color={color} red={red} hide={logo === 'hide'} />}
      {t.publisher && (
        <div {...zh.attrs} className="cm-b cm-press-zh" style={{ ...boxStyle(nx, ny, g.nw * kz, g.zhH * kz), display: 'flex', justifyContent: [...t.publisher.trim()].length > 1 ? 'space-between' : 'center', alignItems: 'flex-start', fontFamily: PRESS_FONTS.zh, fontSize: g.zhPt * kz + 'pt', fontWeight: 700, lineHeight: 1, whiteSpace: 'nowrap', ...zh.style }}>
          {[...t.publisher.trim()].map((ch, i) => <span key={i}>{ch}</span>)}
        </div>
      )}
      {t.publisherEn && (elEn || showEn) && (
        <div {...enp.attrs} className="cm-b cm-press-en" style={{ ...boxStyle(nx, ny + g.zhH + g.gap, g.nw * ke, eh * ke), ...enp.style }}>
          <svg width={g.nw * ke + 'mm'} height={eh * ke + 'mm'} viewBox={`0 0 ${g.nw} ${eh}`} style={{ display: 'block', overflow: 'visible' }} aria-label={t.publisherEn}>
            <text x="0" y={eh * 0.78} textLength={g.nw} lengthAdjust="spacingAndGlyphs" fill="currentColor" style={{ fontFamily: enp.style.fontFamily ?? PRESS_FONTS.en, fontSize: g.enPt * PT_MM + 'px', fontWeight: enp.style.fontWeight ?? 600 }}>{t.publisherEn.trim()}</text>
          </svg>
        </div>
      )}
    </>
  );
}

/** 條碼方塊（含白底留白）的寬高（毫米）。 */
export function codeBox(scale = 0.8) {
  const w = 113 * 0.33 * scale + 3.2;
  const h = 7.2 * scale * PT_MM * 1.25 + (22.85 + 1.65) * scale + 8 * scale * PT_MM * 1.25 + 2.2;
  return { w, h };
}

/** EAN-13 書號條碼（ISO/IEC 15420，預設 80% 尺寸），白底。 */
export function OneCode({ x, y, isbn, isbnLabel, tag, scale, field, hide, bare }: { x: number; y: number; isbn: string; isbnLabel: string; tag?: string; scale: number; field: string; hide?: boolean; bare?: boolean }) {
  const el = useElem(field, hide);
  const { attrs, style: es } = elemProps(el);
  const mods = ean13Modules(isbn);
  if (!mods) return null;
  const m = 0.33 * scale;
  const w = mods.length * m;
  const bar = 22.85 * scale;
  const rects: ReactNode[] = [];
  for (let i = 0; i < mods.length; ) {
    if (!mods[i]!.bar) {
      i++;
      continue;
    }
    let j = i;
    while (j < mods.length && mods[j]!.bar) j++;
    rects.push(<rect key={i} x={i * m} y={0} width={(j - i) * m} height={mods[i]!.guard ? bar + 1.65 * scale : bar} />);
    i = j;
  }
  return (
    <div {...attrs} className="cm-b cm-barcode" style={{ ...boxStyle(x, y, w), ...(bare ? { background: 'transparent' } : {}), ...es, color: '#000' }}>
      <div className="cm-isbn" style={{ fontSize: 7.2 * scale + 'pt' }}>{tag ? `${tag} ` : ''}ISBN {isbnLabel}</div>
      <svg width={w + 'mm'} height={bar + 1.65 * scale + 'mm'} viewBox={`0 0 ${w} ${bar + 1.65 * scale}`} fill="#000">
        {rects}
      </svg>
      <div className="cm-hr" style={{ fontSize: 8 * scale + 'pt' }}>{humanReadable(isbn)}</div>
    </div>
  );
}

/** 封底實際要印的條碼（無效書號不印）。 */
export const backCodes = (t: CoverText) => (t.codes ?? [{ isbn: t.isbn, isbnLabel: t.isbnLabel }]).filter((cd) => !!ean13Modules(cd.isbn));
export const backPrices = (t: CoverText) => t.prices ?? (t.price ? [t.price] : []);

/**
 * 封底條碼（back.isbn、全套為 back.isbnSet）與定價（back.price，獨立元素，印在最外側條碼下方）。
 * 書稿有全套設定時依 t.codes／t.prices 印本冊、全套或兩者；兩個條碼時第二個排在旁邊（grow 為 left 時往左長）。
 */
export function Barcode({ x, y, t, scale = 0.8, price = true, grow = 'left', color, hide, bare }: { x: number; y: number; t: CoverText; scale?: number; price?: boolean; grow?: 'left' | 'right'; color?: string; hide?: boolean; bare?: boolean }) {
  const codes = backCodes(t);
  const prices = price ? backPrices(t) : [];
  const { w, h } = codeBox(scale);
  const step = w + 2;
  const lastX = grow === 'left' ? x : x + (codes.length - 1) * step;
  return (
    <>
      {codes.map((c, i) => {
        const k = codes.length - 1 - i;
        const cx = grow === 'left' ? x - k * step : x + i * step;
        return <OneCode key={i} x={cx} y={y} {...c} scale={scale} field={i === 0 ? 'isbn' : 'isbnSet'} hide={hide} bare={bare} />;
      })}
      {prices.length > 0 && (
        <Txt field="price" hide={hide} x={lastX} y={y + h + 1} w={w} size={8 * scale / 0.8 * 0.95} font="sans" align="center" color={color} lh={1.35}>
          {prices.map((p, i) => <div key={i}>{p}</div>)}
        </Txt>
      )}
    </>
  );
}

/** 定價區高度（毫米）。 */
export const priceH = (n: number, scale = 0.8) => (n ? 1 + n * 8 * scale / 0.8 * 0.95 * PT_MM * 1.35 : 0);

/** QR Code（向量，白底），元素 qr。 */
export function Qr({ url, x, y, s, hide, field = 'qr' }: { url: string; x: number; y: number; s: number; hide?: boolean; field?: string }) {
  const el = useElem(field, hide);
  const { attrs, style: es } = elemProps(el);
  const qr = qrcode(0, 'M');
  qr.addData(url, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.isDark(r, q)) d += `M${q} ${r}h1v1h-1z`;
  const k = (el?.e?.size ?? 100) / 100;
  return (
    <div {...attrs} className="cm-b cm-qr" style={{ ...boxStyle(x, y, s * k, s * k), ...es }}>
      <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} width="100%" height="100%" shapeRendering="crispEdges" role="img" aria-label={`QR Code：${url}`}>
        <rect x="-2" y="-2" width={n + 4} height={n + 4} fill="#fff" />
        <path d={d} fill="#000" />
      </svg>
    </div>
  );
}

/** 封底左下的 Panorama Scholarly Books 品牌標誌（依底色換淺色或深色版）。 */
export function BooksLogo({ x, y, h, light, hide }: { x: number; y: number; h: number; light: boolean; hide?: boolean }) {
  const el = useElem('booksLogo', hide);
  const { attrs, style: es } = elemProps(el);
  const [a, b, c] = light ? ['#FFFFFF', '#AAAAAA', '#777777'] : ['#141414', '#555555', '#888888'];
  const k = (el?.e?.size ?? 100) / 100;
  return (
    <div {...attrs} className="cm-b cm-logo cm-books" style={{ ...boxStyle(x, y, h * k * (220 / 310), h * k), ...es }}>
      <svg viewBox="90 70 220 310" width="100%" height="100%" role="img" aria-label="Panorama Scholarly Books">
        <rect x="100" y="80" width="120" height="160" fill={a} />
        <rect x="130" y="110" width="120" height="160" fill={b} opacity="0.8" />
        <rect x="160" y="140" width="120" height="160" fill={c} opacity="0.6" />
        <line x1="100" y1="310" x2="300" y2="310" stroke={a} strokeWidth="2" />
        <text x="200" y="340" fontFamily="'Noto Sans SC', sans-serif" fontWeight="900" fontSize="28" fill={a} textAnchor="middle" letterSpacing="2">PANORAMA</text>
        <text x="200" y="370" fontFamily="'Noto Sans SC', sans-serif" fontWeight="300" fontSize="16" fill={b} textAnchor="middle" letterSpacing="4">SCHOLARLY BOOKS</text>
      </svg>
    </div>
  );
}

/** 顏色是否偏暗（決定品牌標誌用淺色版）。 */
export function isDark(hex: string) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((v) => parseInt(v!, 16) / 255) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.4;
}

/* ---------------- 封底、書脊、勒口（完整出版內容） ---------------- */

export interface BackOpts {
  /** 內容提要欄（毫米，相對封底） */
  x?: number;
  y?: number;
  w?: number;
  color?: string;
  /** 內容提要標題；false 為母版預設隱藏（使用者可打開） */
  head?: boolean;
  font?: FontArg;
  size?: number;
  align?: CSSProperties['textAlign'];
  /** 條碼位置：右下（預設）、左下、置中；false 為預設隱藏 */
  code?: 'br' | 'bl' | 'bc' | false;
  /** 引言（內容提要第一句）放大在最前 */
  quote?: boolean;
  /** 封底印出版社標誌與社名；'hide' 為預設隱藏 */
  logo?: boolean | 'hide';
  /** 封底底部資訊區下緣（預設 H − 14） */
  bottom?: number;
  /** 舊參數（已不使用）：內容提要不再加底板，改用乾淨文字區 clear */
  box?: CSSProperties;
  /** 乾淨文字區：內容提要與資訊區各蓋一條同底色滿版橫帶，圖像不進文字區（文字壓到母版圖像的母版才開） */
  clear?: boolean;
  /** clear 橫帶的顏色（預設自動取與文字對比的紙色） */
  band?: string;
  /** clear 橫帶上下緣柔化（漸隱進圖），適合整幅畫作的封底 */
  soft?: boolean;
  /** 資訊區（出版發行、品牌標誌）的文字色 */
  info?: string;
  /** 資訊區的底板 */
  infoBox?: CSSProperties;
  /** 資訊區底色偏暗（品牌標誌用淺色版）；省略時依紙色判斷 */
  dark?: boolean;
  /** 底部資訊區與條碼的左右範圍（預設與內容提要欄同寬） */
  foot?: { x: number; w: number };
  /** 內容提要欄的下緣上限（色帶等版面結構以內） */
  textBottom?: number;
  /** 段落流的最小字級（預設 6 pt） */
  min?: number;
  /** 內容提要行距（預設 1.75） */
  lh?: number;
  /** 內容提要等文字預設隱藏（例如布面書殼，使用者可打開） */
  textHide?: boolean;
  /** 出版發行資訊與品牌標誌預設隱藏 */
  infoHide?: boolean;
}

/** 出版發行、裝幀設計、上架建議（每行一筆；提到全景印務時加小標誌）。 */
function MetaLines({ c }: { c: Ctx }) {
  const mark = c.book?.style.qjywMark ?? true;
  return (
    <>
      {c.t.meta.map((m, i) => (
        <div key={i} className="cm-meta-line">
          {mark && mentionsQjyw(m) && <QjywMark className="cm-qjyw" decorative />}
          {m}
        </div>
      ))}
    </>
  );
}

/**
 * 封底：內容提要標題、內容提要、關鍵詞（段落流，自動縮字），
 * 底部資訊區：出版發行資訊、品牌標誌、（選用）出版社標誌與社名，條碼與定價；無後勒口時 QR Code 放在條碼旁。
 * 各段都是獨立元素；資訊區寬度不夠時整區移到條碼上方，不與條碼重疊。
 */
export function StdBack({ c, o = {} }: { c: Ctx; o?: BackOpts }) {
  const { W, H } = c.g;
  const t = c.t;
  const { x = 20, y = 28, w = W - 40, color = c.p.ink, head = true, font = 'serif', align = 'justify', code = 'br', quote = false, logo = false, bottom: bottom0 = H - 14, info = color } = o;
  // 內容提要字級向文衡靠攏（不小於 9 pt，放不下時段落流自動縮字）
  const size = Math.max(o.size ?? 9, 9);
  // 乾淨文字區（不加框）：內容提要與底部資訊區各自蓋上一整條同底色的橫帶（滿版寬、含出血），
  // 母版圖像與紋樣只留在橫帶以外，所以字底下沒有圖，也沒有框線。o.clear 為 false 時不加。
  // 橫帶色：與文字對比的紙色；文字與紙色同深淺時（淺字在深色塊上）用母版裡與文字對比的顏色。
  const bandOf = (fg: string) => (isDark(fg) !== isDark(c.p.paper) ? c.p.paper : ([c.p.mute, c.p.accent, c.p.ink].find((v) => isDark(v) !== isDark(fg)) ?? c.p.paper));
  const textBand = o.band ?? bandOf(color);
  const footBand = o.band ?? bandOf(info);
  // 柔化：橫帶上下緣用模糊陰影漸隱（約 10 mm），不出現硬邊
  const fade = o.soft ? 10 : 0;
  // 內容提要的橫帶跟著實際文字高度：用陰影把文字底色向左右延伸到版面邊緣（不影響量測），再裁到封底範圍內
  // 封底外緣（無後勒口時是裁切線）：左翻在左、右翻在右，那一側延伸到出血
  const outer = c.g.F > 0 ? 0 : c.g.b;
  const L = x + (c.g.rtl ? 0 : outer);
  const R = W - x - w + (c.g.rtl ? outer : 0);
  const box: CSSProperties | undefined = !o.clear ? undefined : {
    background: textBand,
    boxShadow: `${-L}mm 0 ${fade}mm 6mm ${textBand}, ${R}mm 0 ${fade}mm 6mm ${textBand}, 0 0 ${fade}mm 6mm ${textBand}`,
    clipPath: `inset(${-6 - fade}mm ${-R}mm ${-6 - fade}mm ${-L}mm)`,
  };
  const infoBox: CSSProperties | undefined = undefined;
  // 無勒口時圖片來源印在封底底部，資訊區讓出位置
  const bottom = c.g.F <= 0 && creditsShown(c) ? Math.min(bottom0, creditsTop(c, W - 28 - (c.g.hinge ?? 0)) - 2) : bottom0;
  const scale = 0.8;
  const cb = codeBox(scale);
  const codes = backCodes(t);
  const prices = backPrices(t);
  const qrOnBack = !!t.qr && c.g.F <= 0;
  const qrS = 15;
  const step = cb.w + 2;
  const codesW = codes.length ? codes.length * step - 2 : 0;
  const groupW = codesW + (qrOnBack ? qrS + 3 : 0);
  const codeH = codes.length ? cb.h + priceH(prices.length, scale) : prices.length ? priceH(prices.length, scale) : 0;
  const footH = Math.max(codeH, qrOnBack ? qrS : 0, 14);
  const footTop = bottom - footH;
  const where = code === false ? 'br' : code;
  const fx = o.foot?.x ?? x;
  const fw = o.foot?.w ?? w;
  const gx = where === 'bl' ? fx : where === 'bc' ? fx + (fw - groupW) / 2 : fx + fw - groupW;
  // 資訊區：條碼旁夠寬就並排，否則移到條碼上方
  const side: [number, number] | null = where === 'bl' ? [gx + groupW + 5, fx + fw] : where === 'br' ? [fx, gx - 5] : null;
  const bl = c.book?.style.booksLogo ?? true;
  const blH = 13;
  const blW = blH * (220 / 310);
  const metaN = t.meta.length;
  const logoOn = logo !== false;
  // 出版發行資訊需要的高度：依欄寬估算每行折成幾行（6.6 pt、行距 1.5）
  const metaNeed = (w: number) => {
    const cw = w - (bl ? blW + 3 : 0) - (infoBox ? 4 : 0);
    const lines = t.meta.reduce((n, m) => n + Math.max(1, Math.ceil(([...m].length * 6.6 * PT_MM * 0.98 + (mentionsQjyw(m) ? 3 : 0)) / Math.max(10, cw))), 0);
    return lines * 6.6 * PT_MM * 1.5 + 1 + (logoOn ? 8 : 0) + (infoBox ? 2 : 0);
  };
  const inline = !!side && side[1] - side[0] >= 36 && (o.infoHide || metaNeed(side[1] - side[0]) <= footH);
  const iX = inline ? side![0] : fx;
  const iW = inline ? side![1] - side![0] : fw;
  const iH = inline ? footH : Math.max(bl && !o.infoHide ? blH : 0, Math.min(o.infoHide ? 0 : metaNeed(fw), 30));
  const iTop = inline ? footTop : footTop - 4 - iH;
  const textBottom = (inline ? footTop : iTop) - 6;
  const light = o.dark ?? isDark(c.p.paper);
  const codeX = gx + (qrOnBack ? qrS + 3 : 0);
  // 內容驅動：估算內容提要在最小字級時需要的高度；母版給的起點以下放不下時，起點往上移（不低於頂端安全距離），
  // 先用掉版面上方的留白，再交給段落流縮字。小開本（袖珍本）封底上方原本留白 30% 以上，提要卻縮到放不下。
  const minPt = o.min ?? 5.5;
  const bottomEdge = Math.min(o.textBottom ?? Infinity, textBottom);
  const need = o.textHide ? 0 : estimateTextHeight([...t.abstract, t.keywords.join('／')], w, minPt, o.lh ?? 1.75, t.heads.abstract && head ? 2 : 0);
  const ttop = liftTop(y, bottomEdge, need, BACK_TOP_MIN);
  const textH = Math.max(8, bottomEdge - ttop);
  // 封底外緣是裁切線（無勒口）時橫帶延伸到出血
  const bx0 = c.g.rtl ? 0 : -outer;
  const bx1 = W + (c.g.rtl ? outer : 0);
  return (
    <>
      {o.clear && (
        <>
          <B x={bx0} y={Math.min(iTop, footTop) - 6 - fade} w={bx1 - bx0} h={H + c.g.b - Math.min(iTop, footTop) + 6 + fade} style={{ background: fade ? `linear-gradient(to bottom, transparent, ${footBand} ${fade}mm)` : footBand }} />
        </>
      )}
      <Flow x={x} y={ttop} w={w} h={textH} size={size} min={o.min ?? 5.5} lh={o.lh ?? 1.75} font={font} color={color} align={align} inner={box}>
        {t.quote && <Para field="quote" hide={!quote || o.textHide} className="cm-quote" style={{ fontSize: '1.45em' }}>{t.quote}</Para>}
        {t.heads.abstract && <Para field="absHead" hide={!head || o.textHide} className="cm-head">{t.heads.abstract}</Para>}
        {t.abstract.length > 0 && (
          <Para field="abstract" hide={o.textHide}>
            {t.abstract.map((p, i) => <p key={i}>{p}</p>)}
          </Para>
        )}
        {t.keywords.length > 0 && <Para field="keywords" hide={o.textHide} className="cm-kw">{t.keywords.join('／')}</Para>}
      </Flow>
      {infoBox && <B x={iX} y={iTop} w={iW} h={iH} style={infoBox} />}
      {bl && <BooksLogo x={iX + (infoBox ? 2 : 0)} y={iTop + iH - blH - (infoBox ? 2 : 0)} h={blH} light={light} hide={o.infoHide} />}
      {logoOn && <Press c={c} x={iX + (bl ? blW + 3 : 0)} y={iTop} w={iW - (bl ? blW + 3 : 0)} s={6} color={info} size={6.5} logo={logo === 'hide' ? 'hide' : true} />}
      {metaN > 0 && (
        <Flow x={iX + (bl ? blW + 3 : 0) + (infoBox ? 2 : 0)} y={iTop + (logoOn ? 8 : 0)} w={iW - (bl ? blW + 3 : 0) - (infoBox ? 4 : 0)} h={iH - (logoOn ? 8 : 0) - (infoBox ? 2 : 0)} size={6.6} min={5} lh={1.5} font={font} color={info} place="end">
          <Para field="meta" hide={o.infoHide} className="cm-meta"><MetaLines c={c} /></Para>
        </Flow>
      )}
      {qrOnBack && <Qr url={t.qr!.url} x={gx} y={bottom - qrS - (codes.length ? priceH(prices.length, scale) : 0)} s={qrS} />}
      {(codes.length > 0 || prices.length > 0) && <Barcode x={where === 'bl' ? codeX : codeX + codesW - cb.w} y={footTop} t={t} grow={where === 'bl' ? 'right' : 'left'} color={info} hide={code === false} bare={!(o.clear ? isDark(footBand) : light)} />}
    </>
  );
}

/**
 * 母版給書脊的風格參數。版面（字級、字距、位置、方向）一律由自動書脊排版引擎計算，母版不再指定字級或位置，
 * 只決定顏色、字體，以及上下要讓出的裝飾區。
 */
export interface SpineOpts {
  color?: string;
  font?: FontArg;
  weight?: number;
  /** 上方裝飾區的下緣（mm），文字從這裡以下排 */
  top?: number;
  /** 出版社組合的下緣（mm，下方裝飾區的上緣），預設在底部色帶之上 */
  foot?: number;
  /** 書脊出版社標誌；false 為不放 */
  logo?: boolean;
  logoColor?: string;
  red?: boolean;
  volColor?: string;
  /** 書脊出版社名稱；false 為不放 */
  press?: boolean;
  /** false：不排冊次 */
  vol?: boolean;
  /** 冊次的顯示字樣（預設為書稿的分冊名稱） */
  volText?: string;
}

/** 書脊社名：中文社名直排撐滿引擎給的長度；英文社名轉 90°，長度鎖定為引擎給的長度（與中文社名左右並排）。 */
function SpinePressNames({ L, color }: { L: SpineLayout; color: string }) {
  const elZh = useElem('publisher');
  const elEn = useElem('publisherEn');
  const zh = elemProps(elZh, { color });
  const en = elemProps(elEn, { color });
  const kz = (elZh?.e?.size ?? 100) / 100;
  const ke = (elEn?.e?.size ?? 100) / 100;
  const z = L.pressZh;
  const e = L.pressEn;
  const zhChars = z ? [...z.text] : [];
  const fs = e ? e.pt * PT_MM : 0;
  return (
    <>
      {z && (
        <div {...zh.attrs} className="cm-b cm-press-zh" style={{ ...boxStyle(z.x, z.y, z.w * kz, z.h * kz), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: zhChars.length > 1 ? 'space-between' : 'center', fontFamily: PRESS_FONTS.zh, fontSize: z.pt * kz + 'pt', fontWeight: 700, lineHeight: 1, ...zh.style }}>
          {zhChars.map((ch, i) => <span key={i}>{ch}</span>)}
        </div>
      )}
      {e && (
        <div {...en.attrs} className="cm-b cm-press-en" style={{ ...boxStyle(e.x, e.y, e.w * ke, e.h * ke), ...en.style }}>
          <svg width={e.w * ke + 'mm'} height={e.h * ke + 'mm'} viewBox={`0 0 ${e.w} ${e.h}`} style={{ display: 'block', overflow: 'visible' }} aria-label={e.text}>
            <text transform={`translate(${e.w / 2 - fs * 0.34} 0) rotate(90)`} x="0" y="0" textLength={e.h} lengthAdjust="spacingAndGlyphs" fill="currentColor" style={{ fontFamily: en.style.fontFamily ?? PRESS_FONTS.en, fontSize: fs + 'px', fontWeight: en.style.fontWeight ?? 600 }}>{e.text}</text>
          </svg>
        </div>
      )}
    </>
  );
}

/**
 * 書脊責任者署名（多組、多人排列）。位置與字身全部來自排版引擎；中日韓姓名與責任方式逐字放進固定字框，
 * 兩字名撐開與三字名等長，不靠字型前進量，編輯器、預覽與 PDF 點陣化結果一致。
 * 整個署名區塊是一個出版元素（spine.authors）：可拖動、隱藏、改顏色字體與等比縮放；責任方式另外套用 spine.role 的顏色字體。
 */
function SpineCreditsRender({ C, color, font }: { C: SpineCredits; color: string; font: FontArg }) {
  const el = useElem('authors');
  const roleEl = useElem('role');
  const { attrs, style: es } = elemProps(el, { color });
  const k = (el?.e?.size ?? 100) / 100;
  const ef = el?.e?.font;
  const f = ef ? (ef in FONT ? ef : slotStack(ef)) : font;
  const rf = roleEl?.e?.font ? (roleEl.e.font in FONT ? roleEl.e.font : slotStack(roleEl.e.font)) : undefined;
  return (
    <div {...attrs} className="cm-b cm-s-author cm-s-credits" data-credit-arrangement={C.arrangement} data-credit-abbrev={C.abbreviated}
      style={{ ...boxStyle(C.x, C.y, C.w, C.h), ...es, fontFamily: fontCss(f), fontWeight: el?.e?.weight ?? 400, ...(k !== 1 ? { scale: String(k) } : {}) }}>
      {C.items.map((it, i) => {
        const role = it.kind === 'role';
        const cjk = cjkName(it.text);
        const v = it.dir === 'vertical';
        const st: CSSProperties = {
          left: it.x - C.x + 'mm', top: it.y - C.y + 'mm', width: it.w + 'mm', height: it.h + 'mm', fontSize: it.em + 'mm', lineHeight: 1,
          ...(role && roleEl?.e?.color ? { color: roleEl.e.color } : {}),
          ...(role && rf ? { fontFamily: fontCss(rf) } : {}),
          ...(role && roleEl?.e?.weight ? { fontWeight: roleEl.e.weight } : {}),
        };
        const data = { 'data-credit-item': it.kind, 'data-credit-group': it.group, 'data-credit-ids': it.ids.join(' ') || undefined };
        if (cjk) {
          const chars = [...it.text];
          return (
            <div key={i} {...data} className="cm-b cm-credit" style={{ ...st, display: 'flex', flexDirection: v ? 'column' : 'row', alignItems: 'center', justifyContent: it.spread ? 'space-between' : v ? 'flex-start' : 'center', gap: it.spread ? undefined : '0.12em' }}>
              {chars.map((ch, j) => <span key={j} style={{ display: 'block', width: '1em', height: '1em', textAlign: 'center', flex: 'none' }}>{ch}</span>)}
            </div>
          );
        }
        return (
          <div key={i} {...data} dir="auto" className={'cm-b cm-credit' + (v ? ' cm-v' : '')} style={{ ...st, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: v ? it.w / it.em : 1.15 }}>
            {it.text}
          </div>
        );
      })}
    </div>
  );
}

/** 書脊各元素的顏色與字體（母版風格），版面一律由自動書脊排版引擎計算。 */
export interface SpineLook {
  color: string;
  font?: FontArg;
  weight?: number;
  /** 作者、分冊、出版社的顏色（預設同書名） */
  authorColor?: string;
  authorFont?: FontArg;
  volColor?: string;
  logoColor?: string;
  pressColor?: string;
  red?: boolean;
  /** false：不放出版社標誌／社名 */
  logo?: boolean;
  press?: boolean;
}

/**
 * 把引擎算好的書脊版面（SpineLayout）畫出來。所有母版共用：文衡、A–F 版式母版、舊 Jacket 模板。
 * 字級以引擎結果為上限，Fit 只在實際字型比估算寬時再縮一點（最多 15%）。
 */
export function SpineRender({ L, look }: { L: SpineLayout; look: SpineLook }) {
  const { color, font = 'serif', weight = 700 } = look;
  const aColor = look.authorColor ?? color;
  const aFont = look.authorFont ?? font;
  const t = L.title;
  const a = L.authors;
  const role = L.authorRole;
  const authorEdit = useElem('authors');
  const v = L.volume;
  const fit = (x: SpineText) => ({ x: x.x, y: x.y, w: x.w, h: x.h, max: x.pt, min: Math.min(x.pt, Math.max(x.pt * 0.85, 4.5)), lines: x.lines, v: x.dir === 'vertical', tracking: x.tracking });
  return (
    <>
      <div className="cm-b cm-spine-auto" data-spine-mode={L.mode} data-spine-notes={L.notes.join('；') || undefined} data-spine-warn={L.warnings.join('；') || undefined} style={{ left: 0, top: 0, width: 0, height: 0 }} aria-hidden="true" />
      {t && (
        <Fit {...fit(t)} min={Math.min(t.pt, 5.5)} fixedRows={t.dir === 'vertical'} place="center" align={t.lines > 1 && t.dir === 'vertical' ? 'left' : 'center'} font={font} weight={weight} color={color} lh={t.dir === 'vertical' ? (t.lines > 1 ? 1.2 : (L.mode === 'rotated' ? 1.25 : 1.05)) : 1.12} field="spineTitle" className="cm-s-title">
          {t.rows.join('\n')}
        </Fit>
      )}
      {v && (
        <Fit {...fit(v)} place="center" align="center" font={font} weight={600} color={look.volColor ?? color} lh={1} field="volume" dataField="volumeLabel" className="cm-s-vol">
          {v.text}
        </Fit>
      )}
      {a && (
        <Fit {...fit(a)} fixedRows={a.dir === 'vertical'} place="center" align={a.dir === 'vertical' ? 'start' : 'center'} font={aFont} weight={400} color={aColor} lh={a.dir === 'vertical' ? (a.lines > 1 ? 1.55 : 1.1) : 1.3} field="authors" className="cm-s-author" style={a.dir === 'vertical' ? { direction: 'ltr' } : undefined}>
          {a.rows.map((r, i) => <Fragment key={i}>{i > 0 && '\n'}<span className="cm-spine-author-row" data-author-row={i} style={a.dir === 'vertical' ? { direction: 'ltr', unicodeBidi: 'isolate' } : undefined}>
            {a.roleFirst && i === 0 && a.role && <><Span field="role">{a.role}</Span>{a.dir === 'vertical' ? '　' : ' '}</>}
            <span dir="auto">{r}</span>
            {!role && !a.roleFirst && i === a.rows.length - 1 && a.role && <>{a.dir === 'vertical' && !/[A-Za-z]$/.test(r) ? '　' : ' '}<Span field="role">{a.role}</Span></>}
          </span></Fragment>)}
        </Fit>
      )}
      {L.credits && <SpineCreditsRender C={L.credits} color={aColor} font={aFont} />}
      {a && role && !authorEdit?.hidden && (
        <Fit {...fit(role)} x={role.x + (authorEdit?.e?.dx ?? 0)} y={role.y + (authorEdit?.e?.dy ?? 0)} fixedRows place="center" align="center" font={authorEdit?.e?.font ? (authorEdit.e.font in FONT ? authorEdit.e.font : slotStack(authorEdit.e.font)) : aFont} weight={authorEdit?.e?.weight ?? 400} color={authorEdit?.e?.color ?? aColor} lh={1.1} field="role" className="cm-s-author-role" style={{ direction: 'ltr' }}>
          {role.text}
        </Fit>
      )}
      {look.press !== false && <SpinePressNames L={L} color={look.pressColor ?? look.logoColor ?? color} />}
      {L.logo && look.logo !== false && <Logo x={L.logo.x} y={L.logo.y} s={L.logo.w} color={look.logoColor ?? color} red={look.red ?? true} />}
    </>
  );
}

/** 母版給的書脊參數 → 引擎輸入。正式書稿走共用的 spineInputOfBook（與文衡、印前檢查同一份）；沒有書稿時用母版文字。 */
export function spineInputOf(c: Ctx, o: { top?: number; bottom?: number; logo?: boolean; volText?: string; vol?: boolean } = {}): SpineInput {
  const t = c.t;
  const { S, H } = c.g;
  const showVol = hasVolMark(c) && o.vol !== false;
  if (c.book) {
    // 幾何以母版展開面為準（精裝書殼、護封的書脊寬由 effectiveSpec 換算過）
    const base = spineInputOfBook(c.book, { top: o.top, bottom: o.bottom, logo: o.logo, volume: !showVol ? false : o.volText });
    return { ...base, S, H, bottom: o.bottom ?? H - SPINE_BAND_MM - 1 };
  }
  return {
    S, H,
    title: t.spineTitle || t.title,
    authors: t.spineAuthors ?? t.authors,
    role: t.spineRole ?? t.role,
    roleFirst: t.spineRoleFirst ?? t.roleFirst,
    volume: showVol ? (o.volText ?? volText(c)) : '',
    publisher: t.publisher,
    publisherEn: t.publisherEn,
    logo: o.logo !== false,
    top: o.top,
    bottom: o.bottom ?? H - SPINE_BAND_MM - 1,
    adjust: { title: c.ty.spineTitleScale, author: c.ty.spineAuthorScale, tracking: c.ty.spineTrackingAdj },
    ...(t.spineCredits ? { credits: t.spineCredits } : {}),
  };
}

/**
 * 書脊（所有版式母版共用）：版面全部交給自動書脊排版引擎（engine/spineLayout），母版只給顏色、字體與上下裝飾區。
 * 書稿資料、開本、母版任一改變，渲染時都會重新計算；編輯器、預覽、縮圖與 PDF 輸出拿到同一份結果。
 */
export function StdSpine({ c, o = {} }: { c: Ctx; o?: SpineOpts }) {
  const { color = c.p.ink, font = 'serif', weight = 700, logo = true, logoColor = color, red = true, volColor = color, press = true } = o;
  const input = spineInputOf(c, { top: o.top, bottom: o.foot, logo: logo || press, volText: o.volText, vol: o.vol });
  const key = JSON.stringify(input);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const L = useMemo(() => computeSpineLayout(input), [key]);
  return <SpineRender L={L} look={{ color, font, weight, logoColor, red, volColor, logo, press }} />;
}

export interface FlapOpts {
  color?: string;
  font?: FontArg;
  size?: number;
  /** 文字區上下界（mm） */
  top?: number;
  bottom?: number;
  /** 文字區左右留白 */
  pad?: number;
  /** 分成上下兩區（中間是貫穿勒口的圖像帶）：[上區下緣, 下區上緣] */
  split?: [number, number];
  /** 文字底板 */
  box?: CSSProperties;
  /** 行距（預設 1.7） */
  lh?: number;
}

/** 前勒口：著作簡介、研究價值、讀者對象（與文衡相同的三段）。 */
export function StdFlapF({ c, o = {} }: { c: Ctx; o?: FlapOpts }) {
  const { Ff: F, H } = c.g;
  const t = c.t;
  const { color = c.p.ink, font = 'serif', size = 7.6, top = 22, bottom = H - 14, pad = 10, split, box } = o;
  const intro = (
    <>
      {t.intro.length > 0 && t.heads.intro && <Para field="introHead" {...latinProps(t.heads.intro, 'cm-head')}>{t.heads.intro}</Para>}
      {t.intro.length > 0 && <Para field="intro" {...latinProps(t.intro.join(' '), 'cm-indent')}>{t.intro.map((p, i) => <p key={i}>{p}</p>)}</Para>}
    </>
  );
  const rest = (
    <>
      {t.values.length > 0 && t.heads.values && <Para field="valuesHead" {...latinProps(t.heads.values, 'cm-head cm-gap')}>{t.heads.values}</Para>}
      {t.values.length > 0 && (
        <Para field="values" className="cm-values">
          {t.values.map((v, i) => <p key={i}><b>{v.title}</b>{v.title && v.text ? '　' : ''}{v.text}</p>)}
        </Para>
      )}
      {t.readers && t.heads.readers && <Para field="readersHead" {...latinProps(t.heads.readers, 'cm-head cm-gap')}>{t.heads.readers}</Para>}
      {t.readers && <Para field="readers" {...latinProps(t.readers)}>{t.readers}</Para>}
    </>
  );
  const fl = (y0: number, y1: number, kids: ReactNode, place: 'start' | 'end' = 'start') => (
    <Flow x={pad} y={y0} w={F - 2 * pad} h={y1 - y0} size={size} min={5.5} lh={o.lh ?? 1.7} font={font} color={color} align="justify" place={place} inner={box}>{kids}</Flow>
  );
  if (split) return <>{fl(top, split[0], intro)}{fl(split[1], bottom, rest)}</>;
  return fl(top, bottom, <>{intro}{rest}</>);
}

/** 西文段落加 lang="en" 與 cm-latin（靠左、斷字、不加中文字距、不首行縮排；樣式在 cover-masters.css）。 */
export const latinProps = (text: string, className?: string) => {
  const l = isLatinText(text);
  const cls = [className, l ? 'cm-latin' : ''].filter(Boolean).join(' ');
  return { lang: l ? 'en' : undefined, className: cls || undefined };
};

/** 後勒口：作者簡介、出版機構介紹、QR Code 與說明、官方網站。 */
export function StdFlapB({ c, o = {} }: { c: Ctx; o?: FlapOpts }) {
  const { F, H } = c.g;
  const t = c.t;
  const { color = c.p.ink, font = 'serif', size = 7.6, top = 22, bottom: bottom0 = H - 16, pad = 10, split, box } = o;
  const bottom = creditsShown(c) ? Math.min(bottom0, creditsTop(c, F - 20) - 3) : bottom0;
  const qrS = 15;
  const urlH = t.publisherUrl ? 4 : 0;
  const footH = t.qr ? qrS + 1.5 + urlH : urlH;
  const bios = (
    <>
      {t.bios.length > 0 && t.heads.authors && <Para field="biosHead" {...latinProps(t.heads.authors, 'cm-head')}>{t.heads.authors}</Para>}
      {t.bios.length > 0 && <Para field="bios" className="cm-bios">{t.bios.map((b, i) => {
        const l = isLatinText(b.bio || b.name);
        // 西文名字＋中文簡介：名字單獨一行，免得名字後面那一行中文被左右撐開
        const own = !l && !!b.bio && isLatinText(b.name);
        return <p key={i} lang={l ? 'en' : undefined} className={l ? 'cm-latin' : undefined}><b style={own ? { display: 'block' } : undefined}>{b.name}</b>{b.name && b.bio && !own ? (l ? ' ' : '　') : ''}{b.bio}</p>;
      })}</Para>}
    </>
  );
  const press = (
    <>
      {t.publisherIntro && t.heads.publisher && <Para field="pressHead" {...latinProps(t.heads.publisher, 'cm-head cm-gap')}>{t.heads.publisher}</Para>}
      {t.publisherIntro && <Para field="publisherIntro" {...latinProps(t.publisherIntro, 'cm-indent')}>{t.publisherIntro}</Para>}
    </>
  );
  const fl = (y0: number, y1: number, kids: ReactNode) => (
    <Flow x={pad} y={y0} w={F - 2 * pad} h={y1 - y0} size={size} min={5.5} lh={o.lh ?? 1.7} font={font} color={color} align="justify" inner={box}>{kids}</Flow>
  );
  const textBottom = bottom - footH - (footH ? 3 : 0);
  const fy = bottom - footH;
  const foot = (
    <>
      {t.qr && <Qr url={t.qr.url} x={pad} y={fy} s={qrS} />}
      {t.qr?.caption && <Txt field="qrCaption" x={pad + qrS + 2.5} y={fy + 1} w={F - 2 * pad - qrS - 2.5} size={6.4} font={font} color={color} lh={1.45}>{t.qr.caption}</Txt>}
      {t.publisherUrl && <Txt field="url" x={pad} y={bottom - urlH + 0.6} w={F - 2 * pad} size={6.6} font="sans" color={color} tracking={0.02}>{t.publisherUrl}</Txt>}
    </>
  );
  if (split) return <>{fl(top, split[0], bios)}{fl(split[1], textBottom, press)}{foot}</>;
  return <>{fl(top, textBottom, <>{bios}{press}</>)}{foot}</>;
}

/** 圖片來源的行數（5.2 pt，依欄寬估算折行）。 */
const creditLines = (c: Ctx, w: number) => (c.credits ?? []).reduce((n, l) => n + Math.max(1, Math.ceil(([...l].length * 5.2 * PT_MM * 0.9) / Math.max(10, w))), 0);
/** 圖片來源區塊高度（毫米）；底部對齊 H − 9。版面據此讓出位置。 */
/**
 * 圖片來源署名預設隱藏（館藏圖為 CC0，不要求署名；使用者在逐元素編輯可打開）。
 * 只有打開時才替它讓出版面高度。
 */
export const creditsShown = (c: Ctx) => {
  if (!c.credits?.length) return false;
  const e = c.edits?.[(c.g.F > 0 ? 'backFlap' : 'back') + '.credits'];
  return e?.hidden === false || (e?.hidden === undefined && !!c.showAll);
};
export const creditsH = (c: Ctx, w: number) => (creditsShown(c) ? creditLines(c, w) * 5.2 * PT_MM * 1.3 + 0.8 : 0);
/** 圖片來源區塊的上緣（後勒口或無勒口時的封底）。 */
export const creditsTop = (c: Ctx, w: number) => c.g.H - 9 - creditsH(c, w);

/** 圖片來源（母版素材的署名），印在後勒口底部，無勒口時在封底底部。 */
export function Credits({ c, x, w, color, align = 'left' }: { c: Ctx; x: number; y?: number; w: number; color?: string; align?: 'left' | 'center' | 'right' }) {
  if (!c.credits?.length) return null;
  // 預設隱藏時也照實際行數留高度（打開後才不會溢出）
  const h = creditLines(c, w) * 5.2 * PT_MM * 1.3 + 0.8;
  return (
    <Fit field="credits" hide x={x} y={c.g.H - 9 - h} w={w} h={h} max={5.2} min={4} lines={creditLines(c, w) + 1} font="sans" color={color ?? c.p.ink} align={align} lh={1.3} style={{ opacity: 0.75 }}>
      {c.credits.join('\n')}
    </Fit>
  );
}
/* ---------------- SVG 輔助 ---------------- */

/** 展開面各區在 SVG 座標中的矩形；外緣自動含出血。 */
export function rect(c: Ctx, key: 'all' | 'front' | 'back' | 'spine' | 'ff' | 'bf' | 'cover') {
  const { g } = c;
  const b = g.b;
  const top = -b;
  const h = g.H + 2 * b;
  const L = (x: number) => (x <= 0 ? -b : x);
  const R = (x: number) => (x >= g.total ? g.total + b : x);
  // 一段展開面：碰到展開面外緣的一端延伸到出血（左翻、右翻都適用）
  const seg = (x0: number, x1: number) => ({ x: L(x0), y: top, w: R(x1) - L(x0), h });
  switch (key) {
    case 'all':
      return { x: -b, y: top, w: g.total + 2 * b, h };
    case 'cover':
      return seg(Math.min(g.x.back, g.x.front), Math.max(g.x.back, g.x.front) + g.W);
    case 'front':
      return seg(g.x.front, g.x.front + g.W);
    case 'back':
      return seg(g.x.back, g.x.back + g.W);
    case 'spine':
      return { x: g.x.spine, y: top, w: g.S, h };
    case 'ff':
      return seg(g.x.ff, g.x.ff + g.Ff);
    case 'bf':
      return seg(g.x.bf, g.x.bf + g.F);
  }
}

