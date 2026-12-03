/**
 * 正文出血：列印時每頁四周多留 bleed 毫米，把貼齊成品邊的圖片、色帶與底色往外延伸到出血線，
 * 裁切後才不會留白邊。只在輸出時對列印用的 DOM 做一次，不改排版結果，所以分頁與預覽都不受影響。
 */

/** 貼邊的判斷容差（毫米）：瀏覽器捨入誤差內都算貼齊。 */
const TOUCH_MM = 0.5;
/** 太小的元素（頁碼、飾線）不延伸：寬或高至少要佔頁面的這個比例。 */
const MIN_SHARE = 0.15;

const transparent = (c: string) => !c || c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c);

/** 這個元素畫出來的東西本身是一塊面：圖片、向量圖，或有底色、底圖。 */
export function isPaintedBlock(el: Element, style: CSSStyleDeclaration): boolean {
  const tag = el.tagName.toLowerCase();
  if (tag === 'img' || tag === 'svg' || tag === 'canvas' || tag === 'picture') return true;
  return !transparent(style.backgroundColor) || (!!style.backgroundImage && style.backgroundImage !== 'none');
}

export interface EdgeTouch { left: boolean; right: boolean; top: boolean; bottom: boolean }

/** 元素貼齊頁面哪幾邊（rect 與 page 用同一個座標系，單位 px）。 */
export function touchingEdges(rect: DOMRect | { left: number; right: number; top: number; bottom: number; width: number; height: number }, page: { left: number; right: number; top: number; bottom: number; width: number; height: number }, pxPerMm: number): EdgeTouch | null {
  if (rect.width < page.width * MIN_SHARE && rect.height < page.height * MIN_SHARE) return null;
  const tol = TOUCH_MM * pxPerMm;
  const t = {
    left: rect.left <= page.left + tol,
    right: rect.right >= page.right - tol,
    top: rect.top <= page.top + tol,
    bottom: rect.bottom >= page.bottom - tol,
  };
  return t.left || t.right || t.top || t.bottom ? t : null;
}

/**
 * 把每一頁貼邊的面往外延伸 bleedMm。頁面要先設成 overflow: visible（.ip-bleed 樣式），
 * 外層 .ip-sheet 留出出血的空間。回傳延伸了幾個元素，方便測試與提示。
 */
export function extendToBleed(root: HTMLElement, pageWidthMm: number, bleedMm: number): number {
  if (bleedMm <= 0) return 0;
  let count = 0;
  for (const page of root.querySelectorAll<HTMLElement>('.ip-page')) {
    const P = page.getBoundingClientRect();
    if (!P.width) continue;
    const pxPerMm = P.width / pageWidthMm;
    const b = bleedMm * pxPerMm;
    const done: Element[] = [];
    // 由外往內找：外層延伸了，裡面跟著它的百分比尺寸會一起變大，不必再處理
    for (const el of page.querySelectorAll<HTMLElement | SVGElement>('*')) {
      if (done.some((d) => d.contains(el))) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || !isPaintedBlock(el, style)) continue;
      const r = el.getBoundingClientRect();
      const t = touchingEdges(r, P, pxPerMm);
      if (!t) continue;
      const s = (el as HTMLElement).style;
      // 靠左／上定位的元素由 margin-left／top 往外推，靠右／下定位的由 margin-right／bottom 推（另一邊的 margin 會被瀏覽器忽略）
      const ml = parseFloat(style.marginLeft) || 0;
      const mr = parseFloat(style.marginRight) || 0;
      const mt = parseFloat(style.marginTop) || 0;
      const mb = parseFloat(style.marginBottom) || 0;
      const grow = (a: boolean, z: boolean) => (a ? b : 0) + (z ? b : 0);
      s.boxSizing = 'border-box';
      if (t.left || t.right) {
        s.width = `${r.width + grow(t.left, t.right)}px`;
        s.maxWidth = 'none';
        if (t.left) s.marginLeft = `${ml - b}px`;
        if (t.right) s.marginRight = `${mr - b}px`;
      }
      if (t.top || t.bottom) {
        s.height = `${r.height + grow(t.top, t.bottom)}px`;
        s.maxHeight = 'none';
        if (t.top) s.marginTop = `${mt - b}px`;
        if (t.bottom) s.marginBottom = `${mb - b}px`;
      }
      done.push(el);
      count++;
    }
  }
  return count;
}
