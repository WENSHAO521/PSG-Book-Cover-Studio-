/** 由列印出來的 PDF 頁面尺寸推回成品（裁切）框與出血框。單位：毫米，原點在左下角（PDF 座標）。 */
export interface PageTarget {
  /** 成品淨尺寸 */
  trimWidth: number;
  trimHeight: number;
  /** 檔案裡實際畫到成品邊以外的出血量 */
  bleed: number;
  label: string;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageBoxes {
  trim: Rect;
  bleed: Rect;
  target: PageTarget;
}

/** 瀏覽器輸出 PDF 時尺寸會有零點幾毫米的捨入。 */
const TOLERANCE = 0.6;

/**
 * 找出這一頁對應哪一種成品尺寸：四周留白（出血、裁切線區）必須左右與上下相同。
 * 認不出來時回傳 null，呼叫端保留原樣並提示。
 */
export function boxesFor(pageWidth: number, pageHeight: number, targets: PageTarget[]): PageBoxes | null {
  let best: { t: PageTarget; inset: number; err: number } | null = null;
  for (const t of targets) {
    const ix = (pageWidth - t.trimWidth) / 2;
    const iy = (pageHeight - t.trimHeight) / 2;
    if (ix < -TOLERANCE / 2 || iy < -TOLERANCE / 2) continue;
    const err = Math.abs(ix - iy);
    if (err > TOLERANCE) continue;
    if (!best || err < best.err) best = { t, inset: Math.max(0, (ix + iy) / 2), err };
  }
  if (!best) return null;
  const { t, inset } = best;
  const trim = { x: inset, y: inset, width: t.trimWidth, height: t.trimHeight };
  const b = Math.min(t.bleed, inset);
  return { trim, bleed: { x: inset - b, y: inset - b, width: t.trimWidth + 2 * b, height: t.trimHeight + 2 * b }, target: t };
}

export const MM_TO_PT = 72 / 25.4;
