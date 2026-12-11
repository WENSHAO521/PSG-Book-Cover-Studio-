import type { ImageClass, InteriorImage, PrintImageSpec } from './types';

/**
 * 內文圖片的素材規則：SVG 安全過濾與向量保留、點陣圖分類（照片／線稿／掃描稿）、
 * 印廠對各類圖片的解析度要求。純函式，不碰 DOM 以外的瀏覽器 API，供匯入、讀檔與印前檢查共用。
 */

export const IMAGE_CLASSES: ImageClass[] = ['vector', 'photo', 'line', 'scan'];
export const IMAGE_CLASS_LABEL: Record<ImageClass, string> = { vector: '向量圖', photo: '照片', line: '線稿', scan: '掃描稿' };

/** 一般印刷：照片 300 ppi、黑白線稿 600 ppi、掃描文獻 400 ppi；低於一半視為錯誤。 */
export const DEFAULT_PRINT_SPEC: PrintImageSpec = { photo: 300, line: 600, scan: 400 };
export const PRINT_SPEC_PRESETS: { id: string; label: string; spec: PrintImageSpec }[] = [
  { id: 'standard', label: '一般印刷', spec: DEFAULT_PRINT_SPEC },
  { id: 'fine', label: '精印／畫冊', spec: { photo: 350, line: 1200, scan: 600 } },
  { id: 'digital', label: '數碼快印', spec: { photo: 200, line: 400, scan: 300 } },
];

export function printSpecOf(spec: Partial<PrintImageSpec> | undefined): PrintImageSpec {
  return { ...DEFAULT_PRINT_SPEC, ...(spec ?? {}) };
}

export const isSvgSrc = (src: string) => src.startsWith('data:image/svg+xml');

/** 圖片類型：手動指定優先；SVG 一律是向量圖；舊書稿沒有分類的點陣圖當照片。 */
export function imageClass(img: Pick<InteriorImage, 'src' | 'kind'>): ImageClass {
  if (isSvgSrc(img.src)) return 'vector';
  return img.kind && img.kind !== 'vector' ? img.kind : 'photo';
}

/** 這張圖在印刷上要求的最低 ppi；向量圖不受解析度限制，回傳 0。 */
export function requiredPPI(img: Pick<InteriorImage, 'src' | 'kind'>, spec?: Partial<PrintImageSpec>): number {
  const k = imageClass(img);
  return k === 'vector' ? 0 : printSpecOf(spec)[k];
}

export type PpiLevel = 'ok' | 'warning' | 'error';
export function ppiLevel(ppi: number, need: number): PpiLevel {
  if (!need || ppi >= need) return 'ok';
  return ppi < need / 2 ? 'error' : 'warning';
}

/**
 * 抽樣像素判斷點陣圖類型：
 * - 線稿：幾乎全灰階，九成以上接近純白或純黑；
 * - 掃描稿：灰階或微泛黃（紙色），大面積淺色底、少量深色字跡，但不像線稿那樣兩極；
 * - 其餘為照片。
 */
export function classifyPixels(data: Uint8ClampedArray | number[]): 'photo' | 'line' | 'scan' {
  const px = data.length / 4;
  if (!px) return 'photo';
  const step = Math.max(1, Math.floor(px / 40000));
  let n = 0, gray = 0, tinted = 0, extreme = 0, light = 0, dark = 0;
  for (let i = 0; i < px; i += step) {
    const r = data[i * 4]!, g = data[i * 4 + 1]!, b = data[i * 4 + 2]!;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    const y = (r + g + b) / 3;
    n++;
    if (chroma <= 24) gray++;
    // 舊紙泛黃：紅綠高、藍低，色度不大
    else if (chroma <= 60 && r >= g && g >= b) tinted++;
    if (y > 235 || y < 40) extreme++;
    if (y > 170) light++;
    if (y < 110) dark++;
  }
  if (gray / n > 0.98 && extreme / n > 0.9) return 'line';
  if ((gray + tinted) / n > 0.95 && light / n > 0.55 && dark / n > 0.01) return 'scan';
  return 'photo';
}

// ---------- SVG ----------

/** SVG 裡會執行腳本、載入外部資源或嵌入 HTML 的元素 */
const BAD_ELEMENTS = new Set(['script', 'foreignobject', 'iframe', 'embed', 'object', 'audio', 'video', 'animate', 'set', 'animatemotion', 'animatetransform', 'handler', 'listener', 'discard']);
/** 列印 PDF 時瀏覽器通常會點陣化的效果 */
const RASTER_RISK: Record<string, string> = { filter: '濾鏡效果（模糊、陰影等）', fegaussianblur: '濾鏡效果（模糊、陰影等）' };
const SAFE_IMAGE_HREF = /^data:image\/(png|jpeg|webp);base64,/i;

/** url(...) 的目標先取出來再判斷：只有 #片段 與內嵌點陣圖算安全（引號、空白不影響）。 */
function hasExternalUrl(text: string): boolean {
  for (const m of text.matchAll(/url\(\s*(['"]?)\s*([^'")]*?)\s*\1\s*\)/gi)) {
    const v = m[2]!.trim();
    if (!v.startsWith('#') && !SAFE_IMAGE_HREF.test(v)) return true;
  }
  // 沒有收尾括號的 url( 也當成可疑
  return /url\(\s*['"]?\s*[^'")\s#]/i.test(text.replace(/url\(\s*(['"]?)\s*([^'")]*?)\s*\1\s*\)/gi, ''));
}

export interface SvgResult {
  /** 過濾後的 SVG 原始碼 */
  svg: string;
  width: number;
  height: number;
  /** 被移除的內容（說明用） */
  removed: string[];
  /** 列印時可能被點陣化的部分 */
  rasterRisk: string[];
  /** SVG 內嵌的點陣圖張數 */
  embeddedRasters: number;
}

const unitPx = (v: string | null): number | null => {
  if (!v) return null;
  const m = /^\s*([\d.]+)\s*(px|pt|mm|cm|in)?\s*$/i.exec(v);
  if (!m) return null;
  const n = Number(m[1]);
  const k = { px: 1, pt: 96 / 72, mm: 96 / 25.4, cm: 960 / 25.4, in: 96 }[(m[2] ?? 'px').toLowerCase() as 'px'] ?? 1;
  return Number.isFinite(n) && n > 0 ? n * k : null;
};

/**
 * 安全過濾 SVG：移除腳本、事件屬性、外部連結與嵌入 HTML，保留圖形本身。
 * 不是合法 SVG 時回傳 null。
 */
export function sanitizeSvg(text: string): SvgResult | null {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(text.replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?>/i, ''), 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length) return null;
  const removed = new Set<string>();
  const risk = new Set<string>();
  let embedded = 0;
  const walk = (el: Element) => {
    for (const child of [...el.children]) {
      const name = child.localName.toLowerCase();
      if (BAD_ELEMENTS.has(name)) {
        removed.add(name === 'script' ? '腳本' : name === 'foreignobject' ? '嵌入的 HTML' : `<${child.localName}>`);
        child.remove();
        continue;
      }
      if (RASTER_RISK[name]) risk.add(RASTER_RISK[name]);
      if (name === 'style') {
        const css = child.textContent ?? '';
        if (/@import/i.test(css) || hasExternalUrl(css) || /expression\s*\(|javascript:/i.test(css)) {
          removed.add('引用外部資源的樣式');
          child.remove();
          continue;
        }
      }
      for (const attr of [...child.attributes]) {
        const an = attr.name.toLowerCase();
        const v = attr.value.trim();
        if (an.startsWith('on')) { removed.add('事件屬性'); child.removeAttribute(attr.name); continue; }
        if (an === 'href' || an === 'xlink:href' || an.endsWith(':href') || an === 'src') {
          if (v.startsWith('#')) continue;
          if (name === 'image' && SAFE_IMAGE_HREF.test(v)) { embedded++; continue; }
          removed.add(name === 'image' ? '外部圖片連結' : '外部連結');
          child.removeAttribute(attr.name);
          continue;
        }
        if (hasExternalUrl(v) || /javascript:/i.test(v)) { removed.add('引用外部資源的屬性'); child.removeAttribute(attr.name); continue; }
        if (an === 'style' && /filter\s*:/i.test(v)) risk.add('濾鏡效果（模糊、陰影等）');
        if (an === 'filter') risk.add('濾鏡效果（模糊、陰影等）');
      }
      if (name === 'a') {
        // 連結元素換成群組，保留裡面的圖形
        const g = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
        while (child.firstChild) g.append(child.firstChild);
        child.replaceWith(g);
        removed.add('超連結');
        walk(g);
        continue;
      }
      walk(child);
    }
  };
  for (const attr of [...root.attributes]) if (attr.name.toLowerCase().startsWith('on')) { removed.add('事件屬性'); root.removeAttribute(attr.name); }
  walk(root);
  const vb = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  const vbW = vb.length === 4 && vb[2]! > 0 ? vb[2]! : null;
  const vbH = vb.length === 4 && vb[3]! > 0 ? vb[3]! : null;
  let width = unitPx(root.getAttribute('width')) ?? vbW ?? 1200;
  let height = unitPx(root.getAttribute('height')) ?? vbH ?? (vbW && vbH ? (width * vbH) / vbW : 900);
  // 沒有 viewBox 的 SVG 補上，才能隨版面縮放
  if (!root.hasAttribute('viewBox')) root.setAttribute('viewBox', `0 0 ${width} ${height}`);
  if (!root.getAttribute('xmlns')) root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  width = Math.max(1, Math.round(width));
  height = Math.max(1, Math.round(height));
  const svg = new XMLSerializer().serializeToString(root);
  return { svg, width, height, removed: [...removed], rasterRisk: [...risk], embeddedRasters: embedded };
}

const utf8ToB64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const b64ToUtf8 = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

export const svgDataUrl = (svg: string) => `data:image/svg+xml;base64,${utf8ToB64(svg)}`;

export function svgText(src: string): string | null {
  const m = /^data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)$/.exec(src);
  if (!m) return null;
  try { return b64ToUtf8(m[1]!); } catch { return null; }
}

/**
 * 讀書稿檔時的防線（不依賴 DOM）：SVG data URL 只要含腳本、事件屬性、外部連結或嵌入 HTML 一律拒收。
 * 匯入時已經過 sanitizeSvg，正常的書稿不會被擋。
 */
export function isSafeSvgDataUrl(src: string): boolean {
  const text = svgText(src);
  if (text === null) return false;
  if (/<\s*(script|foreignObject|iframe|embed|object)\b/i.test(text)) return false;
  if (/\son[a-z]+\s*=/i.test(text)) return false;
  if (/javascript:|@import/i.test(text)) return false;
  for (const m of text.matchAll(/(?:href|src)\s*=\s*["']([^"']*)["']/gi)) {
    const v = m[1]!.trim();
    if (!v.startsWith('#') && !SAFE_IMAGE_HREF.test(v)) return false;
  }
  // 序列化後屬性裡的引號是實體，先還原再判斷
  return !hasExternalUrl(text.replace(/&quot;|&#34;|&#x22;/gi, '"').replace(/&apos;|&#39;|&#x27;/gi, "'"));
}

/** 輸出路徑對向量圖的處理：給圖片面板與輸出對話框提示。 */
export const OUTPUT_PATHS: { id: string; label: string; vector: boolean; note: string }[] = [
  { id: 'pdf', label: '正文 PDF（列印另存）', vector: true, note: 'SVG 以向量寫入；含濾鏡效果的部分可能被瀏覽器點陣化。' },
  { id: 'epub', label: 'EPUB 電子書', vector: false, note: 'SVG 與 WebP 轉成高解析度 PNG（白底），各種閱讀器都能顯示；PNG、JPEG 原樣放入。' },
  { id: 'cmyk', label: '點陣 CMYK 交印 PDF（封面）', vector: false, note: '整頁點陣化，不含正文向量圖。' },
];
