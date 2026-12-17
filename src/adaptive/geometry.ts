/**
 * Adaptive Geometry：開本、版心、安全區與矩形運算。
 * 全部以毫米為單位，原點在成品（淨尺寸）左上角，x 向右、y 向下。
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Sides {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Trim {
  W: number;
  H: number;
}

export const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
export const right = (r: Rect) => r.x + r.w;
export const bottom = (r: Rect) => r.y + r.h;
export const area = (r: Rect) => Math.max(0, r.w) * Math.max(0, r.h);
export const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** 四邊相同或各邊不同的內縮距離。 */
export const sides = (s: number | Partial<Sides>): Sides =>
  typeof s === 'number' ? { top: s, right: s, bottom: s, left: s } : { top: s.top ?? 0, right: s.right ?? 0, bottom: s.bottom ?? 0, left: s.left ?? 0 };

/** 向內縮（負值向外擴）；縮過頭時寬高為 0，不會變負。 */
export function inset(r: Rect, s: number | Partial<Sides>): Rect {
  const d = sides(s);
  return { x: r.x + d.left, y: r.y + d.top, w: Math.max(0, r.w - d.left - d.right), h: Math.max(0, r.h - d.top - d.bottom) };
}

export function intersection(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const r = Math.min(right(a), right(b));
  const bt = Math.min(bottom(a), bottom(b));
  return r > x && bt > y ? { x, y, w: r - x, h: bt - y } : null;
}

export function union(rs: readonly Rect[]): Rect | null {
  if (!rs.length) return null;
  const x = Math.min(...rs.map((r) => r.x));
  const y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map(right)) - x, h: Math.max(...rs.map(bottom)) - y };
}

/** b 是否完全在 a 裡（容差 tol 毫米）。 */
export const contains = (a: Rect, b: Rect, tol = 0) =>
  b.x >= a.x - tol && b.y >= a.y - tol && right(b) <= right(a) + tol && bottom(b) <= bottom(a) + tol;

/** b 超出 a 的最大距離（毫米）；完全在內為 0 或負值（離邊最近的距離取負）。 */
export function outsideBy(a: Rect, b: Rect): number {
  return Math.max(a.x - b.x, right(b) - right(a), a.y - b.y, bottom(b) - bottom(a));
}

/** 成品頁面（淨尺寸）。 */
export const pageRect = (t: Trim): Rect => ({ x: 0, y: 0, w: t.W, h: t.H });

/**
 * 版心：成品頁面扣掉頁邊距。odd/even 用於書口、訂口互換（左翻的奇數頁訂口在左）。
 * margins.left/right 為「訂口／書口」時傳 inner/outer。
 */
export function textBlock(t: Trim, m: { top: number; bottom: number; inner: number; outer: number }, page: 'recto' | 'verso' = 'recto', rightBound = false): Rect {
  // 左翻：右頁（奇數頁）訂口在左；右翻相反
  const innerLeft = (page === 'recto') !== rightBound;
  return inset(pageRect(t), { top: m.top, bottom: m.bottom, left: innerLeft ? m.inner : m.outer, right: innerLeft ? m.outer : m.inner });
}

/** 安全印刷區：成品四邊各內縮 safe 毫米（可各邊不同，例如靠書脊、書槽一側較寬）。 */
export const safeArea = (t: Trim, safe: number | Partial<Sides> = 3) => inset(pageRect(t), safe);

/**
 * 開本比例係數：與設計基準開本相比，取寬、高比較小的一邊，限制在 [lo, hi]。
 * 只用來放大或縮小「最大字級」等上限，版面位置仍由各母版按比例或邊距決定。
 */
export function trimScale(t: Trim, base: Trim, lo = 0.8, hi = 1.2): number {
  const k = Math.min(t.W / base.W, t.H / base.H);
  return Math.round(Math.min(hi, Math.max(lo, k)) * 1000) / 1000;
}

/** 開本形狀分類：極窄（高寬比 > 1.6）、極寬（< 1.2）、一般。 */
export function trimShape(t: Trim): 'narrow' | 'wide' | 'regular' {
  const r = t.H / t.W;
  if (r > 1.6) return 'narrow';
  if (r < 1.2) return 'wide';
  return 'regular';
}
