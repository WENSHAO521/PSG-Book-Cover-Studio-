import type { GlyphSpec } from './spec';

/**
 * 書名造型（F 系列）的排字計算：給字數與版式的 GlyphSpec，算出每個字格的位置與大小（B5 毫米）。
 * 純函式，不碰 DOM，方便測試；畫面由 render.tsx 的 Glyphs 依結果擺字。
 */

export interface GlyphLayout {
  /** 字格邊長（毫米） */
  s: number;
  /** 每個字格的左上角 */
  cells: { x: number; y: number }[];
  /** 直排（標點用直排字形） */
  v: boolean;
  /** 實際用的造型（縮到最小字格以下時會退回 cols 或 rows） */
  mode: GlyphSpec['mode'];
}

const MIN = 9;

/** 依對齊方式，把長度 len 的內容放進 [a, a+span] */
const place = (a: number, span: number, len: number, al: 'start' | 'center' | 'end') => (al === 'start' ? a : al === 'end' ? a + span - len : a + (span - len) / 2);
const h2 = (al?: 'left' | 'center' | 'right') => (al === 'left' ? 'start' : al === 'right' ? 'end' : al === 'center' ? 'center' : undefined);
const v2 = (al?: 'top' | 'center' | 'bottom') => (al === 'top' ? 'start' : al === 'bottom' ? 'end' : al === 'center' ? 'center' : undefined);

/** 直排分欄：選讓字格最大的欄數（同大小取較少欄）。 */
function cols(n: number, G: GlyphSpec, sMax: number, stg: number): GlyphLayout {
  const B = G.box;
  const gap = G.gap ?? 0.12;
  const kMax = Math.max(1, Math.min(n, G.maxLines ?? n));
  let best = { k: Math.min(kMax, Math.max(1, G.minLines ?? 1)), s: 0 };
  for (let k = Math.min(kMax, Math.max(1, G.minLines ?? 1)); k <= kMax; k++) {
    const per = Math.ceil(n / k);
    const st = k > 1 ? stg : 0;
    const s = Math.min(sMax, B.h / (per + st), B.w / (k + (k - 1) * gap));
    if (s > best.s + 0.01) best = { k, s };
  }
  const { k, s } = best;
  const per = Math.ceil(n / k);
  const st = k > 1 ? stg : 0;
  const rtl = G.rtl ?? true;
  const wt = k * s + (k - 1) * gap * s;
  const ht = (per + st) * s;
  const x0 = place(B.x, B.w, wt, h2(G.align) ?? (rtl ? 'end' : 'start'));
  const y0 = place(B.y, B.h, ht, v2(G.valign) ?? 'start');
  const cells = Array.from({ length: n }, (_, i) => {
    const j = Math.floor(i / per);
    const r = i % per;
    const cx = rtl ? x0 + wt - s - j * s * (1 + gap) : x0 + j * s * (1 + gap);
    return { x: cx, y: y0 + (j % 2 ? st * s : 0) + r * s };
  });
  return { s, cells, v: true, mode: 'cols' };
}

/** 橫排分行。 */
function rows(n: number, G: GlyphSpec, sMax: number, stg: number): GlyphLayout {
  const B = G.box;
  const gap = G.gap ?? 0.12;
  const kMax = Math.max(1, Math.min(n, G.maxLines ?? n));
  let best = { k: Math.min(kMax, Math.max(1, G.minLines ?? 1)), s: 0 };
  for (let k = Math.min(kMax, Math.max(1, G.minLines ?? 1)); k <= kMax; k++) {
    const per = Math.ceil(n / k);
    const st = k > 1 ? stg : 0;
    const s = Math.min(sMax, B.w / (per + st), B.h / (k + (k - 1) * gap));
    if (s > best.s + 0.01) best = { k, s };
  }
  const { k, s } = best;
  const per = Math.ceil(n / k);
  const st = k > 1 ? stg : 0;
  const wt = (per + st) * s;
  const ht = k * s + (k - 1) * gap * s;
  const x0 = place(B.x, B.w, wt, h2(G.align) ?? 'start');
  const y0 = place(B.y, B.h, ht, v2(G.valign) ?? 'start');
  const cells = Array.from({ length: n }, (_, i) => {
    const j = Math.floor(i / per);
    const r = i % per;
    return { x: x0 + (j % 2 ? st * s : 0) + r * s, y: y0 + j * s * (1 + gap) };
  });
  return { s, cells, v: false, mode: 'rows' };
}

/**
 * 階梯：一階一字（書名長時一階兩三字，最多 maxLines 階，預設 6），由左上斜落到右下；
 * 階與階縱向不重疊，橫向至少錯開半個字。
 */
function stair(n: number, G: GlyphSpec, sMax: number): GlyphLayout {
  const B = G.box;
  const chunk = Math.ceil(n / Math.min(n, G.maxLines ?? 6));
  const steps = Math.ceil(n / chunk);
  const s = Math.min(sMax, B.h / steps, B.w / (chunk + 0.5 * (steps - 1)));
  const dx = steps > 1 ? (B.w - chunk * s) / (steps - 1) : 0;
  const dy = steps > 1 ? Math.min((B.h - s) / (steps - 1), s * 1.6) : 0;
  const x0 = steps > 1 ? B.x : B.x + (B.w - n * s) / 2;
  const cells = Array.from({ length: n }, (_, i) => {
    const k = Math.floor(i / chunk);
    return { x: x0 + k * dx + (i % chunk) * s, y: B.y + k * dy };
  });
  return { s, cells, v: false, mode: 'stair' };
}

/** 對角：前半在左上、後半在右下。 */
function split(n: number, G: GlyphSpec, sMax: number): GlyphLayout {
  const B = G.box;
  const a = Math.ceil(n / 2);
  const b = n - a;
  const v = (G.dir ?? 'v') === 'v';
  const s = v ? Math.min(sMax, B.h / a, B.w / 2) : Math.min(sMax, B.w / a, B.h / 2);
  const cells = Array.from({ length: n }, (_, i) => {
    if (i < a) return v ? { x: B.x, y: B.y + i * s } : { x: B.x + i * s, y: B.y };
    const r = i - a;
    return v ? { x: B.x + B.w - s, y: B.y + B.h - (b - r) * s } : { x: B.x + B.w - (b - r) * s, y: B.y + B.h - s };
  });
  return { s, cells, v, mode: 'split' };
}

export function glyphLayout(n: number, G: GlyphSpec, sMax: number): GlyphLayout {
  if (n <= 0) return { s: 0, cells: [], v: false, mode: G.mode };
  const stg = G.stagger ?? 0;
  const min = G.min ?? MIN;
  const lay = G.mode === 'cols' ? cols(n, G, sMax, stg) : G.mode === 'rows' ? rows(n, G, sMax, stg) : G.mode === 'stair' ? stair(n, G, sMax) : split(n, G, sMax);
  if (lay.s >= min) return lay;
  if (G.mode === 'cols' || G.mode === 'rows') {
    // 容量規則：長書名縮到最小字格以下時，同一個框裡先多排一到兩行（欄），字格較大就採用，
    // 免得書名縮到跟作者、副書名一樣大，層次倒塌
    const more = { ...G, maxLines: (G.maxLines ?? n) + 2 };
    const alt = G.mode === 'cols' ? cols(n, more, sMax, stg) : rows(n, more, sMax, stg);
    return alt.s > lay.s + 0.01 ? alt : lay;
  }
  // 長書名：退回一般分欄（直排造型）或分行（橫排造型），不錯落
  const F = { ...G, box: G.fallback ?? G.box, align: undefined, valign: undefined, maxLines: undefined, minLines: undefined };
  return G.mode === 'split' && (G.dir ?? 'v') === 'v' ? cols(n, F, sMax, 0) : rows(n, F, sMax, 0);
}

/** 點題字的索引（預設第三字；書名不足三字取最後一字）。 */
export function hiIndex(n: number, at?: number): number {
  if (n <= 0) return -1;
  const i = at === undefined ? (n >= 3 ? 2 : n - 1) : at < 0 ? n + at : at;
  return Math.max(0, Math.min(n - 1, i));
}
