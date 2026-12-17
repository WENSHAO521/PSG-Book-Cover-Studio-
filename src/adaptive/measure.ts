/**
 * 實際量測（DOM）：字形外框、溢出、元素在成品上的毫米座標。
 *
 * 所有回傳值都換算成成品毫米，與畫面縮放、瀏覽器縮放、視窗大小無關：
 * 以參考框（頁面或封面面板）已知的毫米寬度除以它在畫面上的寬度得到比例。
 */
import type { Rect } from './geometry';
import type { AuditItem } from './quality';

/** 寫作方向是否直排。 */
export function isVertical(el: Element): boolean {
  const view = el.ownerDocument.defaultView;
  return !!view && view.getComputedStyle(el).writingMode.startsWith('vertical');
}

/**
 * 內容是否超出框：橫排看寬（行內方向），直排看高；both 兩向都看。
 * 用 scroll/client 尺寸量（不受 CSS transform 縮放影響）。
 */
export function overflows(el: HTMLElement, axis: 'inline' | 'block' | 'both' | 'x' | 'y' = 'inline', tol = 1): boolean {
  const x = el.scrollWidth > el.clientWidth + tol;
  const y = el.scrollHeight > el.clientHeight + tol;
  if (axis === 'both') return x || y;
  if (axis === 'x') return x;
  if (axis === 'y') return y;
  const v = isVertical(el);
  return axis === 'inline' ? (v ? y : x) : (v ? x : y);
}

/**
 * 實際印出的範圍（畫面 px）：文字用 Range 量字形外框，不量排版框本身，
 * 所以左對齊的短字放在寬框裡不會被當成滿版。條碼、標誌等圖形量元素本身。
 *
 * 直排文字：Range 的寬是字型的上下伸部（宋體約 1.36 em），比實際字面寬得多；
 * 傳 lineBox 時橫向改用元素本身的行框（列數 × 行高）。
 */
export function inkRect(el: Element, opts: { graphic?: boolean; lineBox?: boolean } = {}): DOMRect | null {
  if (opts.graphic) return el.getBoundingClientRect();
  if (!el.textContent?.trim()) return null;
  const r = el.ownerDocument.createRange();
  r.selectNodeContents(el);
  if (typeof r.getBoundingClientRect !== 'function') return null;
  const b = r.getBoundingClientRect();
  if (!b.width && !b.height) return null;
  if (opts.lineBox && isVertical(el)) {
    const er = el.getBoundingClientRect();
    const l = Math.max(b.left, er.left);
    const rt = Math.min(b.right, er.right);
    if (rt > l) return new DOMRect(l, b.top, rt - l, b.height);
  }
  return b;
}

/**
 * 字身框（em box）範圍：逐個文字節點量 Range 的每一段行框，再把行框收窄到字身（字級）。
 *
 * Range 的行框高度是字型的上下伸部（宋體約 1.36 em），行距小於 1.36 時相鄰兩行的行框會互相重疊，
 * 但字面並沒有碰在一起；碰撞檢查要用字身框，才不會把正常的緊排誤判成重疊。
 * 橫排收窄高度，直排收窄寬度；都以行框中線為中心（東亞字身置中，西文的上下伸部大致在字身內）。
 */
export function emRect(el: Element): DOMRect | null {
  const doc = el.ownerDocument;
  const view = doc.defaultView;
  if (!view || !el.textContent?.trim()) return null;
  const walker = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  const range = doc.createRange();
  if (typeof range.getClientRects !== 'function') return null;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent?.trim()) continue;
    const host = n.parentElement;
    if (!host) continue;
    const cs = view.getComputedStyle(host);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const fs = parseFloat(cs.fontSize);
    const vertical = cs.writingMode.startsWith('vertical');
    range.selectNodeContents(n);
    // 畫面縮放：行框是畫面 px，字級是 CSS px；以宿主元素的畫面寬與 offsetWidth 比求倍率
    const hr = host.getBoundingClientRect();
    const k = host.offsetWidth ? hr.width / host.offsetWidth : 1;
    const em = fs * k;
    for (const q of range.getClientRects()) {
      if (!q.width && !q.height) continue;
      if (vertical) {
        const w = Math.min(q.width, em);
        const x = q.left + (q.width - w) / 2;
        l = Math.min(l, x); r = Math.max(r, x + w); t = Math.min(t, q.top); b = Math.max(b, q.bottom);
      } else {
        const h = Math.min(q.height, em);
        const y = q.top + (q.height - h) / 2;
        t = Math.min(t, y); b = Math.max(b, y + h); l = Math.min(l, q.left); r = Math.max(r, q.right);
      }
    }
  }
  return r > l && b > t ? new DOMRect(l, t, r - l, b - t) : null;
}

/** 參考框：已知毫米寬度的元素（頁面、封面面板），用來把畫面 px 換成成品毫米。 */
export interface Frame {
  el: Element;
  /** 參考框的毫米寬度 */
  wMm: number;
}

/** 參考框的畫面比例（px / mm）；元素不在版面上時為 0。 */
export function pxPerMm(f: Frame): number {
  const w = f.el.getBoundingClientRect().width;
  return f.wMm > 0 ? w / f.wMm : 0;
}

/** 把畫面矩形換成參考框內的毫米座標。 */
export function toMm(r: DOMRect, f: Frame, k = pxPerMm(f)): Rect {
  const o = f.el.getBoundingClientRect();
  if (!k) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: (r.left - o.left) / k, y: (r.top - o.top) / k, w: r.width / k, h: r.height / k };
}

/** 元素計算後的字級（pt），未計 CSS transform。 */
export function fontPt(el: Element): number {
  const view = el.ownerDocument.defaultView;
  return view ? parseFloat(view.getComputedStyle(el).fontSize) * 0.75 : 0;
}

/**
 * 元素在畫面上的縮放倍率（CSS transform、scale 累積）：畫面面積 ÷ 版面面積再開方，
 * 旋轉 90° 時寬高互換、面積不變，所以直排書脊的旋轉不影響結果。
 */
export function renderScale(el: Element): number {
  const h = el as HTMLElement;
  if (!h.offsetWidth || !h.offsetHeight) return 1;
  const [w, hh] = layoutSize(h);
  const r = el.getBoundingClientRect();
  return Math.sqrt((r.width * r.height) / (w * hh));
}

/**
 * 未經 transform 的版面尺寸（CSS px）。offsetWidth/Height 會取整數，小元素（例如 4.5 pt 的一行拼音）
 * 誤差可達幾個百分點，會把剛好 4.5 pt 的字量成 4.4 pt；改讀計算樣式的寬高（不取整），讀不到才退回 offset。
 */
function layoutSize(h: HTMLElement): [number, number] {
  const cs = typeof getComputedStyle === 'function' ? getComputedStyle(h) : null;
  let w = cs ? parseFloat(cs.width) : NaN;
  let hh = cs ? parseFloat(cs.height) : NaN;
  if (!cs || !Number.isFinite(w) || !Number.isFinite(hh) || w <= 0 || hh <= 0) return [h.offsetWidth, h.offsetHeight];
  if (cs.boxSizing !== 'border-box') {
    const n = (k: string) => parseFloat(cs.getPropertyValue(k)) || 0;
    w += n('padding-left') + n('padding-right') + n('border-left-width') + n('border-right-width');
    hh += n('padding-top') + n('padding-bottom') + n('border-top-width') + n('border-bottom-width');
  }
  // 計算樣式與 offset 差太多（例如 inline 元素、display: contents）時不採用
  if (Math.abs(w - h.offsetWidth) > 1.5 || Math.abs(hh - h.offsetHeight) > 1.5) return [h.offsetWidth, h.offsetHeight];
  return [w, hh];
}

/**
 * 實際印出的字級（pt）：計算字級 × 元素相對參考框的縮放（出版物內的 transform，例如文衡的列印倍率、
 * 書脊署名的 scale），扣掉參考框本身的畫面縮放（樣張庫、畫布的預覽縮放）。
 */
export function physicalPt(el: Element, f: Frame): number {
  const frameScale = renderScale(f.el);
  return fontPt(el) * (frameScale ? renderScale(el) / frameScale : 1);
}

export interface CollectOptions {
  /** 元素 ID（報告用）；預設讀 data-el、data-field，再退回文字開頭 */
  id?: (el: Element) => string;
  /** 角色 */
  role?: (el: Element) => string | undefined;
  /** 圖形元素（量元素本身而非字形） */
  graphic?: (el: Element) => boolean;
  /** 設計最大字級（pt），例如自動縮字框記錄的 data-fit-max */
  maxPt?: (el: Element) => number | undefined;
  /** 略過的元素 */
  skip?: (el: Element) => boolean;
  /** 直排以行框量寬 */
  lineBox?: boolean;
  /** 文字以字身框量（碰撞檢查用，見 emRect） */
  em?: boolean;
}

const defaultId = (el: Element) => (el as HTMLElement).dataset?.el ?? (el as HTMLElement).dataset?.field ?? (el.textContent ?? '').trim().slice(0, 12);

/** 收集參考框裡的文字群組，換成可交給 auditComposition 的項目。 */
export function collectItems(f: Frame, els: Iterable<Element>, o: CollectOptions = {}): AuditItem[] {
  const k = pxPerMm(f);
  if (!k) return [];
  const out: AuditItem[] = [];
  for (const el of els) {
    if (o.skip?.(el)) continue;
    const graphic = o.graphic?.(el) ?? false;
    const ink = o.em && !graphic ? emRect(el) : inkRect(el, { graphic, lineBox: o.lineBox });
    if (!ink) continue;
    const maxPt = o.maxPt?.(el);
    out.push({
      id: (o.id ?? defaultId)(el),
      role: o.role?.(el),
      rect: toMm(ink, f, k),
      ...(graphic ? {} : { pt: physicalPt(el, f) }),
      ...(maxPt ? { maxPt } : {}),
    });
  }
  return out;
}
