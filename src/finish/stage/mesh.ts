import type { BookBox } from '../mockup';

/**
 * 立體翻頁（成品樣張的可旋轉立體書）的幾何：由書本尺寸與開合狀態算出三角形網格，不碰畫布與 WebGL，可單獨測試。
 *
 * 剖面座標（毫米）：書平放、封面朝上時，x 從書脊往切口、z 往上；書脊方向（天頭到地腳）是 y，天頭為 +y。
 * 先算左翻的書；右翻的書最後把 x 取負、貼圖左右座標取反，貼圖內容本身不鏡射。
 *
 * 開合狀態：cover 是封面掀開的程度（0 闔上、1 攤平在桌面），turned 是已翻過去的書頁比例。
 * 書頁翻過去時，書脊跟著從直立慢慢躺平再立到另一側，兩邊書頁從書溝弧形升起，書口自然成斜面。
 */

export type Pt = [number, number];
export type Vec3 = [number, number, number];

/** 材質：封面各面與內頁用貼圖，其餘用單色或書口的紙層紋理。 */
export type Part =
  | 'front' | 'back' | 'spine' | 'frontFlap' | 'backFlap'
  | 'board' | 'inside' | 'edge'
  | 'left' | 'right' | 'leafFront' | 'leafBack';

/** 一種材質的三角形：每個頂點 9 個數（位置 3、法線 3、貼圖座標 2、環境遮蔽 1）。 */
export interface Batch {
  part: Part;
  data: number[];
}
export const STRIDE = 9;

export interface BookState {
  /** 0 立放，1 平放 */
  pose: number;
  /** 0 闔上，1 封面攤平 */
  cover: number;
  /** 已翻過去的書頁比例（0 到 1） */
  turned: number;
  /** 正在翻的一張書頁：0 在右邊書頁上，1 落到左邊；沒有時為 null */
  leaf: number | null;
}

export interface BookShape {
  box: BookBox;
  /** 前後勒口寬（毫米），沒有時為 0 */
  frontFlap: number;
  backFlap: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const add = (p: Pt, d: Pt, k = 1): Pt => [p[0] + d[0] * k, p[1] + d[1] * k];
const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/** 書芯尺寸：厚度扣掉封面（或書殼）兩層材料，精裝另扣飄口。 */
export function blockOf(b: BookBox) {
  const thick = Math.max(0.6, b.t - 2 * b.board);
  return { thick, width: Math.max(10, b.w - b.board - b.square), height: Math.max(10, b.h - 2 * b.square) };
}

/** 書脊、封面、封底在剖面上的位置與方向。 */
export interface Section {
  /** 書脊內側的兩端：靠封底、靠封面 */
  back: Pt;
  front: Pt;
  /** 沿書脊由封底往封面的單位向量，以及由書脊指向書芯的單位向量 */
  dir: Pt;
  into: Pt;
  /** 封底、封面從書脊往切口的單位向量 */
  backDir: Pt;
  frontDir: Pt;
  thick: number;
}

export function sectionOf(b: BookBox, s: Pick<BookState, 'cover' | 'turned'>): Section {
  const { thick } = blockOf(b);
  const phi = Math.PI * Math.min(1, Math.max(0, s.turned));
  const dir: Pt = [-Math.sin(phi), Math.cos(phi)];
  const into: Pt = [Math.cos(phi), Math.sin(phi)];
  const cz = (thick / 2) * Math.abs(Math.cos(phi));
  const back: Pt = add([0, cz], dir, -thick / 2);
  const front: Pt = add([0, cz], dir, thick / 2);
  const w = b.w - b.board;
  const slope = (z: number) => Math.asin(Math.min(0.9, Math.max(0, z) / w));
  const beta = slope(back[1]);
  const open = Math.PI + slope(front[1]);
  const theta = open * Math.min(1, Math.max(0, s.cover));
  return { back, front, dir, into, backDir: [Math.cos(beta), -Math.sin(beta)], frontDir: [Math.cos(theta), Math.sin(theta)], thick };
}

const CURVE = 12;
const FLAT = 8;

/**
 * 一張書頁靜置時的剖面曲線：從書脊上的裝訂點出發，先順著書脊的法線方向升起，再彎平、貼著封面方向鋪到切口。
 * 整條曲線長度固定等於書頁寬，所以疊得越高的書頁切口越往內縮，書口會是斜的。
 */
export function restCurve(start: Pt, into: Pt, along: Pt, up: Pt, height: number, hinge: Pt, length: number): Pt[] {
  const rel: Pt = [start[0] - hinge[0], start[1] - hinge[1]];
  const a0 = rel[0] * along[0] + rel[1] * along[1];
  const b0 = rel[0] * up[0] + rel[1] * up[1];
  const na = into[0] * along[0] + into[1] * along[1];
  // 往回折的書頁（書剛翻開或快翻完時）在書溝留一個很小的彎
  const r = Math.max(Math.abs(height - b0), 0.8 * (1 - na) * 0.5, 1e-3);
  const at = (a: number, z: number): Pt => [hinge[0] + along[0] * a + up[0] * z, hinge[1] + along[1] * a + up[1] * z];
  const k = 0.95 * r;
  const end = a0 + 2.4 * r;
  const p1 = add(start, into, k), p2 = at(end - 1.2 * r, height), p3 = at(end, height);
  const pts: Pt[] = [];
  let len = 0;
  for (let i = 0; i <= CURVE; i++) {
    const t = i / CURVE, u = 1 - t;
    const c = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const;
    const q: Pt = [
      c[0] * start[0] + c[1] * p1[0] + c[2] * p2[0] + c[3] * p3[0],
      c[0] * start[1] + c[1] * p1[1] + c[2] * p2[1] + c[3] * p3[1],
    ];
    if (i) len += Math.hypot(q[0] - pts[i - 1]![0], q[1] - pts[i - 1]![1]);
    pts.push(q);
  }
  const rest = Math.max(1, length - len);
  for (let i = 1; i <= FLAT; i++) pts.push(at(end + (rest * i) / FLAT, height));
  return pts;
}

/** 曲線各點的累計長度。 */
export function arcs(c: Pt[]): number[] {
  const out = [0];
  for (let i = 1; i < c.length; i++) out.push(out[i - 1]! + Math.hypot(c[i]![0] - c[i - 1]![0], c[i]![1] - c[i - 1]![1]));
  return out;
}

/** 右邊或左邊一疊書頁，由下（貼著封面）往上第 u 張的曲線。 */
export function stackCurve(b: BookBox, sec: Section, side: 'right' | 'left', turned: number, u: number): Pt[] {
  const { width } = blockOf(b);
  const share = side === 'right' ? 1 - turned : turned;
  const h = share * sec.thick * u;
  if (side === 'right') {
    const up: Pt = [-sec.backDir[1], sec.backDir[0]];
    return restCurve(add(sec.back, sec.dir, h), sec.into, sec.backDir, up, h, sec.back, width);
  }
  const up: Pt = [sec.frontDir[1], -sec.frontDir[0]];
  return restCurve(add(sec.front, sec.dir, -h), sec.into, sec.frontDir, up, h, sec.front, width);
}

const LEAF_STEPS = 28;

/** 曲線在弧長 s 處的切線角度（0 朝右、π 朝左，不跳號）。 */
function angleAt(c: Pt[], a: number[], s: number): number {
  let i = 1;
  while (i < c.length - 1 && a[i]! < s) i++;
  const t = Math.atan2(c[i]![1] - c[i - 1]![1], c[i]![0] - c[i - 1]![0]);
  return t < -Math.PI / 2 ? t + 2 * Math.PI : t;
}

/**
 * 正在翻的書頁：兩端的形狀分別是右疊與左疊最上面那張，中間依弧長逐點內插切線角度再積分，
 * 紙長不變；切口那端先走、靠書脊那端跟上，看起來是被掀起來的一張紙。
 */
export function leafCurve(b: BookBox, sec: Section, turned: number, tau: number): Pt[] {
  const { width } = blockOf(b);
  const R = stackCurve(b, sec, 'right', turned, 1), L = stackCurve(b, sec, 'left', turned, 1);
  const ra = arcs(R), la = arcs(L);
  const lag = 0.45;
  const pts: Pt[] = [add(sec.back, sec.dir, (1 - turned) * sec.thick)];
  // 靠書脊的一段切得較密，急彎才會平滑
  const at = (i: number) => width * (i / LEAF_STEPS) ** 1.6;
  for (let i = 1; i <= LEAF_STEPS; i++) {
    const s0 = at(i - 1), s1 = at(i), s = (s0 + s1) / 2;
    const e = smooth(tau * (1 + lag) - lag * (1 - s / width));
    const psi = lerp(angleAt(R, ra, s), angleAt(L, la, s), e);
    pts.push(add(pts[i - 1]!, [Math.cos(psi), Math.sin(psi)], s1 - s0));
  }
  return pts;
}

/** 收集一種材質的四邊形。 */
class Mesh {
  readonly parts = new Map<Part, number[]>();
  constructor(readonly rtl: boolean) {}
  vertex(part: Part, p: Vec3, n: Vec3, u: number, v: number, ao = 1) {
    let d = this.parts.get(part);
    if (!d) this.parts.set(part, (d = []));
    const m = this.rtl ? -1 : 1;
    d.push(p[0] * m, p[1], p[2], n[0] * m, n[1], n[2], this.rtl ? 1 - u : u, v, ao);
  }
  quad(part: Part, q: [Vec3, Vec3, Vec3, Vec3], n: [Vec3, Vec3, Vec3, Vec3], uv: [Pt, Pt, Pt, Pt], ao: [number, number, number, number] = [1, 1, 1, 1]) {
    for (const i of [0, 1, 2, 0, 2, 3]) this.vertex(part, q[i]!, n[i]!, uv[i]![0], uv[i]![1], ao[i]!);
  }
}

/**
 * 沿剖面曲線拉出一片書頁面（y 由 −h/2 到 h/2）。side 為 1 時法線朝曲線左側（右疊的上面），−1 時相反。
 * u 由書脊往切口（uFrom → uTo）；shade 是靠書溝處變暗的程度。
 */
function sheet(m: Mesh, part: Part, c: Pt[], h: number, side: 1 | -1, lift: number, uFrom: number, uTo: number, shade: number) {
  const a = arcs(c);
  const total = a[a.length - 1]!;
  const nrm = c.map((_, i): Pt => {
    const p = c[Math.max(0, i - 1)]!, q = c[Math.min(c.length - 1, i + 1)]!;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(-(q[1] - p[1]) / l) * side, ((q[0] - p[0]) / l) * side];
  });
  for (let i = 0; i + 1 < c.length; i++) {
    const p = add(c[i]!, nrm[i]!, lift), q = add(c[i + 1]!, nrm[i + 1]!, lift);
    const n0: Vec3 = [nrm[i]![0], 0, nrm[i]![1]], n1: Vec3 = [nrm[i + 1]![0], 0, nrm[i + 1]![1]];
    const u0 = lerp(uFrom, uTo, a[i]! / total), u1 = lerp(uFrom, uTo, a[i + 1]! / total);
    const s0 = 1 - shade * Math.exp(-a[i]! / 9), s1 = 1 - shade * Math.exp(-a[i + 1]! / 9);
    m.quad(part, [[p[0], h / 2, p[1]], [q[0], h / 2, q[1]], [q[0], -h / 2, q[1]], [p[0], -h / 2, p[1]]], [n0, n1, n1, n0], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], [s0, s1, s1, s0]);
  }
}

/** 書口紋理一格的大小（毫米）：沿紙邊與沿厚度方向。 */
export const EDGE_TILE = { along: 60, across: 12 };

/** 一疊書頁：最上面一頁，加上天頭、地腳、切口三面。 */
function stack(m: Mesh, b: BookBox, sec: Section, side: 'right' | 'left', turned: number, shade: number) {
  const { height } = blockOf(b);
  const share = side === 'right' ? 1 - turned : turned;
  if (share < 1e-5) return;
  const thick = share * sec.thick;
  const LAYERS = Math.max(1, Math.min(12, Math.ceil(thick / 1.5)));
  const curves = Array.from({ length: LAYERS + 1 }, (_, j) => stackCurve(b, sec, side, turned, j / LAYERS));
  const y = height / 2;
  for (let j = 0; j < LAYERS; j++) {
    const c0 = curves[j]!, c1 = curves[j + 1]!;
    const a = arcs(c1);
    const v0 = (thick * j) / LAYERS / EDGE_TILE.across, v1 = (thick * (j + 1)) / LAYERS / EDGE_TILE.across;
    for (let i = 0; i + 1 < c0.length; i++) {
      const u0 = a[i]! / EDGE_TILE.along, u1 = a[i + 1]! / EDGE_TILE.along;
      const uv: [Pt, Pt, Pt, Pt] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      for (const s of [1, -1]) {
        const n: Vec3 = [0, s, 0];
        m.quad('edge', [[c0[i]![0], s * y, c0[i]![1]], [c0[i + 1]![0], s * y, c0[i + 1]![1]], [c1[i + 1]![0], s * y, c1[i + 1]![1]], [c1[i]![0], s * y, c1[i]![1]]], [n, n, n, n], uv);
      }
    }
    const p = c0[c0.length - 1]!, q = c1[c1.length - 1]!;
    const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
    const out = side === 'right' ? 1 : -1;
    const n: Vec3 = [(out * Math.abs(dz)) / l, 0, (Math.abs(dx) / l) * Math.sign(dz || 1)];
    const lu = height / EDGE_TILE.along;
    m.quad('edge', [[p[0], y, p[1]], [p[0], -y, p[1]], [q[0], -y, q[1]], [q[0], y, q[1]]], [n, n, n, n], [[0, v0], [lu, v0], [lu, v1], [0, v1]]);
  }
  const top = curves[LAYERS]!;
  if (side === 'right') sheet(m, 'right', top, height, 1, 0.12, 0, 1, shade);
  else sheet(m, 'left', top, height, -1, 0.12, 1, 0, shade);
}

/** 一塊板：沿剖面從 p 到 q，往 out 方向有厚度。uOut、uIn 是外面與內面的貼圖範圍。 */
function plate(m: Mesh, p: Pt, q: Pt, out: Pt, thick: number, h: number, outer: { part: Part; u: Pt }, inner: { part: Part; u: Pt } | null, ends: [{ part: Part; u: Pt } | null, { part: Part; u: Pt } | null]) {
  const P = add(p, out, thick), Q = add(q, out, thick);
  const y = h / 2;
  const no: Vec3 = [out[0], 0, out[1]], ni: Vec3 = [-out[0], 0, -out[1]];
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const d: Pt = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  const face = (part: Part, a: Pt, c: Pt, n: Vec3, u: Pt) =>
    m.quad(part, [[a[0], y, a[1]], [c[0], y, c[1]], [c[0], -y, c[1]], [a[0], -y, a[1]]], [n, n, n, n], [[u[0], 0], [u[1], 0], [u[1], 1], [u[0], 1]]);
  face(outer.part, P, Q, no, outer.u);
  if (inner) face(inner.part, p, q, ni, inner.u);
  const e0 = ends[0] ?? { part: 'board' as Part, u: [0, 1] as Pt }, e1 = ends[1] ?? { part: 'board' as Part, u: [0, 1] as Pt };
  face(e0.part, P, p, [-d[0], 0, -d[1]], e0.u);
  face(e1.part, Q, q, [d[0], 0, d[1]], e1.u);
  for (const s of [1, -1]) {
    const n: Vec3 = [0, s, 0];
    m.quad('board', [[p[0], s * y, p[1]], [q[0], s * y, q[1]], [Q[0], s * y, Q[1]], [P[0], s * y, P[1]]], [n, n, n, n], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
}

/** 書本自身座標的全部三角形（尚未擺放）。 */
export function bookMesh(shape: BookShape, s: BookState): Batch[] {
  const b = shape.box;
  const m = new Mesh(!!b.rtl);
  const sec = sectionOf(b, s);
  const bd = b.board;
  const w = b.w - bd;
  const cut = bd / b.w;

  // 封面、封底：從書脊內側往切口；貼圖最靠書脊的一小條（封面材料厚度）畫在書脊板的側面
  const fOut: Pt = [-sec.frontDir[1], sec.frontDir[0]];
  const bOut: Pt = [sec.backDir[1], -sec.backDir[0]];
  const fEnd = add(sec.front, sec.frontDir, w), bEnd = add(sec.back, sec.backDir, w);
  plate(m, sec.front, fEnd, fOut, bd, b.h, { part: 'front', u: [cut, 1] }, { part: 'inside', u: [0, 1] }, [null, null]);
  plate(m, sec.back, bEnd, bOut, bd, b.h, { part: 'back', u: [1 - cut, 0] }, { part: 'inside', u: [0, 1] }, [null, null]);

  // 勒口折在封面、封底內側，折線在切口
  const flap = (part: 'frontFlap' | 'backFlap', wide: number, end: Pt, dir: Pt, out: Pt) => {
    const fw = Math.min(wide, w * 0.92);
    if (fw < 5) return;
    const start = add(end, dir, -fw);
    const a = add(start, out, -0.05), c = add(end, out, -0.05);
    const n: Vec3 = [-out[0], 0, -out[1]];
    const y = b.h / 2;
    // 折進來之後：前勒口靠封面切口的一邊在折線上（u = 0），後勒口相反（u = 1）
    const near = fw / wide;
    const u: Pt = part === 'frontFlap' ? [near, 0] : [1 - near, 1];
    m.quad(part, [[a[0], y, a[1]], [c[0], y, c[1]], [c[0], -y, c[1]], [a[0], -y, a[1]]], [n, n, n, n], [[u[0], 0], [u[1], 0], [u[1], 1], [u[0], 1]]);
  };
  flap('frontFlap', shape.frontFlap, fEnd, sec.frontDir, fOut);
  flap('backFlap', shape.backFlap, bEnd, sec.backDir, bOut);

  // 書脊板：闔上時兩端各延伸一個封面厚度，剛好蓋住封面與封底的側邊；攤開後不延伸
  const phi = Math.PI * s.turned;
  const theta = Math.atan2(sec.frontDir[1], sec.frontDir[0]);
  const xf = bd * Math.max(0, Math.cos(theta - phi)), xb = bd * Math.max(0, Math.cos(phi));
  const sp = add(sec.back, sec.dir, -xb), sq = add(sec.front, sec.dir, xf);
  const uv = (d: number) => (bd + d) / b.t;
  plate(m, sp, sq, [-sec.into[0], -sec.into[1]], bd, b.h, { part: 'spine', u: [uv(-xb), uv(sec.thick + xf)] }, { part: 'inside', u: [0, 1] },
    [xb > bd * 0.5 ? { part: 'back', u: [1, 1 - cut] } : null, xf > bd * 0.5 ? { part: 'front', u: [0, cut] } : null]);

  const open = smooth(s.cover * 1.5);
  stack(m, b, sec, 'right', s.turned, 0.4 * open);
  stack(m, b, sec, 'left', s.turned, 0.4 * open);

  if (s.leaf !== null) {
    const c = leafCurve(b, sec, s.turned, Math.min(1, Math.max(0, s.leaf)));
    const { height } = blockOf(b);
    sheet(m, 'leafFront', c, height, 1, 0.2, 0, 1, 0.4);
    sheet(m, 'leafBack', c, height, -1, 0.2, 1, 0, 0.4);
  }
  return [...m.parts].map(([part, data]) => ({ part, data }));
}

/** 書頁翻過去時會到達的位置（書的座標：左右、厚度方向）。 */
function leafReach(b: BookBox): Pt[] {
  const out: Pt[] = [];
  for (const turned of [0, 0.5, 1]) {
    const sec = sectionOf(b, { cover: 1, turned });
    for (const tau of [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]) leafCurve(b, sec, turned, tau).forEach((p, i) => { if (i % 4 === 0) out.push(p); });
  }
  return out;
}

/** 把書擺到場景裡：立放時書脊直立、封面朝前；平放時封面朝上、天頭朝遠處。 */
export interface Placed {
  matrix: number[];
  /** 相機看的中心，以及以它為圓心、包住整本書的半徑（毫米） */
  target: Vec3;
  radius: number;
  /** 改用攤開取景的程度（0 到 1），與攤開時要入鏡的輪廓：左右與高低（相對於中心）的點，前後各延伸 depth */
  open: number;
  outline: Pt[];
  depth: number;
  /** 書落在地面的範圍：中心 x、中心 z、半寬、半深 */
  foot: [number, number, number, number];
}

export function placeBook(shape: BookShape, s: BookState): Placed {
  const b = shape.box;
  const m = b.rtl ? -1 : 1;
  const { thick } = blockOf(b);
  const open = smooth(s.cover);
  const a = (smooth(s.pose) * Math.PI) / 2;
  const cos = Math.cos(a), sin = Math.sin(a);
  const w = b.w - b.board;
  const cx = ((w - b.board) / 2) * (1 - open) * m;
  const cz = thick / 2;
  // 旋轉後最低點落在地面（掀開封面時書一定是平放）
  const lows = [-b.h / 2, b.h / 2].flatMap((y) => [-b.t / 2, b.t / 2].map((z) => y * cos + z * sin));
  const lift = -Math.min(...lows);
  // 列為主：x' = x − cx；y' = y cos + (z − cz) sin + lift；z' = −y sin + (z − cz) cos
  const matrix = [1, 0, 0, 0, 0, cos, -sin, 0, 0, sin, cos, 0, -cx, lift - cz * sin, -cz * cos, 1];
  const top = Math.max(...lows) + lift;
  const closed = 0.5 * Math.hypot(b.w, b.h, b.t);
  // 攤開後書脊會左右移動半個厚度；封面掀到一半時立得和封面一樣高
  const swing = w * Math.sin(Math.PI * Math.min(1, Math.max(0, s.cover)));
  // 攤開時鏡頭中心略高於書，上方留給立起來的書頁，下方不空著
  const eyeY = top / 2 + 0.22 * w * open;
  const x = w + b.t / 2, low = -eyeY, high = top - eyeY + swing;
  const outline: Pt[] = [[-x, low], [x, low], [-x, high], [x, high]];
  // 翻頁時書頁會立起來。不論現在有沒有在翻都留好位置，翻頁時鏡頭才不會忽遠忽近
  if (open > 0) outline.push(...leafReach(b).map(([px, pz]): Pt => [px, pz - cz + lift - eyeY]));
  const radius = lerp(closed, Math.hypot(x, Math.max(high, -low), b.h / 2), open);
  return {
    matrix,
    target: [0, eyeY, 0],
    radius,
    open: smooth(Math.min(1, s.cover * 1.8)), // 封面還沒立直就先讓出高度
    outline,
    depth: b.h / 2,
    foot: [0, 0, lerp(b.w / 2, w, open), lerp(b.t / 2, b.h / 2, smooth(s.pose))],
  };
}
