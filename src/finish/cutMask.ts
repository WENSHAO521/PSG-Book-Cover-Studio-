import { useEffect, useState } from 'react';

/**
 * 圖像的有效加工輪廓（art.<id>.cut）：從圖本身算出遮罩，讓特殊工藝只加工器物或筆觸，不加工整張圖的矩形。
 *
 * - ink：白描、水墨等畫在紙上的圖。以圖中最亮的紙色為基準，比紙色暗到一定程度的筆觸才算加工範圍。
 * - object：拍攝在單色或漸層背景前的器物。以左右兩側邊條逐列估出背景色（可跟著上下漸層變化），
 *   與背景差異夠大的像素為候選，再從圖邊向內填充背景，沒被填到的區域（器物本體與其中的封閉部分）就是器物。
 *
 * 演算法只用圖像像素、沒有隨機成分，同一張圖每次得到相同遮罩。結果以長邊最多 CUT_MAX_PX 的尺寸計算（工藝預檢以這個尺寸檢查輪廓的實際解析度），
 * 顯示時以 CSS mask 放大套回原圖位置。
 */
export type CutKind = 'ink' | 'object';

const lum = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 計算遮罩（每像素 0–255 的不透明度）。px 是 RGBA。 */
export function computeCut(px: Uint8ClampedArray, w: number, h: number, kind: CutKind): Uint8ClampedArray {
  const n = w * h;
  const out = new Uint8ClampedArray(n);
  if (kind === 'ink') {
    // 紙色：亮度第 92 百分位
    const hist = new Uint32Array(256);
    for (let i = 0; i < n; i++) hist[Math.round(lum(px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!))]!++;
    let acc = 0;
    let paper = 255;
    for (let v = 0; v < 256; v++) {
      acc += hist[v]!;
      if (acc >= n * 0.92) { paper = Math.max(40, v); break; }
    }
    for (let i = 0; i < n; i++) {
      const a = px[i * 4 + 3]! / 255;
      const d = (paper - lum(px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!)) / paper;
      out[i] = Math.round(255 * a * smooth(0.16, 0.3, d));
    }
    return out;
  }
  // object：逐列背景色（左右邊條各 4% 寬的中位數）
  const strip = Math.max(2, Math.round(w * 0.04));
  const bg = new Float32Array(h * 3);
  const vals: number[][] = [[], [], []];
  for (let y = 0; y < h; y++) {
    vals[0]!.length = vals[1]!.length = vals[2]!.length = 0;
    for (let dy = -2; dy <= 2; dy++) {
      const yy = Math.min(h - 1, Math.max(0, y + dy));
      for (let x = 0; x < strip; x++) for (const xx of [x, w - 1 - x]) {
        const i = (yy * w + xx) * 4;
        for (let c = 0; c < 3; c++) vals[c]!.push(px[i + c]!);
      }
    }
    for (let c = 0; c < 3; c++) {
      const v = vals[c]!.sort((a, b) => a - b);
      bg[y * 3 + c] = v[v.length >> 1]!;
    }
  }
  const fg = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(px[i * 4 + c]! - bg[y * 3 + c]!));
    fg[i] = px[i * 4 + 3]! < 128 ? 0 : d > 30 ? 1 : 0;
  }
  // 從圖邊向內填充背景（四連通）
  const seen = new Uint8Array(n);
  const stack: number[] = [];
  const push = (i: number) => { if (!seen[i] && !fg[i]) { seen[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < n - w) push(i + w);
  }
  // 去掉孤立的小點：3×3 內少於 4 個前景就算背景
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (seen[i]) continue;
    let k = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy >= 0 && yy < h && xx >= 0 && xx < w && !seen[yy * w + xx]) k++;
    }
    out[i] = k >= 4 ? 255 : 0;
  }
  return out;
}

/** 輪廓遮罩長邊的最大像素數。 */
export const CUT_MAX_PX = 2048;

/** 原圖尺寸 → 遮罩實際的像素寬。 */
export const cutMaskWidth = (w: number, h: number) => Math.max(1, Math.round(w * Math.min(1, CUT_MAX_PX / Math.max(w, h))));

const cache = new Map<string, Promise<string | null>>();

/** 等所有正在計算的輪廓遮罩完成，並讓 React 畫上去（輸出擷取前呼叫，避免分版少了圖像輪廓）。 */
export async function cutsSettled(): Promise<void> {
  if (!cache.size) return;
  await Promise.all(cache.values());
  if (typeof requestAnimationFrame !== 'undefined') await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

/** 圖片網址 → 遮罩 PNG（data URL；黑色，不透明度即加工範圍）。瀏覽器沒有 canvas（測試環境）時回傳 null。 */
export function cutMaskUrl(url: string, kind: CutKind): Promise<string | null> {
  const key = kind + '|' + url;
  let p = cache.get(key);
  if (!p) {
    p = new Promise<string | null>((resolve) => {
      if (typeof document === 'undefined' || typeof Image === 'undefined') return resolve(null);
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => {
        try {
          const k = Math.min(1, CUT_MAX_PX / Math.max(im.naturalWidth, im.naturalHeight));
          const w = Math.max(1, Math.round(im.naturalWidth * k));
          const h = Math.max(1, Math.round(im.naturalHeight * k));
          const cv = document.createElement('canvas');
          cv.width = w;
          cv.height = h;
          const ctx = cv.getContext('2d', { willReadFrequently: true });
          if (!ctx) return resolve(null);
          ctx.drawImage(im, 0, 0, w, h);
          const data = ctx.getImageData(0, 0, w, h);
          const a = computeCut(data.data, w, h, kind);
          for (let i = 0; i < w * h; i++) {
            data.data[i * 4] = data.data[i * 4 + 1] = data.data[i * 4 + 2] = 0;
            data.data[i * 4 + 3] = a[i]!;
          }
          ctx.putImageData(data, 0, 0);
          resolve(cv.toDataURL('image/png'));
        } catch {
          resolve(null);
        }
      };
      im.onerror = () => resolve(null);
      im.src = url;
    });
    cache.set(key, p);
  }
  return p;
}

/** React：取得圖片的有效輪廓遮罩；未就緒或無法計算時為 null（不畫輪廓元素）。 */
export function useCutMask(url: string | undefined, kind: CutKind | undefined): string | null {
  const [mask, setMask] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setMask(null);
    if (!url || !kind) return;
    void cutMaskUrl(url, kind).then((m) => { if (live) setMask(m); });
    return () => { live = false; };
  }, [url, kind]);
  return mask;
}
