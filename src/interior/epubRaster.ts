/**
 * Browser-only PNG conversion for EPUB images.
 *
 * An SVG referenced from <img> only displays when the reading system serves it
 * as image/svg+xml. Web and app readers that hand archive entries to the page
 * without a type show it as a broken image (Chromium sniffs PNG/JPEG, never
 * SVG), and WebP is not a core media type before EPUB 3.3. PNG displays in
 * every reading system, so the EPUB packages these images as PNG.
 */
import { svgText } from '../core/imageAssets';

/** Long-edge bounds for a converted vector figure: sharp on high-density screens, not huge. */
const MIN_WIDTH = 1600;
const MAX_EDGE = 3200;

const px = (v: string | null): number | null => {
  const m = v ? /^\s*([\d.]+)\s*(px|pt|mm|cm|in)?\s*$/i.exec(v) : null;
  if (!m) return null;
  const k = { px: 1, pt: 96 / 72, mm: 96 / 25.4, cm: 960 / 25.4, in: 96 }[(m[2] ?? 'px').toLowerCase() as 'px'] ?? 1;
  const n = Number(m[1]) * k;
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Output pixel size for an SVG: its own aspect ratio, scaled up to at least MIN_WIDTH. */
export function svgRasterSize(width: number, height: number): { width: number; height: number } {
  let scale = Math.max(1, MIN_WIDTH / width);
  if (Math.max(width, height) * scale > MAX_EDGE) scale = MAX_EDGE / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Give the SVG an explicit pixel size so every browser decodes it at a known size. */
export function sizedSvg(text: string): { svg: string; width: number; height: number } {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.localName !== 'svg' || doc.getElementsByTagName('parsererror').length) throw new Error('SVG 格式錯誤');
  const vb = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  const vbW = vb.length === 4 && vb[2]! > 0 ? vb[2]! : null;
  const vbH = vb.length === 4 && vb[3]! > 0 ? vb[3]! : null;
  const ratio = vbW && vbH ? vbW / vbH : null;
  const w1 = px(root.getAttribute('width'));
  const h1 = px(root.getAttribute('height'));
  // A missing dimension follows the other one through the viewBox ratio, as browsers size it.
  const w0 = w1 ?? (h1 && ratio ? h1 * ratio : vbW ?? 1200);
  const h0 = h1 ?? (ratio ? w0 / ratio : vbH ?? 900);
  if (!root.hasAttribute('viewBox')) root.setAttribute('viewBox', `0 0 ${w0} ${h0}`);
  const { width, height } = svgRasterSize(w0, h0);
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  let svg = new XMLSerializer().serializeToString(root);
  // A root that was parsed without a namespace must still decode as SVG.
  if (!/^<svg[^>]*\sxmlns=/.test(svg)) svg = svg.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
  return { svg, width, height };
}

async function decode(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = 'sync';
  image.src = url;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('圖片無法解碼');
  return image;
}

/** Converts an SVG or WebP data URL to PNG bytes on a white page background. */
export async function epubImageToPng(dataUrl: string): Promise<Uint8Array> {
  let url = dataUrl;
  let revoke = '';
  let size: { width: number; height: number } | null = null;
  if (dataUrl.startsWith('data:image/svg+xml')) {
    const text = svgText(dataUrl);
    if (text === null) throw new Error('SVG 讀取失敗');
    const sized = sizedSvg(text);
    size = { width: sized.width, height: sized.height };
    url = revoke = URL.createObjectURL(new Blob([sized.svg], { type: 'image/svg+xml' }));
  }
  try {
    const image = await decode(url);
    const width = size?.width ?? image.naturalWidth;
    const height = size?.height ?? image.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('瀏覽器無法建立畫布');
    // Transparent figures disappear on dark reader themes; paper white keeps lines visible.
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, width, height);
    g.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG 產生失敗');
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    if (revoke) URL.revokeObjectURL(revoke);
  }
}
