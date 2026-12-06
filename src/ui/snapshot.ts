import { toCanvas, toJpeg, toPng } from 'html-to-image';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { parseUnicodeRange, unquote } from '../core/fonts';
import { ensureFamilies, settleFontLoads } from '../core/fontLoader';

export type ImageFormat = 'png' | 'jpeg';

/**
 * 在畫面外渲染一個元件並轉成圖片。等字型與兩個畫格後再擷取，確保書法字與思源字型已載入。
 * select 從渲染結果中挑出要擷取的節點（例如只取封面那一面）。
 */
export async function renderToImage(element: ReactElement, opts: { width: number; format: ImageFormat; background: string; select?: (root: HTMLElement) => HTMLElement | null }): Promise<string> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;';
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    root.render(createElement('div', { className: 'snapshot-host' }, element));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const node = (opts.select?.(host) ?? host.firstElementChild?.firstElementChild) as HTMLElement | null;
    if (!node) throw new Error('沒有可輸出的內容');
    await fontsSettled(node);
    inlineSvgStyles(node);
    const pixelRatio = opts.width / node.offsetWidth;
    const fontEmbedCSS = await fontCssFor(node);
    const shot = { pixelRatio, backgroundColor: opts.background, cacheBust: false, quality: 0.92, fontEmbedCSS };
    return opts.format === 'png' ? await toPng(node, shot) : await toJpeg(node, shot);
  } finally {
    root.unmount();
    host.remove();
  }
}

/**
 * 在畫面外渲染並轉成畫布（印刷用的高解析度點陣）。pixelRatio 為輸出像素與 CSS 像素之比，
 * 例如 300 dpi 是 300 / 96。select 挑出要擷取的節點。
 */
export async function renderToCanvas(element: ReactElement, opts: { pixelRatio: number; background: string; select?: (root: HTMLElement) => HTMLElement | null }): Promise<HTMLCanvasElement> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;';
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    root.render(createElement('div', { className: 'snapshot-host' }, element));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const node = (opts.select?.(host) ?? host.firstElementChild?.firstElementChild) as HTMLElement | null;
    if (!node) throw new Error('沒有可輸出的內容');
    await fontsSettled(node);
    inlineSvgStyles(node);
    const fontEmbedCSS = await fontCssFor(node);
    return await toCanvas(node, { pixelRatio: opts.pixelRatio, backgroundColor: opts.background, cacheBust: false, fontEmbedCSS, width: node.offsetWidth, height: node.offsetHeight });
  } finally {
    root.unmount();
    host.remove();
  }
}

/**
 * 等字型到齊：字體庫「用到才載入」的字族先插入樣式表（掃描節點實際用到的字族），
 * 再等兩個畫格讓瀏覽器發出切片請求，最後等 document.fonts.ready。量到的、擷取到的都是正式字型。
 */
async function fontsSettled(node: HTMLElement) {
  await ensureFamilies(usedFamilies(node));
  await settleFontLoads();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await document.fonts?.ready;
}

// ---------- SVG 樣式內嵌 ----------
// html-to-image 會整棵複製 <svg>，卻只把計算後樣式寫到 <svg> 本身，裡面的 rect、path、text
// 靠 class 套的 fill、字型等全部遺失（例如 QR Code 的白底與黑點都變成預設的黑色，整塊塗黑）。
// 擷取前把這些屬性寫成行內樣式；畫面外的這份渲染擷取完就丟掉，改動不影響編輯畫面。
const SVG_PROPS = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray',
  'stroke-linecap', 'stroke-linejoin', 'opacity', 'visibility', 'display',
  'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline',
];

export function inlineSvgStyles(root: HTMLElement) {
  root.querySelectorAll('svg *').forEach((el) => {
    if (!(el instanceof SVGElement)) return;
    const cs = getComputedStyle(el);
    for (const name of SVG_PROPS) {
      const v = cs.getPropertyValue(name);
      if (v) el.style.setProperty(name, v);
    }
  });
}

export async function downloadDataUrl(name: string, dataUrl: string) {
  // 大圖的 data URL 有些瀏覽器會丟掉檔名，轉成 Blob 網址再下載
  const blob = await (await fetch(dataUrl)).blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

// ---------- 字型嵌入 ----------
// 中文網路字型依 unicode-range 切成上百個檔，全部嵌入會發出數百個請求。
// 這裡只挑「節點用到的字族」且「字元範圍與節點文字有交集」的切片，轉成 data URL。

const fontData = new Map<string, Promise<string>>();

function toDataUrl(url: string): Promise<string> {
  let hit = fontData.get(url);
  if (!hit) {
    hit = fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => new Promise<string>((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(String(fr.result));
        fr.onerror = () => rej(fr.error);
        fr.readAsDataURL(b);
      }));
    hit.catch(() => fontData.delete(url));
    fontData.set(url, hit);
  }
  return hit;
}

function usedFamilies(node: HTMLElement): Set<string> {
  const set = new Set<string>();
  const add = (el: Element) => getComputedStyle(el).fontFamily.split(',').forEach((f) => set.add(unquote(f)));
  add(node);
  node.querySelectorAll('*').forEach(add);
  return set;
}

async function fontCssFor(node: HTMLElement): Promise<string> {
  const families = usedFamilies(node);
  const codes = new Set<number>();
  for (const ch of node.textContent ?? '') codes.add(ch.codePointAt(0)!);
  codes.add(0x20);
  const list = [...codes];
  const jobs: Promise<string>[] = [];
  for (const sheet of [...document.styleSheets]) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // 讀不到的跨網域樣式表略過
    }
    for (const rule of [...rules]) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const family = unquote(rule.style.getPropertyValue('font-family'));
      if (!families.has(family)) continue;
      const ranges = parseUnicodeRange(rule.style.getPropertyValue('unicode-range'));
      if (!list.some((c) => ranges.some(([a, b]) => c >= a && c <= b))) continue;
      const m = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(rule.style.getPropertyValue('src'));
      if (!m) continue;
      const url = new URL(m[1]!, sheet.href ?? location.href).href;
      const st = rule.style;
      const head = `font-family:"${family}";font-style:${st.getPropertyValue('font-style') || 'normal'};font-weight:${st.getPropertyValue('font-weight') || '400'};`;
      const range = st.getPropertyValue('unicode-range');
      jobs.push(toDataUrl(url).then((data) => `@font-face{${head}src:url("${data}");${range ? `unicode-range:${range};` : ''}}`, () => ''));
    }
  }
  return (await Promise.all(jobs)).join('\n');
}
