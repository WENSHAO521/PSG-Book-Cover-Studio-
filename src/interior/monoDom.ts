/**
 * 黑白輸出在瀏覽器裡的部分：依載入的樣式表產生黑白頁的覆寫樣式，並找出哪些頁有顏色。
 * 顏色換算與選擇器規則在 mono.ts。
 */
import { chromaOf, colorsIn, MONO_CLASS, monoStylesheet, parseColor, type CssDecl, type CssNode, type PageColor, type Rgba } from './mono';

const STYLE_ID = 'ip-mono-css';

function nodesOf(rules: CSSRuleList): CssNode[] {
  const out: CssNode[] = [];
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSStyleRule) {
      const decls: CssDecl[] = [];
      const st = rule.style;
      for (let i = 0; i < st.length; i++) {
        const prop = st.item(i);
        decls.push({ prop, value: st.getPropertyValue(prop), important: st.getPropertyPriority(prop) === 'important' });
      }
      if (decls.length) out.push({ selector: rule.selectorText, decls });
      // 巢狀規則（CSS nesting）照樣處理
      const nested = (rule as CSSStyleRule & { cssRules?: CSSRuleList }).cssRules;
      if (nested?.length) out.push(...nodesOf(nested).map((n) => ('at' in n ? n : { ...n, selector: n.selector.replace(/&/g, `:is(${rule.selectorText})`) })));
    } else if (rule instanceof CSSMediaRule) {
      out.push({ at: `@media ${rule.conditionText}`, children: nodesOf(rule.cssRules) });
    } else if (rule instanceof CSSSupportsRule) {
      out.push({ at: `@supports ${rule.conditionText}`, children: nodesOf(rule.cssRules) });
    } else if (typeof CSSContainerRule !== 'undefined' && rule instanceof CSSContainerRule) {
      out.push({ at: `@container ${rule.containerName ?? ''} ${rule.containerQuery}`.replace(/\s+/g, ' '), children: nodesOf(rule.cssRules) });
    } else if (typeof CSSLayerBlockRule !== 'undefined' && rule instanceof CSSLayerBlockRule) {
      // 分層規則攤平成不分層：覆寫規則本來就要排在最後
      out.push(...nodesOf(rule.cssRules));
    }
  }
  return out;
}

let builtFrom = '';

/**
 * 確保黑白頁的覆寫樣式在 <head> 最後。樣式表有增減（例如晚載入的字體樣式）時重新產生。
 * 回傳產生的 CSS（測試用）。
 */
export function ensureMonoStyles(doc: Document = document): string {
  const sheets = Array.from(doc.styleSheets).filter((s) => (s.ownerNode as Element | null)?.id !== STYLE_ID);
  const key = sheets.map((s) => { try { return `${s.href ?? 'inline'}:${s.cssRules.length}`; } catch { return `${s.href}:x`; } }).join('|');
  let el = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el || key !== builtFrom) {
    const nodes: CssNode[] = [];
    for (const s of sheets) {
      try { nodes.push(...nodesOf(s.cssRules)); } catch { /* 跨網域樣式表（線上字體）讀不了，裡面也沒有版面顏色 */ }
    }
    el ??= doc.createElement('style');
    el.id = STYLE_ID;
    el.textContent = monoStylesheet(nodes);
    builtFrom = key;
  }
  if (el.parentNode !== doc.head || doc.head.lastElementChild !== el) doc.head.append(el);
  return el.textContent ?? '';
}

const rgbaOf = (v: string): Rgba | null => parseColor(v);
const visible = (c: Rgba | null) => !!c && c[3] > 0.05;
const same = (a: Rgba | null, b: Rgba | null) => !!a && !!b && a.every((v, i) => Math.abs(v - b[i]!) < (i === 3 ? 0.02 : 1.5));

/** 圖片有沒有看得出的顏色：縮成 48×48 取樣；讀不了（跨網域）就當成彩色 */
async function imageHasColor(img: HTMLImageElement): Promise<boolean> {
  try {
    if (!img.complete || !img.naturalWidth) await img.decode();
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 48;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return true;
    ctx.drawImage(img, 0, 0, 48, 48);
    const d = ctx.getImageData(0, 0, 48, 48).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 32 && chromaOf([d[i]!, d[i + 1]!, d[i + 2]!, 1]) >= 24) n++;
    return n > 12;
  } catch {
    return true;
  }
}

const BORDERS = ['top', 'right', 'bottom', 'left'] as const;
const hasText = (el: Element) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && /\S/.test(n.textContent ?? ''));

/** 一個元素（或偽元素）畫出來的顏色裡最大的色彩度；paper 是紙色（不算） */
function elementChroma(cs: CSSStyleDeclaration, text: boolean, svg: boolean, paper: Rgba | null): { chroma: number; image: boolean } {
  let chroma = 0;
  let image = false;
  const take = (c: Rgba | null) => { if (visible(c) && !same(c, paper)) chroma = Math.max(chroma, chromaOf(c!)); };
  if (text) take(rgbaOf(cs.color));
  take(rgbaOf(cs.backgroundColor));
  const bg = cs.backgroundImage;
  if (bg && bg !== 'none') {
    let text = bg;
    try { text = decodeURIComponent(bg.replace(/%(?![0-9a-f]{2})/gi, '%25')); } catch { /* 編碼不完整就照原字串找 */ }
    for (const c of colorsIn(text)) take(c);
    if (/url\((?!\s*["']?data:image\/svg)/i.test(bg)) image = true;
  }
  for (const side of BORDERS) {
    const w = parseFloat(cs.getPropertyValue(`border-${side}-width`));
    const s = cs.getPropertyValue(`border-${side}-style`);
    if (w > 0 && s !== 'none' && s !== 'hidden') take(rgbaOf(cs.getPropertyValue(`border-${side}-color`)));
  }
  if (parseFloat(cs.outlineWidth) > 0 && cs.outlineStyle !== 'none') take(rgbaOf(cs.outlineColor));
  if (cs.columnRuleStyle && cs.columnRuleStyle !== 'none' && parseFloat(cs.columnRuleWidth) > 0) take(rgbaOf(cs.columnRuleColor));
  if (text && cs.textDecorationLine && cs.textDecorationLine !== 'none') take(rgbaOf(cs.textDecorationColor));
  for (const sh of [cs.boxShadow, cs.textShadow]) if (sh && sh !== 'none') for (const c of colorsIn(sh)) take(c);
  if (svg) {
    for (const v of [cs.fill, cs.stroke, cs.getPropertyValue('stop-color')]) if (v && !v.startsWith('url')) take(rgbaOf(v));
  }
  return { chroma, image };
}

/** 一頁的顏色（頁面要已經在文件裡、套著書本 class 與變數） */
export async function pageColor(page: HTMLElement, paper: Rgba | null): Promise<Omit<PageColor, 'index' | 'folio'>> {
  let chroma = 0;
  let image = false;
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (getComputedStyle(n as Element).display === 'none' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const imgs: HTMLImageElement[] = [];
  for (let el: Element | null = page; el; el = walker.nextNode() as Element | null) {
    if (el.closest('.ip-proofmark')) continue;
    const cs = getComputedStyle(el);
    const svg = el instanceof SVGElement;
    const r = elementChroma(cs, hasText(el), svg, paper);
    chroma = Math.max(chroma, r.chroma);
    image ||= r.image;
    for (const pe of ['::before', '::after'] as const) {
      const ps = getComputedStyle(el, pe);
      if (!ps.content || ps.content === 'none' || ps.content === 'normal') continue;
      const p = elementChroma(ps, !/^["']{2}$/.test(ps.content), false, paper);
      chroma = Math.max(chroma, p.chroma);
      image ||= p.image;
    }
    if (el instanceof HTMLImageElement) imgs.push(el);
  }
  for (const img of imgs) if (!image && (await imageHasColor(img))) image = true;
  const opening = page.matches('.kind-opening, .kind-part, .is-part-leaf');
  return { chroma, image, opening };
}

/**
 * 找出每一頁的顏色：在畫面外照輸出的樣子排出原色頁面，逐頁量計算後的顏色。
 * 一次放一小批頁，放完就拿掉，長書也不會卡住畫面太久。
 */
export async function scanColorPages(
  book: { className: string; lang: string; style: Record<string, string> },
  pages: { html: string; folio: string }[],
  onProgress?: (done: number) => void,
  signal?: { cancelled: boolean },
): Promise<PageColor[]> {
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:absolute;left:-100000px;top:0;width:auto;pointer-events:none';
  const root = document.createElement('div');
  root.className = book.className;
  root.lang = book.lang;
  for (const [k, v] of Object.entries(book.style)) root.style.setProperty(k, v);
  box.append(root);
  document.body.append(box);
  const paper = rgbaOf(book.style['--ip-paper-color'] ?? '#ffffff');
  const out: PageColor[] = [];
  try {
    const BATCH = 12;
    for (let i = 0; i < pages.length; i += BATCH) {
      if (signal?.cancelled) break;
      root.innerHTML = pages.slice(i, i + BATCH).map((p) => p.html).join('');
      const els = Array.from(root.children) as HTMLElement[];
      for (let j = 0; j < els.length; j++) {
        const pg = els[j]!.matches('.ip-page') ? els[j]! : els[j]!.querySelector<HTMLElement>('.ip-page');
        if (!pg) continue;
        out.push({ index: i + j, folio: pages[i + j]!.folio, ...(await pageColor(pg, paper)) });
      }
      onProgress?.(Math.min(pages.length, i + BATCH));
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally {
    box.remove();
  }
  return out;
}

/** 測試與除錯用：頁面是不是黑白頁 */
export const isMonoPage = (el: Element) => el.classList.contains(MONO_CLASS);
