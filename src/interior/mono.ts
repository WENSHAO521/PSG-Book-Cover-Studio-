import { svgDataUrl, svgText } from '../core/imageAssets';
import { pageListMatcher } from './overlays';

/**
 * 正文 PDF 的黑白輸出（全黑白、彩色黑白混合）。
 *
 * 各款模板的顏色寫在 template.css、共用樣式、行內變數（配色、古籍版框）與頁面 HTML 裡，
 * 這裡不逐款改模板，而是在輸出時把「顏色」換成中性的黑與灰：
 * - 有色彩的深色（主色、色線、色塊）→ 純黑；接近黑的字 → 純黑（印廠與 PDF 檢查軟體只要 RGB 三值不等就算彩色，
 *   和式縱書的暖黑字 #1c1917 就是這樣被判成彩色）。
 * - 其他顏色換成同亮度的灰（淺色底、淡灰字保留層次），RGB 三值相等。
 * - 紙色與章首頁的設計底色改成白：黑白頁不印底色。
 * - 圖片轉灰階。
 *
 * 做法：monoStylesheet() 依目前載入的樣式表，為每條含顏色的規則產生一條同權重、排在最後的規則，
 * 只在 .ip-mono（黑白頁）裡生效，所以模板以後新增或改色也會自動跟上；混合輸出時只有選成黑白的頁加 .ip-mono。
 * 本檔是純函式（顏色換算、選擇器、頁面 HTML），讀樣式表與找彩色頁在 monoDom.ts。
 */

/** 輸出色彩：原色、全黑白、彩色黑白混合 */
export type ColorOutput = 'color' | 'mono' | 'mixed';
export const COLOR_OUTPUTS: { id: ColorOutput; name: string; detail: string }[] = [
  { id: 'color', name: '原色', detail: '照模板與配色輸出' },
  { id: 'mono', name: '全黑白', detail: '每一頁都只用黑與灰，蓋掉模板的顏色與紙色' },
  { id: 'mixed', name: '彩色黑白混合', detail: '自動找出有顏色的頁，勾選要保留彩色的，其餘轉黑白' },
];

/** 黑白頁的 class（加在 .ip-page 與包住它的 .ip-sheet 上） */
export const MONO_CLASS = 'ip-mono';
/** 黑白頁一律不印的底色變數 */
export const PAPER_VARS = ['--ip-paper-color', '--ip-opening-paper-color'];

export type Rgba = [number, number, number, number];

const NAMED: Record<string, string> = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500',
  purple: '#800080', gray: '#808080', grey: '#808080', silver: '#c0c0c0', maroon: '#800000', navy: '#000080', teal: '#008080',
  olive: '#808000', lime: '#00ff00', aqua: '#00ffff', cyan: '#00ffff', fuchsia: '#ff00ff', magenta: '#ff00ff', brown: '#a52a2a',
  crimson: '#dc143c', firebrick: '#b22222', darkred: '#8b0000', indianred: '#cd5c5c', tomato: '#ff6347', coral: '#ff7f50',
  gold: '#ffd700', goldenrod: '#daa520', darkgoldenrod: '#b8860b', tan: '#d2b48c', beige: '#f5f5dc', ivory: '#fffff0',
  linen: '#faf0e6', wheat: '#f5deb3', khaki: '#f0e68c', pink: '#ffc0cb', salmon: '#fa8072', orchid: '#da70d6', violet: '#ee82ee',
  indigo: '#4b0082', darkblue: '#00008b', royalblue: '#4169e1', steelblue: '#4682b4', skyblue: '#87ceeb', slategray: '#708090',
  slategrey: '#708090', darkslategray: '#2f4f4f', darkslategrey: '#2f4f4f', darkgreen: '#006400', forestgreen: '#228b22',
  seagreen: '#2e8b57', darkgray: '#a9a9a9', darkgrey: '#a9a9a9', lightgray: '#d3d3d3', lightgrey: '#d3d3d3', dimgray: '#696969',
  dimgrey: '#696969', gainsboro: '#dcdcdc', whitesmoke: '#f5f5f5', snow: '#fffafa', ghostwhite: '#f8f8ff', floralwhite: '#fffaf0',
  oldlace: '#fdf5e6', antiquewhite: '#faebd7', papayawhip: '#ffefd5', cornsilk: '#fff8dc', seashell: '#fff5ee', lavender: '#e6e6fa',
  mintcream: '#f5fffa', honeydew: '#f0fff0', aliceblue: '#f0f8ff', azure: '#f0ffff', sienna: '#a0522d', chocolate: '#d2691e',
  peru: '#cd853f', saddlebrown: '#8b4513', rebeccapurple: '#663399', darkorange: '#ff8c00', midnightblue: '#191970',
};
const NAMED_RE = new RegExp(`(^|[\\s,(])(${Object.keys(NAMED).join('|')})(?=$|[\\s,)/;])`, 'gi');

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const hexRgba = (h: string): Rgba | null => {
  const s = h.replace(/^(#|%23)/i, '');
  const full = s.length <= 4 ? [...s].map((c) => c + c).join('') : s;
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(full)) return null;
  const v = (i: number) => parseInt(full.slice(i, i + 2), 16);
  return [v(0), v(2), v(4), full.length === 8 ? v(6) / 255 : 1];
};
const num = (t: string, scale: number) => (t.endsWith('%') ? (parseFloat(t) / 100) * scale : parseFloat(t));
const hslRgb = (h: number, s: number, l: number): [number, number, number] => {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
};

/** 讀一個 CSS 顏色（#hex、rgb()、hsl()、color(srgb …)、常用色名）；讀不懂回傳 null */
export function parseColor(text: string): Rgba | null {
  const t = text.trim().toLowerCase();
  if (t === 'transparent') return [0, 0, 0, 0];
  if (t.startsWith('#') || t.startsWith('%23')) return hexRgba(t);
  if (NAMED[t]) return hexRgba(NAMED[t]!);
  const m = /^(rgba?|hsla?|color)\((.*)\)$/.exec(t);
  if (!m) return null;
  let body = m[2]!.trim();
  if (m[1] === 'color') {
    if (!body.startsWith('srgb ')) return null;
    body = body.slice(5);
  }
  const [main, slash] = body.split('/');
  const parts = main!.split(/[\s,]+/).filter(Boolean);
  if (parts.length < 3) return null;
  let alpha = slash !== undefined ? num(slash.trim(), 1) : parts[3] !== undefined ? num(parts[3], 1) : 1;
  if (!Number.isFinite(alpha)) alpha = 1;
  let rgb: [number, number, number];
  if (m[1] === 'color') rgb = [num(parts[0]!, 1) * 255, num(parts[1]!, 1) * 255, num(parts[2]!, 1) * 255];
  else if (m[1]!.startsWith('hsl')) rgb = hslRgb(parseFloat(parts[0]!), num(parts[1]!, 1), num(parts[2]!, 1));
  else rgb = [num(parts[0]!, 255), num(parts[1]!, 255), num(parts[2]!, 255)];
  if (rgb.some((v) => !Number.isFinite(v))) return null;
  return [clamp(rgb[0], 0, 255), clamp(rgb[1], 0, 255), clamp(rgb[2], 0, 255), clamp(alpha)];
}

/** 色彩度：RGB 最大值與最小值的差（0–255）；0 是中性灰 */
export const chromaOf = (c: Rgba) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** 與原色同亮度（相對亮度）的灰，0–1 */
export const grayOf = (c: Rgba) => gam(0.2126 * lin(c[0] / 255) + 0.7152 * lin(c[1] / 255) + 0.0722 * lin(c[2] / 255));

/** 看得出顏色的門檻：低於這個色彩度的淺灰、暖黑視為中性 */
export const VISIBLE_CHROMA = 20;

/** 一個顏色的黑白版：有色彩的深色與接近黑的灰 → 純黑，其餘換成同亮度的中性灰（RGB 三值相等） */
export function monoRgba(c: Rgba): Rgba {
  const g = grayOf(c);
  const v = (chromaOf(c) >= 12 && g < 0.5) || g < 0.2 ? 0 : Math.round(g * 255);
  return [v, v, v, c[3]];
}

const hex2 = (v: number) => v.toString(16).padStart(2, '0');
export const formatRgba = (c: Rgba) => (c[3] >= 1 ? `#${hex2(c[0])}${hex2(c[1])}${hex2(c[2])}` : `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${+c[3].toFixed(3)})`);

const FUNC_RE = /\b(rgba?|hsla?|color)\(\s*(?:srgb\s+)?[-\d.%\s,/]+\)/gi;
const HEX_RE = /(url\(\s*['"]?)?(#|%23)([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z_-])/gi;

/**
 * 把一段 CSS 值裡的顏色都換成黑白版。
 * named：連色名（red、navy…）也換；字體名稱之類的值不要開（"Red Hat" 不是顏色）。
 * 引號裡的文字不動，但 SVG data URL 裡的 %23rrggbb 會換（古籍版框的底圖就是這樣帶顏色的）。
 */
export function monoValue(value: string, named = false): string {
  const swap = (m: string) => {
    const c = parseColor(m);
    if (!c) return m;
    const out = formatRgba(monoRgba(c));
    return m.startsWith('%23') ? out.replace('#', '%23') : out;
  };
  let out = value.replace(FUNC_RE, (m) => swap(m)).replace(HEX_RE, (m, url: string | undefined) => (url ? m : swap(m)));
  if (named) out = out.replace(/("[^"]*"|'[^']*')|(^|[\s,(])([a-z]+)(?=$|[\s,)/;])/gi, (m, quoted: string | undefined, lead: string, word: string) => {
    if (quoted || !NAMED[word.toLowerCase()]) return m;
    return lead + formatRgba(monoRgba(hexRgba(NAMED[word.toLowerCase()]!)!));
  });
  return out;
}

/** 值裡出現的所有顏色（找彩色頁用） */
export function colorsIn(value: string): Rgba[] {
  const out: Rgba[] = [];
  for (const m of value.matchAll(FUNC_RE)) { const c = parseColor(m[0]); if (c) out.push(c); }
  for (const m of value.matchAll(HEX_RE)) { if (!m[1]) { const c = parseColor(m[2]! + m[3]!); if (c) out.push(c); } }
  for (const m of value.replace(/"[^"]*"|'[^']*'/g, ' ').matchAll(NAMED_RE)) { const c = parseColor(m[2]!); if (c) out.push(c); }
  return out;
}

/** 會畫出顏色的屬性（全寫成長屬性，與瀏覽器 CSSOM 給的一樣） */
export const COLOR_PROPS = new Set([
  'color', 'background-color', 'background-image', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-block-start-color', 'border-block-end-color', 'border-inline-start-color', 'border-inline-end-color', 'outline-color',
  'column-rule-color', 'text-decoration-color', 'text-emphasis-color', '-webkit-text-fill-color', '-webkit-text-stroke-color',
  'caret-color', 'accent-color', 'fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'box-shadow', 'text-shadow',
  'list-style-image', 'border-image-source', 'mask-image',
]);
/** 可以寫色名的屬性（簡寫也算） */
const NAMED_OK = new Set([...COLOR_PROPS, 'background', 'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-block',
  'border-inline', 'border-block-start', 'border-block-end', 'border-inline-start', 'border-inline-end', 'border-color', 'outline',
  'column-rule', 'text-decoration', 'text-emphasis', 'filter']);

/** 一條宣告的黑白版；不必改（沒有顏色）就回傳 null */
export function monoDeclaration(prop: string, value: string): string | null {
  const p = prop.trim().toLowerCase();
  if (PAPER_VARS.includes(p)) return '#ffffff';
  const custom = p.startsWith('--');
  // 自訂屬性只有整個值是色名時才換色名（避免動到字體堆疊）
  const named = custom ? !!NAMED[value.trim().toLowerCase()] : NAMED_OK.has(p);
  const out = monoValue(value, named);
  return out === value ? null : out;
}

/** 行內 style 字串的黑白版 */
export function monoStyleText(style: string): string {
  return splitTop(style, ';').map((d) => {
    const i = d.indexOf(':');
    if (i < 0) return d;
    const out = monoDeclaration(d.slice(0, i), d.slice(i + 1));
    return out === null ? d : `${d.slice(0, i)}:${out.startsWith(' ') ? '' : ' '}${out}`;
  }).join(';');
}

/** 在最外層（括號、引號之外）切開 */
export function splitTop(text: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0, quote = '', start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = ''; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (ch === sep && depth === 0) { out.push(text.slice(start, i)); start = i + 1; }
  }
  out.push(text.slice(start));
  return out;
}

const PSEUDO_EL = /((?:::?(?:before|after|first-letter|first-line|marker|placeholder|selection|backdrop)|::[a-z-]+(?:\([^)]*\))?))+$/i;
const SCOPE = `:where(.${MONO_CLASS}, .${MONO_CLASS} *)`;

/**
 * 原選擇器 → 只在黑白頁裡生效、權重不變的選擇器：`:is(原選擇器):where(.ip-mono, .ip-mono *)`。
 * 偽元素不能放進 :is()，要拿出來接在後面。
 */
export function monoSelector(selector: string): string {
  return splitTop(selector, ',').map((s) => {
    const sel = s.trim();
    const pe = PSEUDO_EL.exec(sel);
    const base = pe ? sel.slice(0, pe.index).trim() : sel;
    return `:is(${base || '*'})${SCOPE}${pe ? pe[0] : ''}`;
  }).join(', ');
}

/** 祖先上的可繼承顏色：`:where(原選擇器) .ip-mono`，權重只有 .ip-mono 一個 class */
export function monoInheritSelector(selector: string): string | null {
  const parts = splitTop(selector, ',').map((s) => s.trim()).filter((s) => !PSEUDO_EL.test(s));
  return parts.length ? `:where(${parts.join(', ')}) .${MONO_CLASS}` : null;
}

export interface CssDecl { prop: string; value: string; important: boolean }
/** 樣式表的一條規則（或包著規則的 @media / @supports / @container） */
export type CssNode = { selector: string; decls: CssDecl[] } | { at: string; children: CssNode[] };

/** 會繼承的顏色屬性：寫在書本根元素（黑白頁的祖先）上的值，黑白頁本身也要接到黑白版 */
const INHERITED = new Set(['color', 'fill', 'stroke', 'text-emphasis-color', '-webkit-text-fill-color', '-webkit-text-stroke-color', 'caret-color', 'text-shadow', 'list-style-image']);

/**
 * 依樣式表產生黑白頁的覆寫規則（同權重、放在最後）；圖片另外轉灰階。
 * 祖先上的可繼承顏色另外寫成 `:where(原選擇器) .ip-mono`（權重只有一個 class），放在最前面：
 * 黑白頁本身沒有寫顏色時才用得上，頁面自己的規則一律優先。
 */
export function monoStylesheet(nodes: CssNode[]): string {
  const walk = (list: CssNode[]): [string, string] => {
    let inherit = '', main = '';
    for (const n of list) {
      if ('at' in n) {
        const [a, b] = walk(n.children);
        if (a) inherit += `${n.at}{${a}}`;
        if (b) main += `${n.at}{${b}}`;
        continue;
      }
      const colors: string[] = [];
      const vars: string[] = [];
      const all: string[] = [];
      const inherited: string[] = [];
      for (const d of n.decls) {
        const prop = d.prop.trim().toLowerCase();
        const imp = d.important ? ' !important' : '';
        if (prop.startsWith('--')) {
          // 引用其他變數的變數（例如 --cs-color: var(--accent)）在宣告的元素上就算好了，
          // 黑白頁要重新宣告一次，才會用到黑白版的 --accent
          const out = monoDeclaration(prop, d.value);
          if (out !== null || /var\(/i.test(d.value)) vars.push(`${prop}:${out ?? d.value}${imp}`);
          // 頁面自己的變數一律照原值（或黑白版）再寫一次，免得被上面祖先的版本蓋掉
          all.push(`${prop}:${out ?? d.value}${imp}`);
        } else if (COLOR_PROPS.has(prop) && d.value.trim()) {
          // 用 var() 的顏色也照原值重寫一次：維持同權重規則之間原本的先後
          const decl = `${prop}:${monoDeclaration(prop, d.value) ?? d.value}${imp}`;
          colors.push(decl);
          if (INHERITED.has(prop)) inherited.push(decl);
        }
      }
      if (colors.length || all.length) main += `${monoSelector(n.selector)}{${[...all, ...colors].join(';')}}`;
      // 祖先上的變數與可繼承顏色：讓黑白頁本身接到黑白版（權重只有 .ip-mono，頁面自己的規則優先）
      const is = vars.length || inherited.length ? monoInheritSelector(n.selector) : null;
      if (is) inherit += `${is}{${[...vars, ...inherited].join(';')}}`;
    }
    return [inherit, main];
  };
  const [inherit, main] = walk(nodes);
  // 已在 SVG 原始碼裡換成灰階的向量圖不再套濾鏡：Chrome 列印時遇到 filter 會把整張 SVG 點陣化，印出來就糊了
  return `${inherit}${main}.${MONO_CLASS} :is(img:not([${MONO_SVG_ATTR}]), image, video, canvas){filter:grayscale(1) !important}`;
}

/** 書本根元素上的行內變數（配色、古籍版框、紙色）換成黑白版，放到黑白頁上 */
export function monoVars(vars: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(vars)) {
    if (!k.startsWith('--')) continue;
    const m = monoDeclaration(k, v) ?? (/var\(/i.test(v) ? v : null);
    if (m !== null) out[k] = m;
  }
  for (const k of PAPER_VARS) out[k] = '#ffffff';
  return out;
}
export const varsStyle = (vars: Record<string, string>) => Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';');

const ATTR_RE = /(\s(style|fill|stroke|stop-color|flood-color|lighting-color|color)\s*=\s*)("([^"]*)"|'([^']*)')/gi;
const attrEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const attrUnesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** 頁面 HTML 裡的行內顏色（style、SVG 的 fill／stroke…）換成黑白版 */
export function monoInlineColors(html: string): string {
  return html.replace(ATTR_RE, (m, lead: string, name: string, _q: string, dq: string | undefined, sq: string | undefined) => {
    const raw = attrUnesc(dq ?? sq ?? '');
    const out = name.toLowerCase() === 'style' ? monoStyleText(raw) : monoDeclaration(name, raw);
    if (out === null || out === raw) return m;
    return `${lead}"${attrEsc(out)}"`;
  });
}

/** 已在原始碼裡轉成灰階的 SVG 圖片（黑白頁不再對它套 grayscale 濾鏡） */
export const MONO_SVG_ATTR = 'data-ip-mono-svg';

/**
 * 內嵌點陣圖自己的 filter 要和灰階疊加，不能被注入的 image 規則蓋掉、也不能反過來蓋掉灰階：
 * 行內 style 的 filter 宣告前面加上 grayscale(1)；只有 filter 屬性（url(#…)）時搬進行內 style 一併疊加。
 * <style> 裡的 filter 規則沒辦法這樣疊加，交給 svgColorsNeutral 判定、保留外層濾鏡當保險。
 */
function composeImageFilter(tag: string): string {
  const styleM = /\sstyle\s*=\s*("([^"]*)"|'([^']*)')/i.exec(tag);
  const style = styleM ? attrUnesc(styleM[2] ?? styleM[3] ?? '') : null;
  let composed = false;
  const decls = style === null ? [] : splitTop(style, ';').map((d) => {
    const i = d.indexOf(':');
    if (i < 0 || d.slice(0, i).trim().toLowerCase() !== 'filter') return d;
    const value = d.slice(i + 1).trim();
    const imp = /!important\s*$/i.test(value) ? ' !important' : '';
    const bare = value.replace(/!important\s*$/i, '').trim();
    composed = true;
    if (/grayscale\(\s*1(?:\.0+)?\s*\)/i.test(bare)) return d;
    return `${d.slice(0, i)}:grayscale(1)${bare && bare.toLowerCase() !== 'none' ? ` ${bare}` : ''}${imp}`;
  });
  if (!composed) {
    const attrM = /\sfilter\s*=\s*("([^"]*)"|'([^']*)')/i.exec(tag);
    const attr = attrM ? attrUnesc(attrM[2] ?? attrM[3] ?? '').trim() : '';
    if (!attr || attr.toLowerCase() === 'none') return tag;
    decls.push(`filter:grayscale(1) ${attr}`);
    tag = tag.replace(attrM![0], '');
  }
  const next = decls.join(';');
  if (styleM) return tag.replace(styleM[0], ` style="${attrEsc(next)}"`);
  return tag.replace(/\s*\/?>$/, (end) => ` style="${attrEsc(next)}"${end}`);
}

/** SVG 原始碼的黑白版：屬性、行內 style 與 <style> 裡的顏色都換成灰；內嵌的點陣圖仍用濾鏡轉灰（只點陣化那張小圖，本來就是點陣） */
export function monoSvgText(svg: string): string {
  let out = monoInlineColors(svg).replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, open: string, css: string, close: string) =>
    open + css.replace(/([-\w]+)(\s*:\s*)([^;{}]+)/g, (d, prop: string, colon: string, value: string) => {
      const v = monoDeclaration(prop, value);
      return v === null ? d : `${prop}${colon}${v}`;
    }) + close);
  if (/<image\b/i.test(out)) {
    out = out.replace(/<image\b[^>]*>/gi, (tag) => composeImageFilter(tag))
      .replace(/(<svg\b[^>]*>)/i, '$1<style>image{filter:grayscale(1)}</style>');
  }
  return out;
}

const SVG_COLOR_KEYWORDS = new Set(['none', 'transparent', 'currentcolor', 'inherit', 'initial', 'unset', 'revert', 'context-fill', 'context-stroke']);
const SVG_COLOR_ATTR_RE = /\s(fill|stroke|stop-color|flood-color|lighting-color|color)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const SVG_COLOR_DECL_RE = /(?:^|[\s;{"'])(fill|stroke|stop-color|flood-color|lighting-color|color|background-color|background)\s*:\s*([^;{}"']+)/gi;

/** 一個 SVG 顏色值是否已是中性（或不畫色）；讀不懂的值（少見色名、display-p3、var()…）一律算不是 */
function neutralSvgPaint(raw: string): boolean {
  let v = attrUnesc(raw).replace(/!important/i, '').trim().toLowerCase();
  const url = /^url\(\s*['"]?#[^)'"]*['"]?\s*\)\s*/.exec(v);
  if (url) {
    v = v.slice(url[0].length).trim();
    if (!v) return true;
  }
  if (SVG_COLOR_KEYWORDS.has(v)) return true;
  const c = parseColor(v);
  return !!c && chromaOf(c) === 0;
}

/** 一段陰影值（長度與 inset 之外剩下的就是顏色）是否中性；沒寫顏色時跟隨 currentColor，算中性 */
function shadowColorNeutral(part: string): boolean {
  // 只剔除最外層的長度，保留 rgba() 等函式裡的數值與透明度。
  const length = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:px|pt|pc|mm|cm|in|em|rem|ex|ch|vw|vh|vmin|vmax|%)?$/i;
  const rest = splitTop(part.replace(/!important\s*$/i, '').replace(/\s+/g, ' '), ' ')
    .filter((token) => token && !length.test(token) && token.toLowerCase() !== 'inset');
  return !rest.length || (rest.length === 1 && neutralSvgPaint(rest[0]!));
}

/** 逐個讀取完整的 drop-shadow()，遇到無法確認的語法時保留外層灰階。 */
function dropShadowsNeutral(svg: string): boolean {
  const start = /drop-shadow\(/gi;
  while (start.exec(svg)) {
    const from = start.lastIndex;
    let depth = 1, end = from;
    for (; end < svg.length && depth; end++) {
      const ch = svg[end];
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (ch === '"' || ch === "'" || ch === '\\' || (ch === '/' && svg[end + 1] === '*')) return false;
    }
    if (depth || !shadowColorNeutral(svg.slice(from, end - 1))) return false;
    start.lastIndex = end;
  }
  return true;
}

/** 轉換後的 SVG 是否所有畫出來的顏色都已是中性：是才拿掉濾鏡，否則保留濾鏡當保險（寧可點陣化也不要印出彩色） */
export function svgColorsNeutral(svg: string): boolean {
  // 能自己生色的濾鏡基元（feColorMatrix 把黑變紅、feTurbulence、feImage…）：
  // 只看 paint 宣告保證不了輸出中性，保留外層濾鏡。模糊、位移等不生色的不在此列。
  if (/<fe(?:ColorMatrix|ComponentTransfer|Turbulence|Image|Flood|DiffuseLighting|SpecularLighting)\b/i.test(svg)) return false;
  // CSS filter 裡的 sepia 會給中性色上色；hue-rotate/saturate/invert 對中性色仍是中性。
  // SVG 屬性、行內樣式和樣式表都可能間接引用會上色的濾鏡。
  // 略過 CSS 註解後檢查整條濾鏡鏈，包括 url('#…') 後面的函式。
  const filters = svg.replace(/\/\*[\s\S]*?\*\//g, '');
  if (/\bsepia\(\s*(?!0(?:\.0+)?\s*\))/i.test(filters)) return false;
  if (/\bfilter\s*(?::|=\s*["'])[^;{}<>]*\b(?:var|env|attr)\(/i.test(filters)) return false;
  // 陰影的顏色（filter:drop-shadow(… red)、box-shadow、text-shadow）不在 paint 宣告裡：
  // 已知的色名在轉換時換成灰，換不掉的（dodgerblue、var()…）保留外層濾鏡。
  if (!dropShadowsNeutral(svg)) return false;
  for (const m of svg.matchAll(/(?:^|[\s;{"'])(?:box-shadow|text-shadow)\s*:\s*([^;{}"']+)/gi))
    for (const part of splitTop(m[1]!, ',')) if (!shadowColorNeutral(part)) return false;
  for (const m of svg.matchAll(SVG_COLOR_ATTR_RE)) if (!neutralSvgPaint(m[2] ?? m[3] ?? '')) return false;
  for (const m of svg.matchAll(SVG_COLOR_DECL_RE)) if (!neutralSvgPaint(m[2]!)) return false;
  // 內嵌點陣圖的灰階靠注入的 image 規則與行內疊加；<style> 裡另有 filter 規則可能蓋掉注入的規則，
  // 行內 filter 沒疊到 grayscale(1)（或用了 var()，算不出來時整條宣告失效）也一樣，都保留外層濾鏡。
  if (/<image\b/i.test(svg)) {
    const authorCss = svg.replace(/<style>image\{filter:grayscale\(1\)\}<\/style>/g, '');
    for (const m of authorCss.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) if (/(?:^|[;{])\s*filter\s*:/i.test(m[1]!)) return false;
    for (const m of svg.matchAll(/<image\b[^>]*>/gi)) {
      const styleM = /\sstyle\s*=\s*("([^"]*)"|'([^']*)')/i.exec(m[0]);
      const style = styleM ? attrUnesc(styleM[2] ?? styleM[3] ?? '') : '';
      const filter = splitTop(style, ';').map((d) => d.trim()).find((d) => /^filter\s*:/i.test(d));
      if (filter && (!/grayscale\(\s*1(?:\.0+)?\s*\)/i.test(filter) || /\b(?:var|env|attr)\(/i.test(filter))) return false;
    }
  }
  return true;
}

const SVG_IMG_RE = /<img\b([^>]*?)\ssrc="(data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+)"([^>]*)>/gi;

/** 頁面 HTML 裡的 SVG 圖片換成黑白版的向量圖，取代會讓列印點陣化的濾鏡 */
export function monoSvgImages(html: string): string {
  return html.replace(SVG_IMG_RE, (m, before: string, src: string, after: string) => {
    const text = svgText(src);
    if (text === null) return m;
    const mono = monoSvgText(text);
    return `<img${before} src="${svgDataUrl(mono)}"${svgColorsNeutral(mono) ? ` ${MONO_SVG_ATTR}=""` : ''}${after}>`;
  });
}

/** 把一頁（或包著頁面的 .ip-sheet）的 HTML 變成黑白頁：最外層加 .ip-mono 與黑白變數，行內顏色換掉 */
export function monoPageHTML(html: string, vars: Record<string, string>): string {
  const extra = varsStyle(vars);
  const marked = html.replace(/^(\s*<div\b)([^>]*)>/, (_m, open: string, attrs: string) => {
    let a = /\sclass="/.test(attrs) ? attrs.replace(/\sclass="([^"]*)"/, (_c, cls: string) => ` class="${cls} ${MONO_CLASS}"`) : `${attrs} class="${MONO_CLASS}"`;
    a = /\sstyle="/.test(a) ? a.replace(/\sstyle="([^"]*)"/, (_s, st: string) => ` style="${st}${st.trim() && !st.trim().endsWith(';') ? ';' : ''}${attrEsc(extra)}"`) : `${a} style="${attrEsc(extra)}"`;
    return `${open}${a}>`;
  });
  // 先換 SVG 圖片：data URL 是 base64，不會被行內顏色的替換碰到
  return monoInlineColors(monoSvgImages(marked));
}

/** 混合輸出時一頁的顏色分類 */
export type ColorGroup = 'opening' | 'image' | 'accent';
export const COLOR_GROUPS: { id: ColorGroup; name: string; detail: string; keep: boolean }[] = [
  { id: 'opening', name: '章首頁、編首頁', detail: '章名頁的色塊、底色、插畫', keep: true },
  { id: 'image', name: '彩色圖片頁', detail: '有彩色照片或圖表的頁', keep: true },
  { id: 'accent', name: '其他有顏色的頁', detail: '正文裡的色字、色線、色框', keep: false },
];

/** 一頁找到的顏色（monoDom.scanColorPages 量出來的） */
export interface PageColor {
  index: number;
  folio: string;
  /** 章首、編首頁 */
  opening: boolean;
  /** 非圖片元素裡最大的色彩度（0–255） */
  chroma: number;
  /** 有彩色圖片 */
  image: boolean;
}

/** 一頁屬於哪一組；中性（看不出顏色）的頁回傳 null */
export function colorGroupOf(p: PageColor): ColorGroup | null {
  if (p.opening && (p.chroma >= 6 || p.image)) return 'opening';
  if (p.image) return 'image';
  if (p.chroma >= VISIBLE_CHROMA) return 'accent';
  return null;
}

/** 頁碼清單縮寫：1, 3–5, 9 */
export function compactFolios(folios: string[]): string {
  const out: string[] = [];
  let run: [number, number, string, string] | null = null;
  const flush = () => { if (run) out.push(run[0] === run[1] ? run[2] : `${run[2]}–${run[3]}`); run = null; };
  for (const f of folios) {
    const n = /^\d+$/.test(f) ? Number(f) : NaN;
    if (run && Number.isFinite(n) && n === run[1] + 1) { run[1] = n; run[3] = f; continue; }
    flush();
    if (Number.isFinite(n)) run = [n, n, f, f];
    else out.push(f);
  }
  flush();
  return out.join(', ');
}

/** 輸出對話框裡的色彩設定 */
export interface ColorOutputState {
  mode: ColorOutput;
  /** 混合輸出：各組是否保留彩色 */
  keep: Record<ColorGroup, boolean>;
  /** 混合輸出：自己指定保留彩色的頁（留空＝依上方勾選） */
  custom: string;
  /** 找彩色頁的結果；key 是當時的頁面與樣式 */
  scan?: { key: string; pages: PageColor[] };
}
export const initialColorOutput = (): ColorOutputState => ({
  mode: 'color',
  keep: Object.fromEntries(COLOR_GROUPS.map((g) => [g.id, g.keep])) as Record<ColorGroup, boolean>,
  custom: '',
});

/**
 * 自己指定的彩色頁。全套多冊時，「2:15」「2:3-5」只算第 2 冊；沒寫冊號的頁碼每冊都算
 * （畫面上多冊的頁碼也寫成「冊:頁」）。
 */
export function customPages(text: string, volumeCount: number): (volume: number, page: { index: number; folio: string }) => boolean {
  const all: string[] = [];
  const per = new Map<number, string[]>();
  for (const t of text.split(/[,，、;；\s]+/).filter(Boolean)) {
    const m = volumeCount > 1 ? /^(\d+)[:：](.+)$/.exec(t) : null;
    if (!m) { all.push(t); continue; }
    const v = Number(m[1]) - 1;
    per.set(v, [...(per.get(v) ?? []), m[2]!]);
  }
  const everyVolume = all.length ? pageListMatcher(all.join(',')) : null;
  const byVolume = new Map([...per].map(([v, list]) => [v, pageListMatcher(list.join(','))]));
  return (volume, page) => !!everyVolume?.(page) || !!byVolume.get(volume)?.(page);
}

/**
 * 每一頁要不要轉黑白。pages 是各冊的頁（全套一次輸出時有好幾冊），掃描結果的 index 是攤平後的序號。
 * 混合輸出還沒找完彩色頁時先全部保留原色（輸出按鈕會等找完才開放）；找完後，沒有列為彩色的頁都轉黑白。
 */
export function monoDecider(state: ColorOutputState, volumes: { pages: { folio: string }[] }[]): (volume: number, index: number) => boolean {
  if (state.mode === 'color') return () => false;
  if (state.mode === 'mono') return () => true;
  const offsets: number[] = [];
  let n = 0;
  for (const v of volumes) { offsets.push(n); n += v.pages.length; }
  const custom = state.custom.trim() ? customPages(state.custom, volumes.length) : null;
  const groups = new Map((state.scan?.pages ?? []).map((p) => [p.index, colorGroupOf(p)]));
  return (volume, index) => {
    const page = volumes[volume]?.pages[index];
    if (!page) return false;
    if (custom) return !custom(volume, { index, folio: page.folio });
    const flat = (offsets[volume] ?? 0) + index;
    if (!groups.has(flat)) return !!state.scan;
    const g = groups.get(flat);
    return !(g && state.keep[g]);
  };
}
