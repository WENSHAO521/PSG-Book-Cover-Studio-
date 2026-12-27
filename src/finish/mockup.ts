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
}

export const DEFAULT_MOCKUP: MockupOptions = { scene: 'standing', paper: 'matte', backdrop: 'light' };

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
  /** 右翻：書脊在封面右側（整個場景左右對調，貼圖不反轉） */
  rtl?: boolean;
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
    ...(spec.bindingSide === 'right' ? { rtl: true } : {}),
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
 * 右翻（b.rtl）時書脊在 x = +w/2、切口在 x = −w/2（展開圖「封面｜書脊｜封底」）。
 */
export function bookFaces(b: BookBox): Face[] {
  const x = b.w / 2, y = b.h / 2, z = b.t / 2;
  // 左側面與右側面：貼圖左緣都在靠近看的人那一側之外，從外面看是正的
  const left: Face['corners'] = [[-x, y, -z], [-x, y, z], [-x, -y, z], [-x, -y, -z]];
  const right: Face['corners'] = [[x, y, z], [x, y, -z], [x, -y, -z], [x, -y, z]];
  return [
    { id: 'front', corners: [[-x, y, z], [x, y, z], [x, -y, z], [-x, -y, z]], normal: [0, 0, 1] },
    { id: 'back', corners: [[x, y, -z], [-x, y, -z], [-x, -y, -z], [x, -y, -z]], normal: [0, 0, -1] },
    { id: 'spine', corners: b.rtl ? right : left, normal: [b.rtl ? 1 : -1, 0, 0] },
    { id: 'fore', corners: b.rtl ? left : right, normal: [b.rtl ? -1 : 1, 0, 0] },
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
}

/** 攝影棚燈光（相機座標，毫米）：主燈在封面一側的右上前方，補光在左側較弱。 */
export interface Lights {
  key: Vec3;
  fill: Vec3;
  /** 反光（柔光箱在封面上的倒影）最亮的反射方向（相機座標，單位向量） */
  sheen: Vec3;
}

export interface ScenePlan {
  books: Placement[];
  camera: Camera;
  /** 地面高度（場景座標 y，毫米）：最低那本書的最低點 */
  floorY: number;
  lights: Lights;
}

const apply = (fns: ((p: Vec3) => Vec3)[], p: Vec3) => fns.reduce((q, f) => f(q), p);

/** 書本自身座標 → 場景座標（尚未套相機）。 */
export const toWorld = (p: Vec3, place: Placement): Vec3 => add(apply(place.rotate, p), place.offset);

/** 書本的八個角（書本自身座標）。 */
export const bookCorners = (b: BookBox): Vec3[] => {
  const x = b.w / 2, y = b.h / 2, z = b.t / 2;
  return [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]];
};

/**
 * 場景配置。
 * 立放：書稍微向後倚、斜轉約 40°，同時看到封面與書脊；疊放：三本錯位與角度各不相同；正面：略側。
 * 主燈都在封面那一側，所以書脊會比封面暗一點，像實拍時的側光。
 * 右翻的書整個場景左右對調（繞 y 軸的轉角、左右位移與燈位取反），書脊仍朝向觀看者。
 */
export function planScene(scene: MockupScene, b: BookBox): ScenePlan {
  const big = Math.max(b.w, b.h);
  const m = b.rtl ? -1 : 1;
  let books: Placement[];
  let camera: Camera;
  if (scene === 'stack') {
    // 平放：封面朝上、書脊朝向觀看者、書頭朝左；由下往上三本，錯位與轉角都不一樣
    const lay = (dx: number, dz: number, yaw: number, i: number): Placement => ({
      rotate: [rotX(-90), rotY(m * (90 + yaw))],
      offset: [m * dx, b.t * (i + 0.5), dz],
    });
    books = [lay(-0.045 * b.h, 0.01 * b.w, -2.4, 0), lay(0.03 * b.h, -0.035 * b.w, 3.6, 1), lay(-0.012 * b.h, 0.03 * b.w, -7.5, 2)];
    camera = { rotate: [rotY(m * -24), rotX(24)], distance: big * 4.2 };
  } else if (scene === 'front') {
    books = [{ rotate: [rotY(m * 12)], offset: [0, 0, 0] }];
    camera = { rotate: [rotX(4)], distance: big * 7 };
  } else {
    // 立放：向後倚 5°、轉 40°；相機從稍高處往下看，看得到書頭的書口
    books = [{ rotate: [rotX(-5), rotY(m * 40)], offset: [0, 0, 0] }];
    camera = { rotate: [rotX(16)], distance: big * 3.6 };
  }
  const floorY = Math.min(...books.flatMap((p) => bookCorners(b).map((c) => toWorld(c, p)[1])));
  // 倒影最亮處落在最上面那本書封面靠書脊的上方
  const top = books[books.length - 1]!;
  const p = toCamera([m * -b.w * 0.18, b.h * 0.22, b.t / 2], top, camera);
  const n = norm(rotateOnly(camera.rotate, rotateOnly(top.rotate, [0, 0, 1])));
  const lights: Lights = { key: [m * big * 1.0, big * 2.1, big * 1.3], fill: [m * -big * 1.6, big * 0.35, big * 0.9], sheen: reflectView(p, n, camera) };
  return { books, camera, floorY, lights };
}

/** 視線在表面上的反射方向（相機座標）：從點 p 看向相機的方向，對法線 n 鏡射。 */
export function reflectView(p: Vec3, n: Vec3, cam: Camera): Vec3 {
  const v = norm(sub([0, 0, cam.distance], p));
  const k = 2 * dot(n, v);
  return norm([k * n[0] - v[0], k * n[1] - v[1], k * n[2] - v[2]]);
}

/** 書本自身座標 → 相機座標（尚未透視）。 */
export function toCamera(p: Vec3, place: Placement, cam: Camera): Vec3 {
  return apply(cam.rotate, toWorld(p, place));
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

/** 地面在相機座標的平面：法線 n，n·p = d。 */
export const floorPlane = (plan: ScenePlan) => ({ n: norm(rotateOnly(plan.camera.rotate, [0, 1, 0])), d: plan.floorY });

/** 表面質感：反光強度與集中程度。亮面覆膜反光強而集中，霧面寬而淡，書口幾乎不反光。 */
export interface Finish {
  /** 反光最強時加多少亮度 */
  ks: number;
  /** 反射方向與主燈方向的餘弦：低於 lo 不反光，高於 hi 反光最強；範圍越窄光帶越銳利 */
  lo: number;
  hi: number;
}
export const PAPER_FINISH: Record<MockupPaper, Finish> = {
  gloss: { ks: 0.24, lo: 0.975, hi: 0.9995 },
  matte: { ks: 0.09, lo: 0.9, hi: 1 },
  linen: { ks: 0.04, lo: 0.88, hi: 1 },
  kraft: { ks: 0.03, lo: 0.88, hi: 1 },
};
export const EDGE_FINISH: Finish = { ks: 0, lo: 0, hi: 1 };

/**
 * 某一點的受光（相機座標）：環境光＋主燈（點光源，距離越遠越暗）＋補光，再加反光。
 * 回傳 1 約為正常亮度，小於 1 變暗，大於 1 為高光。floorH 是此點離地面的高度（毫米），貼近地面時略暗（接觸處的環境遮蔽）。
 */
export function lightAt(p: Vec3, n: Vec3, plan: ScenePlan, finish: Finish, floorH = Infinity, aoMm = 10): number {
  const { key, fill } = plan.lights;
  const toKey = sub(key, p);
  const l = norm(toKey);
  const att = Math.min(1.25, (Math.hypot(...key) / Math.hypot(...toKey)) ** 2);
  const nl = dot(n, l);
  const diff = Math.max(0, nl) * att;
  const df = Math.max(0, dot(n, norm(sub(fill, p))));
  // 反光：視線經表面反射的方向越接近柔光箱的倒影方向越亮；透視下平面各點的反射方向不同，形成一片柔和的亮區
  const facing = dot(n, sub([0, 0, plan.camera.distance], p)) > 0;
  const t = Math.min(1, Math.max(0, (dot(reflectView(p, n, plan.camera), plan.lights.sheen) - finish.lo) / (finish.hi - finish.lo)));
  const spec = facing ? finish.ks * t * t * (3 - 2 * t) : 0;
  const ao = Number.isFinite(floorH) ? 0.22 * Math.exp(-Math.max(0, floorH) / aoMm) : 0;
  return 0.56 + 0.5 * diff + 0.12 * df + spec - ao;
}

/** 受光值轉成疊在面上的顏色與不透明度：暗處疊半透明黑，高光疊半透明白。 */
export function lightOverlay(I: number): [number, number] {
  return I < 1 ? [0, Math.min(0.6, (1 - I) * 0.85)] : [255, Math.min(0.32, (I - 1) * 0.8)];
}

/** 投到地面（或另一個平面）的影子：沿主燈方向把每個點投到平面上（相機座標）。主燈不在該點上方時略過。 */
export function castShadow(points: Vec3[], plan: ScenePlan, plane = floorPlane(plan)): Vec3[] {
  const { n, d } = plane;
  const L = plan.lights.key;
  const out: Vec3[] = [];
  for (const p of points) {
    const dir = sub(p, L);
    const den = dot(n, dir);
    if (den >= -1e-9) continue;
    const t = (d - dot(n, L)) / den;
    out.push(add(L, [dir[0] * t, dir[1] * t, dir[2] * t]));
  }
  return out;
}

/** 二維凸包（單調鏈）。 */
export function hull(pts: Vec2[]): Vec2[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const chain = (src: Vec2[]) => {
    const out: Vec2[] = [];
    for (const q of src) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, q) <= 0) out.pop();
      out.push(q);
    }
    return out;
  };
  const lower = chain(p), upper = chain([...p].reverse());
  return lower.slice(0, -1).concat(upper.slice(0, -1));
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
 * 把一張貼圖依透視貼到一個四邊形面上：在面上切成格子，每格以仿射對應近似透視，格子越密越接近真實透視。
 * 格數依面在畫面上的大小決定（約每 28 像素一格），很窄的面（書脊、書口）不會切出細於一像素的格子；
 * 每格往外擴半個像素，相鄰格子重疊，接縫不會透出底色或留下細線。
 */
export function drawTexturedFace(ctx: Ctx, img: CanvasImageSource & { width: number; height: number }, corners: [Vec3, Vec3, Vec3, Vec3], toScreen: (p: Vec3) => Vec2, maxCells = 16) {
  const [tl, tr, br, bl] = corners;
  const W = img.width, H = img.height;
  const len = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const [s0, s1, s2, s3] = [tl, tr, br, bl].map(toScreen) as [Vec2, Vec2, Vec2, Vec2];
  const nu = Math.max(1, Math.min(maxCells, Math.ceil(Math.max(len(s0, s1), len(s3, s2)) / 28)));
  const nv = Math.max(1, Math.min(maxCells, Math.ceil(Math.max(len(s0, s3), len(s1, s2)) / 28)));
  const grid: Vec2[][] = [];
  for (let j = 0; j <= nv; j++) {
    const row: Vec2[] = [];
    const L = lerp3(tl, bl, j / nv), R = lerp3(tr, br, j / nv);
    for (let i = 0; i <= nu; i++) row.push(toScreen(lerp3(L, R, i / nu)));
    grid.push(row);
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const u0 = (i / nu) * W, u1 = ((i + 1) / nu) * W, v0 = (j / nv) * H, v1 = ((j + 1) / nv) * H;
      const q: Vec2[] = [grid[j]![i]!, grid[j]![i + 1]!, grid[j + 1]![i + 1]!, grid[j + 1]![i]!];
      // 仿射由三個角決定；第四個角的透視誤差在小格子裡不到一像素
      const m = affine([[u0, v0], [u1, v0], [u0, v1]], [q[0]!, q[1]!, q[3]!]);
      if (!m) continue;
      const cx = q.reduce((a2, p) => a2 + p[0], 0) / 4, cy = q.reduce((a2, p) => a2 + p[1], 0) / 4;
      ctx.save();
      ctx.beginPath();
      q.forEach((p, k) => {
        const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1;
        const x = p[0] + Math.sign(dx) * 0.5 + (dx / l) * 0.2, y = p[1] + Math.sign(dy) * 0.5 + (dy / l) * 0.2;
        if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.clip();
      ctx.transform(...m);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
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

/** 可無縫拼接的平滑雜訊（cells × cells 個格點，雙線性插值），值在 0 到 1。 */
function tileNoise(size: number, cells: number, r: () => number): Float32Array {
  const g = Array.from({ length: cells * cells }, () => r());
  const at = (i: number, j: number) => g[((j + cells) % cells) * cells + ((i + cells) % cells)]!;
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells, j = Math.floor(fy), ty = fy - j, sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, i = Math.floor(fx), tx = fx - i, sx = tx * tx * (3 - 2 * tx);
      const a = at(i, j) + (at(i + 1, j) - at(i, j)) * sx;
      const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
      out[y * size + x] = a + (b - a) * sy;
    }
  }
  return out;
}

/**
 * 紙張質感的拼貼圖（灰階，以「色彩增值」疊在封面上），可無縫拼接。全部以程式產生。
 * 大塊的淡斑（紙漿雲紋）＋細紋理＋極細的顆粒；布紋加經緯紗線，牛皮紋加纖維。
 */
export function paperTile(paper: MockupPaper, make: MakeCanvas = defaultCanvas): HTMLCanvasElement {
  const S = 256;
  const c = make(S, S);
  const ctx = c.getContext('2d')!;
  const r = rng(paper === 'linen' ? 11 : paper === 'kraft' ? 23 : paper === 'gloss' ? 3 : 5);
  const cloud = tileNoise(S, 4, r), mid = tileNoise(S, 24, r), fine = tileNoise(S, 96, r);
  const [a1, a2, a3] = paper === 'gloss' ? [3, 1.5, 2] : paper === 'matte' ? [4, 2.5, 4] : paper === 'linen' ? [6, 6, 6] : [12, 9, 8];
  const img = ctx.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const v = 255 - cloud[i]! * a1 - mid[i]! * a2 - fine[i]! * a3;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  if (paper === 'linen') {
    // 經緯交織：細的水平與垂直紗線，粗細與深淺不一
    for (let k = 0; k < 2; k++) {
      for (let p = 0; p < S; p += 2) {
        ctx.globalAlpha = 0.04 + r() * 0.07;
        ctx.fillStyle = '#5a5a5a';
        if (k === 0) ctx.fillRect(0, p + r(), S, 0.8 + r() * 0.6);
        else ctx.fillRect(p + r(), 0, 0.8 + r() * 0.6, S);
      }
    }
  } else if (paper === 'kraft') {
    // 纖維：短而彎的細線（畫在拼貼範圍內，避免拼接處斷開）
    ctx.strokeStyle = '#4a4a4a';
    for (let k = 0; k < 520; k++) {
      ctx.globalAlpha = 0.04 + r() * 0.09;
      ctx.lineWidth = 0.4 + r() * 0.7;
      const l = 3 + r() * 12, x = l + r() * (S - 2 * l), y = l + r() * (S - 2 * l), a = r() * Math.PI;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 3, y + Math.sin(a) * l * 0.5 + (r() - 0.5) * 3, x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  return c;
}

/**
 * 書口（書頁的側面）：一張張紙疊出的細線，深淺不一；靠近封面處略暗（紙頁之間的陰影），
 * 外圍是封面或書殼的厚度（封面材料的顏色）。貼圖 u = 長邊、v = 厚度。
 */
export function edgeTexture(lenMm: number, thickMm: number, b: BookBox, coverColor: string, pxPerMm: number, make: MakeCanvas = defaultCanvas): HTMLCanvasElement {
  const w = Math.max(2, Math.round(lenMm * pxPerMm)), h = Math.max(2, Math.round(thickMm * pxPerMm));
  const c = make(w, h);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = coverColor;
  ctx.fillRect(0, 0, w, h);
  const bd = Math.max(1, b.board * pxPerMm), sq = b.square * pxPerMm;
  const x0 = sq, x1 = w - sq, y0 = bd, y1 = h - bd;
  if (x1 > x0 && y1 > y0) {
    ctx.fillStyle = '#f3efe6';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const r = rng(7);
    // 紙層：約每 0.12 mm 一張，深淺隨機；偶爾一條稍亮的紙邊
    const step = Math.max(0.9, pxPerMm * 0.12);
    for (let y = y0; y < y1; y += step * (0.75 + r() * 0.5)) {
      const k = r();
      ctx.globalAlpha = k < 0.12 ? 0.35 : 0.05 + r() * 0.13;
      ctx.fillStyle = k < 0.12 ? '#ffffff' : '#7d7465';
      ctx.fillRect(x0, y, x1 - x0, Math.max(0.5, step * 0.45));
    }
    // 沿長邊的細微起伏（紙張裁切的不平整）
    for (let x = x0; x < x1; x += 2 + r() * 6) {
      ctx.globalAlpha = 0.015 + r() * 0.025;
      ctx.fillStyle = r() < 0.5 ? '#000000' : '#ffffff';
      ctx.fillRect(x, y0, 1 + r() * 2, y1 - y0);
    }
    ctx.globalAlpha = 1;
    // 靠近封面的兩側稍暗
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, 'rgba(60,50,35,0.22)');
    g.addColorStop(0.12, 'rgba(60,50,35,0)');
    g.addColorStop(0.88, 'rgba(60,50,35,0)');
    g.addColorStop(1, 'rgba(60,50,35,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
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
  /** 勒口（只有立體翻頁需要：掀開封面看得到） */
  frontFlap?: HTMLCanvasElement;
  backFlap?: HTMLCanvasElement;
  pxPerMm: number;
}

/** 封面面加上紙張質感（色彩增值）。 */
export function texturedFace(src: HTMLCanvasElement, paper: MockupPaper, pxPerMm: number, make: MakeCanvas = defaultCanvas): HTMLCanvasElement {
  const c = make(src.width, src.height);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  // 拼貼的實際大小：布紋與牛皮紋約 14 mm 一格，霧面與光面約 18 mm（大塊雲紋不至於重複得太明顯）。
  // 先把拼貼縮放成整數像素再逐格畫上，不依賴瀏覽器的圖樣縮放，接縫處不會出現細線。
  const T = Math.max(8, Math.round((paper === 'linen' || paper === 'kraft' ? 14 : 18) * pxPerMm));
  const tile = paperTile(paper, make);
  const scaled = make(T, T);
  const sctx = scaled.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(tile, 0, 0, T, T);
  ctx.globalCompositeOperation = 'multiply';
  for (let y = 0; y < c.height; y += T) for (let x = 0; x < c.width; x += T) ctx.drawImage(scaled, x, y);
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

export const BACKDROPS: Record<MockupBackdrop, { top: string; bottom: string; glow: string; shadow: number; label: string }> = {
  light: { top: '#ededeb', bottom: '#c4c3c0', glow: 'rgba(255,255,255,0.6)', shadow: 0.55, label: 'rgba(60,60,60,.7)' },
  dark: { top: '#3a3a3a', bottom: '#151515', glow: 'rgba(255,255,255,0.12)', shadow: 0.8, label: 'rgba(230,230,230,.7)' },
  white: { top: '#ffffff', bottom: '#f4f4f4', glow: 'rgba(255,255,255,0)', shadow: 0.35, label: 'rgba(60,60,60,.7)' },
};

/** 畫一個模糊的多邊形（用陰影的模糊，各瀏覽器都支援）：形狀本身畫在畫面外，只留下它的影子。 */
function blurredPolygon(ctx: Ctx, pts: Vec2[], color: string, blur: number) {
  if (pts.length < 3) return;
  const off = 100000;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = Math.max(0, blur);
  ctx.shadowOffsetX = off;
  ctx.fillStyle = '#000';
  polygon(ctx, pts.map((p) => [p[0] - off, p[1]]));
  ctx.fill();
  ctx.restore();
}

/**
 * 貼圖比面在畫面上的大小大很多時（例如很窄的書脊、平放時被壓扁的封面），先逐次減半縮小再貼，
 * 避免直接大幅縮小造成的摩爾紋與鋸齒線。
 */
export function fitTexture(img: HTMLCanvasElement, quad: [Vec2, Vec2, Vec2, Vec2], make: MakeCanvas = defaultCanvas): HTMLCanvasElement {
  const len = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const [tl, tr, br, bl] = quad;
  const needW = Math.max(2, Math.ceil(Math.max(len(tl, tr), len(bl, br)) * 1.5));
  const needH = Math.max(2, Math.ceil(Math.max(len(tl, bl), len(tr, br)) * 1.5));
  let cur = img;
  while (cur.width > needW * 2 || cur.height > needH * 2) {
    const w = cur.width > needW * 2 ? Math.ceil(cur.width / 2) : cur.width;
    const h = cur.height > needH * 2 ? Math.ceil(cur.height / 2) : cur.height;
    const next = make(w, h);
    const nctx = next.getContext('2d')!;
    nctx.imageSmoothingEnabled = true;
    nctx.imageSmoothingQuality = 'high';
    nctx.drawImage(cur, 0, 0, w, h);
    if (cur !== img) cur.width = cur.height = 0;
    cur = next;
  }
  return cur;
}

/**
 * 一個面的光影貼圖：在面上取 G × G 個點算受光，暗處黑、亮處白，以半透明疊上去；
 * 貼圖縮放時平滑內插，看起來就是連續的明暗變化。
 */
function lightTexture(corners: [Vec3, Vec3, Vec3, Vec3], normal: Vec3, plan: ScenePlan, finish: Finish, aoMm: number, make: MakeCanvas, G = 24): HTMLCanvasElement {
  const c = make(G, G);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(G, G);
  const [tl, tr, br, bl] = corners;
  const { n: fn, d } = floorPlane(plan);
  for (let j = 0; j < G; j++) {
    const L = lerp3(tl, bl, (j + 0.5) / G), R = lerp3(tr, br, (j + 0.5) / G);
    for (let i = 0; i < G; i++) {
      const p = lerp3(L, R, (i + 0.5) / G);
      const [v, a] = lightOverlay(lightAt(p, normal, plan, finish, dot(fn, p) - d, aoMm));
      const k = (j * G + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = v;
      img.data[k + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * 畫出整張成品樣張。width × height 為輸出像素。回傳每本書在畫面上的外框（測試與除錯用）。
 */
export function drawMockup(ctx: Ctx, width: number, height: number, faces: MockupFaces, box: BookBox, opt: MockupOptions, make: MakeCanvas = defaultCanvas) {
  const plan = planScene(opt.scene, box);
  const cam = plan.camera;
  const corners = plan.books.map((place) => bookCorners(box).map((c) => toCamera(c, place, cam)));
  const shadowPts = castShadow(corners.flat(), plan);
  // 求書本與影子的投影範圍，把整個場景縮放置中，四周留白（影子邊緣很淡，只算一部分）
  const bookPts = corners.flat().map((p) => project(p, cam));
  const shadowCenter = (() => { const all = corners.flat(); const c = all.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3); return project([c[0] / all.length, c[1] / all.length, c[2] / all.length], cam); })();
  const shadowFit = shadowPts.map((p) => project(p, cam)).map((q): Vec2 => [shadowCenter[0] + (q[0] - shadowCenter[0]) * 0.6, shadowCenter[1] + (q[1] - shadowCenter[1]) * 0.6]);
  const fit = [...bookPts, ...shadowFit];
  const minX = Math.min(...fit.map((p) => p[0])), maxX = Math.max(...fit.map((p) => p[0]));
  const minY = Math.min(...fit.map((p) => p[1])), maxY = Math.max(...fit.map((p) => p[1]));
  const margin = opt.scene === 'front' ? 0.13 : 0.12;
  const s = Math.min((width * (1 - 2 * margin)) / (maxX - minX), (height * (1 - 2 * margin)) / (maxY - minY));
  const ox = width / 2 - ((minX + maxX) / 2) * s;
  const oy = height / 2 - ((minY + maxY) / 2) * s;
  const screen = (p: Vec3): Vec2 => { const q = project(p, cam); return [ox + q[0] * s, oy + q[1] * s]; };
  const bookPx = box.h * s;

  // 背景：上亮下暗的攝影棚，書本落地處一帶最亮
  const bd = BACKDROPS[opt.backdrop];
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, bd.top);
  bg.addColorStop(1, bd.bottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  const base = screen(corners[0]!.reduce((a, p) => add(a, [p[0] / 8, 0, p[2] / 8]), [0, plan.floorY, 0] as Vec3));
  const glow = ctx.createRadialGradient(base[0], base[1], 0, base[0], base[1], Math.max(width, height) * 0.7);
  glow.addColorStop(0, bd.glow);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 地面陰影：主燈投下的柔和影子＋書本落地處的接觸陰影
  const a = bd.shadow;
  const cast = hull(shadowPts.map(screen));
  blurredPolygon(ctx, cast, `rgba(0,0,0,${0.3 * a})`, bookPx * 0.06);
  blurredPolygon(ctx, cast, `rgba(0,0,0,${0.18 * a})`, bookPx * 0.02);
  const { n: fn, d: fd } = floorPlane(plan);
  const onFloor = corners[0]!.filter((p) => Math.abs(dot(fn, p) - fd) < Math.max(0.5, box.t * 0.02));
  const footprint = hull((onFloor.length >= 2 ? onFloor : corners[0]!).map(screen));
  blurredPolygon(ctx, footprint, `rgba(0,0,0,${0.55 * a})`, bookPx * 0.012);
  blurredPolygon(ctx, footprint, `rgba(0,0,0,${0.7 * a})`, bookPx * 0.003);

  const color = edgeColor(faces.front);
  const paperFinish = PAPER_FINISH[opt.paper];
  const tex: Partial<Record<FaceId, HTMLCanvasElement>> = {
    front: texturedFace(faces.front, opt.paper, faces.pxPerMm, make),
    spine: texturedFace(faces.spine, opt.paper, faces.pxPerMm, make),
    back: texturedFace(faces.back, opt.paper, faces.pxPerMm, make),
  };
  const edgePx = Math.min(faces.pxPerMm, 10);
  const edgeTex = (id: FaceId) => {
    if (tex[id]) return tex[id]!;
    tex[id] = id === 'fore' ? edgeTexture(box.h, box.t, box, color, edgePx, make) : edgeTexture(box.w, box.t, box, color, edgePx, make);
    return tex[id]!;
  };
  // 書口面：貼圖 u = 長邊、v = 厚度；四角順序對應 bookFaces 的定義
  const edgeCorners = (f: ReturnType<typeof placeFace>): [Vec3, Vec3, Vec3, Vec3] => {
    const [p0, p1, p2, p3] = f.corners;
    // fore：bookFaces 的 u = 厚、v = 長，轉成 u = 長、v = 厚
    return f.id === 'fore' ? [p1, p2, p3, p0] : [p0, p1, p2, p3];
  };
  const aoMm = Math.max(4, box.h * 0.045);

  const boxes: { minX: number; maxX: number; minY: number; maxY: number }[] = [];
  plan.books.forEach((place, bi) => {
    // 疊放：這本書的影子落在下面那本的封面上（只畫在那本封面的範圍內）
    if (bi > 0) {
      const lower = placeFace(bookFaces(box).find((f) => f.id === 'front')!, plan.books[bi - 1]!, cam);
      const plane = { n: lower.normal, d: dot(lower.normal, lower.center) };
      const onLower = hull(castShadow(corners[bi]!, plan, plane).map(screen));
      ctx.save();
      polygon(ctx, lower.corners.map(screen));
      ctx.clip();
      blurredPolygon(ctx, onLower, `rgba(0,0,0,${0.32 * a})`, bookPx * 0.018);
      blurredPolygon(ctx, hull(corners[bi]!.filter((p) => Math.abs(dot(plane.n, p) - plane.d) < box.t * 0.05).map(screen)), `rgba(0,0,0,${0.45 * a})`, bookPx * 0.004);
      ctx.restore();
    }
    const placed = bookFaces(box).map((f) => placeFace(f, place, cam)).filter((f) => f.visible);
    // 同一本書（凸多面體）的可見面不會互相遮擋；面的中心越遠越先畫，避免數值誤差
    placed.sort((p, q) => p.center[2] - q.center[2]);
    for (const f of placed) {
      const isCover = f.id === 'front' || f.id === 'back' || f.id === 'spine';
      const img = isCover ? tex[f.id]! : edgeTex(f.id);
      const fc = isCover ? f.corners : edgeCorners(f);
      // 光影（連續的明暗、反光與貼地處的暗角）先疊進貼圖，再整張貼到面上，三角形接縫就不會重複疊色
      const lit = make(img.width, img.height);
      const lctx = lit.getContext('2d')!;
      lctx.drawImage(img, 0, 0);
      lctx.imageSmoothingEnabled = true;
      lctx.imageSmoothingQuality = 'high';
      lctx.drawImage(lightTexture(fc, f.normal, plan, isCover ? paperFinish : EDGE_FINISH, aoMm, make), 0, 0, img.width, img.height);
      const fitted = fitTexture(lit, fc.map(screen) as [Vec2, Vec2, Vec2, Vec2], make);
      drawTexturedFace(ctx, fitted, fc, screen, isCover ? 18 : 6);
      if (fitted !== lit) fitted.width = fitted.height = 0;
      lit.width = lit.height = 0;
      // 稜線的細微高光，讓書角不至於糊在一起
      const pts = f.corners.map(screen);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = Math.max(0.5, width / 2400);
      polygon(ctx, pts);
      ctx.stroke();
    }
    const pts = corners[bi]!.map(screen);
    boxes.push({ minX: Math.min(...pts.map((p) => p[0])), maxX: Math.max(...pts.map((p) => p[0])), minY: Math.min(...pts.map((p) => p[1])), maxY: Math.max(...pts.map((p) => p[1])) });
  });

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
