import type { Spec } from '../core/types';

/**
 * 成品樣張（Print Finish Engine 的第四種預覽）：把封面、書脊、封底與書頁做成立體書本的示意圖。
 *
 * 封面各面的影像來自「工藝效果」同一套渲染（含燙金、燙銀、UV、凹凸的螢幕模擬），
 * 這裡只負責幾何投影、光影、紙張質感與書頁，全部以程式產生，不使用任何外部材質或圖片。
 * 樣張是螢幕示意，不是印刷打樣；輸出的圖片右下角標示這一點。
 */

export type MockupScene = 'standing' | 'stack' | 'front';
export type MockupPaper = 'gloss' | 'matte' | 'linen' | 'kraft';
export type MockupBackdrop = 'light' | 'dark' | 'white';

export interface MockupOptions {
  scene: MockupScene;
  paper: MockupPaper;
  backdrop: MockupBackdrop;
  /** 光源方向（同特殊工藝的光源）：0 = 正上、90 = 右、270 = 左 */
  lightAngle: number;
}

export const DEFAULT_MOCKUP: MockupOptions = { scene: 'standing', paper: 'matte', backdrop: 'light', lightAngle: 315 };

export const MOCKUP_SCENES: { id: MockupScene; label: string }[] = [
  { id: 'standing', label: '立放' },
  { id: 'stack', label: '疊放' },
  { id: 'front', label: '正面' },
];
export const MOCKUP_PAPERS: { id: MockupPaper; label: string }[] = [
  { id: 'matte', label: '啞面（霧面覆膜）' },
  { id: 'gloss', label: '亮面（光面覆膜）' },
  { id: 'linen', label: '布紋紙' },
  { id: 'kraft', label: '牛皮紋紙' },
];
export const MOCKUP_BACKDROPS: { id: MockupBackdrop; label: string }[] = [
  { id: 'light', label: '淺灰攝影棚' },
  { id: 'dark', label: '深色攝影棚' },
  { id: 'white', label: '白底' },
];

export const MOCKUP_LABEL = '成品樣張（螢幕示意，非印刷打樣）';

export type Vec3 = [number, number, number];
export type Vec2 = [number, number];

/** 書本尺寸（毫米）：寬、高、厚，以及封面材料厚度與精裝飄口。 */
export interface BookBox {
  w: number;
  h: number;
  t: number;
  /** 封面（或書殼灰板）厚度 */
  board: number;
  /** 精裝飄口：書殼比書芯多出的寬度；平裝為 0 */
  square: number;
}

/**
 * spec 是實際印出的封面尺寸（精裝為 effectiveSpec 算出的書殼，已清掉 hardcover）；
 * block 是書芯原始規格，精裝的灰板厚度與飄口從這裡讀（bookOf 的 book.block）。
 */
export function bookBox(spec: Spec, block: Spec = spec): BookBox {
  const hard = block.hardcover?.enabled ? block.hardcover : spec.hardcover?.enabled ? spec.hardcover : null;
  const t = Math.max(spec.spine, 1);
  return {
    w: spec.trimWidth,
    h: spec.trimHeight,
    t,
    board: Math.min(hard ? hard.board : 0.35, t / 3),
    square: hard ? Math.max(0, hard.square) : 0,
  };
}

const rad = (d: number) => (d * Math.PI) / 180;
export const rotX = (a: number) => (p: Vec3): Vec3 => { const c = Math.cos(rad(a)), s = Math.sin(rad(a)); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
export const rotY = (a: number) => (p: Vec3): Vec3 => { const c = Math.cos(rad(a)), s = Math.sin(rad(a)); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
export const rotZ = (a: number) => (p: Vec3): Vec3 => { const c = Math.cos(rad(a)), s = Math.sin(rad(a)); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export type FaceId = 'front' | 'back' | 'spine' | 'fore' | 'head' | 'foot';

/** 一個面：四角（貼圖的左上、右上、右下、左下）與法線，都在書本自身座標。 */
export interface Face {
  id: FaceId;
  corners: [Vec3, Vec3, Vec3, Vec3];
  normal: Vec3;
}

/**
 * 書本自身座標：x 向右、y 向上、z 朝向看封面的人；書本中心在原點。
 * 封面在 z = +t/2，書脊在 x = −w/2（橫排左翻，與展開圖「封底｜書脊｜封面」一致），切口在 x = +w/2。
 */
export function bookFaces(b: BookBox): Face[] {
  const x = b.w / 2, y = b.h / 2, z = b.t / 2;
  return [
    { id: 'front', corners: [[-x, y, z], [x, y, z], [x, -y, z], [-x, -y, z]], normal: [0, 0, 1] },
    { id: 'back', corners: [[x, y, -z], [-x, y, -z], [-x, -y, -z], [x, -y, -z]], normal: [0, 0, -1] },
    { id: 'spine', corners: [[-x, y, -z], [-x, y, z], [-x, -y, z], [-x, -y, -z]], normal: [-1, 0, 0] },
    { id: 'fore', corners: [[x, y, z], [x, y, -z], [x, -y, -z], [x, -y, z]], normal: [1, 0, 0] },
    { id: 'head', corners: [[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]], normal: [0, 1, 0] },
    { id: 'foot', corners: [[-x, -y, z], [x, -y, z], [x, -y, -z], [-x, -y, -z]], normal: [0, -1, 0] },
  ];
}

/** 場景裡的一本書：先依序旋轉，再平移（毫米）。 */
export interface Placement {
  rotate: ((p: Vec3) => Vec3)[];
  offset: Vec3;
}

export interface Camera {
  /** 先套用的場景旋轉（相機角度） */
  rotate: ((p: Vec3) => Vec3)[];
  /** 相機到場景中心的距離（毫米）；越遠透視越弱 */
  distance: number;
  /** 地面高度（場景座標 y，毫米），畫陰影用 */
  floor: number;
}

export interface ScenePlan {
  books: Placement[];
  camera: Camera;
}

const apply = (fns: ((p: Vec3) => Vec3)[], p: Vec3) => fns.reduce((q, f) => f(q), p);

/** 場景配置。疊放的三本書稍微錯開，看起來像實際堆起來的書。 */
export function planScene(scene: MockupScene, b: BookBox): ScenePlan {
  const big = Math.max(b.w, b.h);
  if (scene === 'stack') {
    // 平放：封面朝上、書脊朝向觀看者、書頭朝左；由下往上三本
    const lay = (dx: number, yaw: number, i: number): Placement => ({
      rotate: [rotX(-90), rotY(90 + yaw)],
      offset: [dx, -b.t * 1.5 + b.t * (i + 0.5), 0],
    });
    const books = [lay(-0.04 * b.h, -1.2, 0), lay(0.03 * b.h, 1.6, 1), lay(-0.01 * b.h, -0.6, 2)];
    return { books, camera: { rotate: [rotY(-24), rotX(24)], distance: big * 4.2, floor: -b.t * 1.5 } };
  }
  if (scene === 'front') {
    return { books: [{ rotate: [rotY(9)], offset: [0, 0, 0] }], camera: { rotate: [rotX(3)], distance: big * 7, floor: -b.h / 2 } };
  }
  // 立放：書脊轉向觀看者，相機稍高，看得到書頭
  return { books: [{ rotate: [rotY(32)], offset: [0, 0, 0] }], camera: { rotate: [rotX(9)], distance: big * 3.6, floor: -b.h / 2 } };
}

/** 書本自身座標 → 相機座標（尚未透視）。 */
export function toCamera(p: Vec3, place: Placement, cam: Camera): Vec3 {
  return apply(cam.rotate, add(apply(place.rotate, p), place.offset));
}

/** 透視投影到畫面（毫米，y 向下）。 */
export function project(p: Vec3, cam: Camera): Vec2 {
  const k = cam.distance / Math.max(cam.distance - p[2], 1e-3);
  return [p[0] * k, -p[1] * k];
}

const rotateOnly = (fns: ((p: Vec3) => Vec3)[], v: Vec3) => apply(fns, v);

/** 一個面在場景裡的狀態：相機座標的四角、法線，是否朝向相機。 */
export function placeFace(f: Face, place: Placement, cam: Camera) {
  const corners = f.corners.map((c) => toCamera(c, place, cam)) as [Vec3, Vec3, Vec3, Vec3];
  const normal = norm(rotateOnly(cam.rotate, rotateOnly(place.rotate, f.normal)));
  const center = corners.reduce((a, c) => add(a, [c[0] / 4, c[1] / 4, c[2] / 4]), [0, 0, 0] as Vec3);
  const visible = dot(normal, sub([0, 0, cam.distance], center)) > 1e-6;
  return { id: f.id, corners, normal, center, visible };
}

/** 光源方向（相機座標）：沿用特殊工藝的光源角度，再從前上方照來。 */
export function lightVector(angle: number): Vec3 {
  const a = rad(angle);
  return norm([Math.sin(a) * 0.45, Math.cos(a) * 0.45 + 0.3, 1]);
}

/** 面的明暗：0.66（背光）到 1（正對光源）。 */
export function shade(normal: Vec3, light: Vec3): number {
  return 0.66 + 0.34 * Math.max(0, dot(normal, light));
}

/**
 * 三角形仿射對應：把來源三角形（貼圖像素）對到目標三角形（畫面像素），回傳 canvas setTransform 的 a–f。
 * 來源三點共線時回傳 null。
 */
export function affine(src: [Vec2, Vec2, Vec2], dst: [Vec2, Vec2, Vec2]): [number, number, number, number, number, number] | null {
  const [[u0, v0], [u1, v1], [u2, v2]] = src;
  const [[x0, y0], [x1, y1], [x2, y2]] = dst;
  const det = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
  if (Math.abs(det) < 1e-9) return null;
  const a = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / det;
  const c = ((x2 - x0) * (u1 - u0) - (x1 - x0) * (u2 - u0)) / det;
  const b = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / det;
  const d = ((y2 - y0) * (u1 - u0) - (y1 - y0) * (u2 - u0)) / det;
  return [a, b, c, d, x0 - a * u0 - c * v0, y0 - b * u0 - d * v0];
}

const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** 2D 畫布需要的最小介面（瀏覽器的 CanvasRenderingContext2D 符合）。 */
type Ctx = CanvasRenderingContext2D;

/**
 * 把一張貼圖依透視貼到一個四邊形面上：在面上切成格子，每格兩個三角形各自做仿射對應，
 * 格子越密越接近真實透視。相鄰三角形外擴半個像素，避免接縫透出底色。
 */
export function drawTexturedFace(ctx: Ctx, img: CanvasImageSource & { width: number; height: number }, corners: [Vec3, Vec3, Vec3, Vec3], toScreen: (p: Vec3) => Vec2, n = 16) {
  const [tl, tr, br, bl] = corners;
  const W = img.width, H = img.height;
  const grid: Vec2[][] = [];
  for (let j = 0; j <= n; j++) {
    const row: Vec2[] = [];
    const L = lerp3(tl, bl, j / n), R = lerp3(tr, br, j / n);
    for (let i = 0; i <= n; i++) row.push(toScreen(lerp3(L, R, i / n)));
    grid.push(row);
  }
  const tri = (s: [Vec2, Vec2, Vec2], d: [Vec2, Vec2, Vec2]) => {
    const m = affine(s, d);
    if (!m) return;
    const cx = (d[0][0] + d[1][0] + d[2][0]) / 3, cy = (d[0][1] + d[1][1] + d[2][1]) / 3;
    const grow = (p: Vec2): Vec2 => { const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1; return [p[0] + (dx / l) * 0.6, p[1] + (dy / l) * 0.6]; };
    ctx.save();
    ctx.beginPath();
    const g = d.map(grow);
    ctx.moveTo(g[0]![0], g[0]![1]);
    ctx.lineTo(g[1]![0], g[1]![1]);
    ctx.lineTo(g[2]![0], g[2]![1]);
    ctx.closePath();
    ctx.clip();
    ctx.transform(...m);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  };
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const u0 = (i / n) * W, u1 = ((i + 1) / n) * W, v0 = (j / n) * H, v1 = ((j + 1) / n) * H;
      const p00 = grid[j]![i]!, p10 = grid[j]![i + 1]!, p11 = grid[j + 1]![i + 1]!, p01 = grid[j + 1]![i]!;
      tri([[u0, v0], [u1, v0], [u1, v1]], [p00, p10, p11]);
      tri([[u0, v0], [u1, v1], [u0, v1]], [p00, p11, p01]);
    }
  }
}

function polygon(ctx: Ctx, pts: Vec2[]) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
}

/** 固定種子的亂數（同樣設定每次得到同一張質感）。 */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type MakeCanvas = (w: number, h: number) => HTMLCanvasElement;
const defaultCanvas: MakeCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** 紙張質感的拼貼圖（灰階，以「色彩增值」疊在封面上）。全部以程式產生。 */
export function paperTile(paper: MockupPaper, make: MakeCanvas = defaultCanvas): HTMLCanvasElement {
  const S = 256;
  const c = make(S, S);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, S, S);
  const r = rng(paper === 'linen' ? 11 : paper === 'kraft' ? 23 : 5);
  const img = ctx.getImageData(0, 0, S, S);
  const amp = paper === 'gloss' ? 6 : paper === 'matte' ? 12 : paper === 'linen' ? 16 : 22;
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 255 - r() * amp;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  if (paper === 'linen') {
    // 經緯交織：細的水平與垂直紗線，粗細與深淺不一
    for (let k = 0; k < 2; k++) {
      for (let p = 0; p < S; p += 2) {
        ctx.globalAlpha = 0.05 + r() * 0.09;
        ctx.fillStyle = '#5a5a5a';
        if (k === 0) ctx.fillRect(0, p + r(), S, 0.8 + r() * 0.6);
        else ctx.fillRect(p + r(), 0, 0.8 + r() * 0.6, S);
      }
    }
  } else if (paper === 'kraft') {
    // 纖維：短而彎的細線
    ctx.strokeStyle = '#4a4a4a';
    for (let k = 0; k < 520; k++) {
      ctx.globalAlpha = 0.04 + r() * 0.1;
      ctx.lineWidth = 0.4 + r() * 0.7;
      const x = r() * S, y = r() * S, a = r() * Math.PI, l = 3 + r() * 12;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 3, y + Math.sin(a) * l * 0.5 + (r() - 0.5) * 3, x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  return c;
}

/** 書口（書頁的側面）：書芯的紙層細線，外圍是封面或書殼的厚度。 */
export function edgeTexture(lenMm: number, thickMm: number, b: BookBox, coverColor: string, pxPerMm: number, linesAlongLength: boolean, make: MakeCanvas = defaultCanvas): HTMLCanvasElement {
  // linesAlongLength：紙層沿著長邊（u 方向）延伸；畫布 u = 長、v = 厚
  const w = Math.max(2, Math.round(lenMm * pxPerMm)), h = Math.max(2, Math.round(thickMm * pxPerMm));
  const c = make(w, h);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = coverColor;
  ctx.fillRect(0, 0, w, h);
  const bd = Math.max(1, b.board * pxPerMm), sq = b.square * pxPerMm;
  const x0 = sq, x1 = w - sq, y0 = bd, y1 = h - bd;
  if (x1 > x0 && y1 > y0) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#ece7dc');
    g.addColorStop(0.5, '#f7f4ee');
    g.addColorStop(1, '#e8e2d6');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const r = rng(7);
    ctx.fillStyle = '#9b9384';
    const step = Math.max(1.2, pxPerMm * 0.18);
    for (let y = y0 + step; y < y1; y += step * (0.7 + r() * 0.6)) {
      ctx.globalAlpha = 0.06 + r() * 0.1;
      ctx.fillRect(x0, y, x1 - x0, 0.6);
    }
    ctx.globalAlpha = 1;
  }
  void linesAlongLength;
  return c;
}

/** 四周邊緣像素的平均色（書口外圍的封面厚度用這個顏色）。 */
export function edgeColor(face: HTMLCanvasElement): string {
  const ctx = face.getContext('2d');
  if (!ctx || face.width < 4 || face.height < 4) return '#888888';
  const sample = (x: number, y: number, w: number, h: number) => ctx.getImageData(x, y, w, h).data;
  const parts = [sample(0, 0, face.width, 2), sample(0, face.height - 2, face.width, 2), sample(face.width - 2, 0, 2, face.height)];
  let r = 0, g = 0, bl = 0, n = 0;
  for (const d of parts) for (let i = 0; i < d.length; i += 4) { r += d[i]!; g += d[i + 1]!; bl += d[i + 2]!; n++; }
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(bl)}`;
}

/** 三個封面面的影像（像素），與每毫米的像素數。 */
export interface MockupFaces {
  front: HTMLCanvasElement;
  spine: HTMLCanvasElement;
  back: HTMLCanvasElement;
  pxPerMm: number;
}

/** 封面面加上紙張質感（色彩增值）。 */
export function texturedFace(src: HTMLCanvasElement, paper: MockupPaper, pxPerMm: number, make: MakeCanvas = defaultCanvas): HTMLCanvasElement {
  const c = make(src.width, src.height);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  const tile = paperTile(paper, make);
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    // 拼貼的實際大小：布紋與牛皮紋約 14 mm 一格，霧面與光面更細
    const mm = paper === 'linen' || paper === 'kraft' ? 14 : 9;
    pat.setTransform(new DOMMatrix().scale((mm * pxPerMm) / 256));
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = paper === 'gloss' ? 0.5 : 0.85;
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

const BACKDROPS: Record<MockupBackdrop, { top: string; bottom: string; floor: number; shadow: number; label: string }> = {
  light: { top: '#f2f2f2', bottom: '#b9b9b9', floor: 0.62, shadow: 0.5, label: 'rgba(60,60,60,.7)' },
  dark: { top: '#3d3d3d', bottom: '#141414', floor: 0.6, shadow: 0.75, label: 'rgba(230,230,230,.7)' },
  white: { top: '#ffffff', bottom: '#ffffff', floor: 0.6, shadow: 0.28, label: 'rgba(60,60,60,.7)' },
};

/**
 * 畫出整張成品樣張。width × height 為輸出像素。回傳每本書在畫面上的外框（測試與除錯用）。
 */
export function drawMockup(ctx: Ctx, width: number, height: number, faces: MockupFaces, box: BookBox, opt: MockupOptions, make: MakeCanvas = defaultCanvas) {
  const plan = planScene(opt.scene, box);
  const cam = plan.camera;
  const light = lightVector(opt.lightAngle);
  // 先求所有角點的投影範圍，再把整個場景縮放置中
  const all: Vec2[] = [];
  for (const place of plan.books) for (const f of bookFaces(box)) for (const c of f.corners) all.push(project(toCamera(c, place, cam), cam));
  const minX = Math.min(...all.map((p) => p[0])), maxX = Math.max(...all.map((p) => p[0]));
  const minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]));
  const margin = opt.scene === 'front' ? 0.16 : 0.13;
  const s = Math.min((width * (1 - 2 * margin)) / (maxX - minX), (height * (1 - 2 * margin)) / (maxY - minY));
  const ox = width / 2 - ((minX + maxX) / 2) * s;
  const oy = height / 2 - ((minY + maxY) / 2) * s + height * 0.02;
  const screen = (p: Vec3): Vec2 => { const q = project(p, cam); return [ox + q[0] * s, oy + q[1] * s]; };

  // 背景：上亮下暗的攝影棚漸層，地面一帶稍亮
  const bd = BACKDROPS[opt.backdrop];
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, bd.top);
  bg.addColorStop(1, bd.bottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  const glow = ctx.createRadialGradient(width / 2, height * bd.floor, 0, width / 2, height * bd.floor, width * 0.6);
  glow.addColorStop(0, opt.backdrop === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.55)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 地面陰影：最下面那本的底面投到地面，往背光方向推一點，再模糊
  const floorBook = plan.books[0]!;
  const footprint = (b: Placement) => {
    const x = box.w / 2, y = box.h / 2, z = box.t / 2;
    const pts: Vec3[] = [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]];
    const cs = pts.map((p) => toCamera(p, b, cam));
    const low = [...cs].sort((a, c) => a[1] - c[1]).slice(0, 4);
    const cx = low.reduce((a, p) => a + p[0], 0) / 4, cz = low.reduce((a, p) => a + p[2], 0) / 4;
    // 依角度排成凸四邊形
    return low.map((p) => [p[0], cam.floor, p[2]] as Vec3).sort((a, c) => Math.atan2(a[2] - cz, a[0] - cx) - Math.atan2(c[2] - cz, c[0] - cx));
  };
  const fp = footprint(floorBook);
  const push: Vec3 = [-light[0] * box.h * 0.05, 0, -box.h * 0.02];
  ctx.save();
  ctx.filter = `blur(${Math.max(2, s * box.h * 0.035)}px)`;
  ctx.fillStyle = `rgba(0,0,0,${bd.shadow * 0.55})`;
  polygon(ctx, fp.map((p) => screen(add(p, push))));
  ctx.fill();
  ctx.filter = `blur(${Math.max(1, s * box.h * 0.006)}px)`;
  ctx.fillStyle = `rgba(0,0,0,${bd.shadow})`;
  polygon(ctx, fp.map((p) => screen(p)));
  ctx.fill();
  ctx.restore();

  const color = edgeColor(faces.front);
  const tex: Partial<Record<FaceId, HTMLCanvasElement>> = {
    front: texturedFace(faces.front, opt.paper, faces.pxPerMm, make),
    spine: texturedFace(faces.spine, opt.paper, faces.pxPerMm, make),
    back: texturedFace(faces.back, opt.paper, faces.pxPerMm, make),
  };
  const edgePx = Math.min(faces.pxPerMm, 8);
  const edgeTex = (id: FaceId) => {
    if (tex[id]) return tex[id]!;
    tex[id] = id === 'fore' ? edgeTexture(box.h, box.t, box, color, edgePx, true, make) : edgeTexture(box.w, box.t, box, color, edgePx, true, make);
    return tex[id]!;
  };
  // 書口面：貼圖 u = 長邊、v = 厚度；四角順序對應 bookFaces 的定義
  const edgeCorners = (f: ReturnType<typeof placeFace>): [Vec3, Vec3, Vec3, Vec3] => {
    const [a, b2, c, d] = f.corners;
    // fore：bookFaces 的 u = 厚、v = 長，轉成 u = 長、v = 厚
    return f.id === 'fore' ? [b2, c, d, a] : [a, b2, c, d];
  };

  const boxes: { minX: number; maxX: number; minY: number; maxY: number }[] = [];
  for (const place of plan.books) {
    const placed = bookFaces(box).map((f) => placeFace(f, place, cam)).filter((f) => f.visible);
    // 同一本書（凸多面體）的可見面不會互相遮擋；面的中心越遠越先畫，避免數值誤差
    placed.sort((a, b2) => a.center[2] - b2.center[2]);
    for (const f of placed) {
      const isCover = f.id === 'front' || f.id === 'back' || f.id === 'spine';
      const img = isCover ? tex[f.id]! : edgeTex(f.id);
      const corners = isCover ? f.corners : edgeCorners(f);
      drawTexturedFace(ctx, img, corners, screen, isCover ? 18 : 4);
      const pts = f.corners.map(screen);
      // 明暗
      const k = shade(f.normal, light);
      if (k < 1) {
        ctx.fillStyle = `rgba(0,0,0,${(1 - k) * 0.9})`;
        polygon(ctx, pts);
        ctx.fill();
      }
      // 亮面覆膜的反光帶；霧面只留很淡的漫射
      if (isCover && f.id !== 'spine') {
        const [p0, p1, p2, p3] = pts as [Vec2, Vec2, Vec2, Vec2];
        const g = ctx.createLinearGradient(p0[0], p0[1], (p2[0] + p1[0]) / 2, (p2[1] + p1[1]) / 2);
        const sheen = opt.paper === 'gloss' ? 0.22 : opt.paper === 'matte' ? 0.07 : 0.04;
        g.addColorStop(0, `rgba(255,255,255,${sheen})`);
        g.addColorStop(0.45, 'rgba(255,255,255,0)');
        g.addColorStop(0.62, `rgba(255,255,255,${sheen * 0.6})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        polygon(ctx, [p0, p1, p2, p3]);
        ctx.fill();
      }
      // 稜線的細微高光，讓書角不至於糊在一起
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.lineWidth = Math.max(0.5, width / 2400);
      polygon(ctx, pts);
      ctx.stroke();
    }
    const pts = bookFaces(box).flatMap((f) => f.corners.map((c) => screen(toCamera(c, place, cam))));
    boxes.push({ minX: Math.min(...pts.map((p) => p[0])), maxX: Math.max(...pts.map((p) => p[0])), minY: Math.min(...pts.map((p) => p[1])), maxY: Math.max(...pts.map((p) => p[1])) });
  }

  // 標示：螢幕示意，非印刷打樣
  const fs = Math.max(11, Math.round(width / 90));
  ctx.font = `500 ${fs}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = bd.label;
  ctx.fillText(MOCKUP_LABEL, width - fs, height - fs * 0.8);
  return boxes;
}

/** 輸出圖片的長寬比（寬 ÷ 高）。 */
export function mockupAspect(scene: MockupScene): number {
  return scene === 'front' ? 4 / 5 : scene === 'stack' ? 4 / 3 : 1;
}
