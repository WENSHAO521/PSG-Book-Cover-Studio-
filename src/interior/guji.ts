/**
 * 古籍版式（2026-12-11）：仿刻本的版框、界行、版心（象鼻、魚尾）參數化系統。
 *
 * 四款預設取自使用者上傳的四張版式參數表（只取數值，不取圖面）；所有長度單位為毫米。
 * - 正文模板「古籍刻本」（psg-cn-guji）直排，每頁畫半葉版框：版心放在切口一側，書名與葉碼直書在版心裡。
 *   排版行距＝界行寬（引擎的直排網格把每一行對齊到界行上），所以文字永遠落在兩條欄線之間。
 * - gujiLeafSVG() 畫整葉（兩個半葉＋中縫版心），給線裝書印刷或做版框底紙用。
 *
 * 參數不合開本時整體等比縮小（不改比例），並在 gujiFit() 回報縮放比例。
 */

export type GujiBorder = 'four-double' | 'four-single' | 'side-double';
/** 魚尾方向：順尾（上下同向）、逆尾（上下相對）、單魚尾（只有上魚尾） */
export type GujiTail = 'shun' | 'ni' | 'single';
export type GujiColor = 'black' | 'cyan' | 'green' | 'red';

export interface GujiParams {
  /** 從哪個預設改來（只作顯示） */
  preset?: string;
  /** 版框粗細 */
  frame: number;
  /** 欄線粗細 */
  rule: number;
  /** 四周雙邊、四周單邊、左右雙邊 */
  border: GujiBorder;
  /** 半葉行數 */
  rows: number;
  /** 界行寬（每行寬） */
  pitch: number;
  /** 版框高（外框上緣到下緣） */
  height: number;
  /** 中縫（版心）寬 */
  heart: number;
  /** 上、下象鼻高 */
  noseTop: number;
  noseBottom: number;
  /** 象鼻粗（黑口寬；等於中縫寬就是大黑口，1 mm 左右是線黑口） */
  noseWidth: number;
  tail: GujiTail;
  /** 魚尾數量 1–4 */
  fish: 1 | 2 | 3 | 4;
  /** 黑魚尾（實心）；否則白魚尾（只描邊） */
  blackFish: boolean;
  color: GujiColor;
}

export const GUJI_TEMPLATE = 'psg-cn-guji';

export const GUJI_COLORS: Record<GujiColor, { name: string; hex: string }> = {
  black: { name: '黑', hex: '#1d1b18' },
  cyan: { name: '青', hex: '#1f5f7a' },
  green: { name: '綠', hex: '#2f6b47' },
  red: { name: '紅', hex: '#b3322b' },
};

export const GUJI_BORDERS: Record<GujiBorder, string> = { 'four-double': '四周雙邊', 'four-single': '四周單邊', 'side-double': '左右雙邊' };
export const GUJI_TAILS: Record<GujiTail, string> = { shun: '順尾', ni: '逆尾', single: '單魚尾' };

/**
 * 四款預設（依使用者的四張參數表）。
 * 第四款參數表的「顏色」欄寫「青」，但版面畫成黑色；這裡依畫面用黑色，要青色可在顏色裡改。
 */
export const GUJI_PRESETS: { id: string; name: string; note: string; params: GujiParams }[] = [
  {
    id: 'zhu', name: '朱絲單邊', note: '四周單邊、半葉十行、大黑口單黑魚尾，紅色版框',
    params: { frame: 3, rule: 0.3, border: 'four-single', rows: 10, pitch: 12, height: 220, heart: 24, noseTop: 49, noseBottom: 30, noseWidth: 12, tail: 'single', fish: 1, blackFish: true, color: 'red' },
  },
  {
    id: 'lv', name: '綠格雙邊', note: '左右雙邊、半葉十行、線黑口，四順黑魚尾，綠色版框',
    params: { frame: 4, rule: 0.5, border: 'side-double', rows: 10, pitch: 12, height: 210, heart: 12, noseTop: 50, noseBottom: 40, noseWidth: 1, tail: 'shun', fish: 4, blackFish: true, color: 'green' },
  },
  {
    id: 'qing', name: '青格疏行', note: '四周單邊、半葉八行、黑口，雙逆黑魚尾，青色版框',
    params: { frame: 3, rule: 0.3, border: 'four-single', rows: 8, pitch: 15, height: 220, heart: 15, noseTop: 50, noseBottom: 40, noseWidth: 5, tail: 'ni', fish: 2, blackFish: true, color: 'cyan' },
  },
  {
    id: 'mo', name: '墨板大字', note: '四周雙邊、半葉七行大字、黑口，三順黑魚尾，黑色版框',
    params: { frame: 4, rule: 0.5, border: 'four-double', rows: 7, pitch: 18, height: 210, heart: 18, noseTop: 50, noseBottom: 40, noseWidth: 5, tail: 'shun', fish: 3, blackFish: true, color: 'black' },
  },
];

export const DEFAULT_GUJI: GujiParams = { preset: 'zhu', ...GUJI_PRESETS[0]!.params };

/** 可調範圍（毫米）；UI 與讀檔共用 */
export const GUJI_LIMITS = {
  frame: [0.2, 8], rule: [0.1, 2], rows: [4, 14], pitch: [6, 25], height: [80, 320], heart: [4, 40],
  noseTop: [0, 120], noseBottom: [0, 120], noseWidth: [0.2, 40],
} as const;

const clamp = (v: unknown, [lo, hi]: readonly [number, number], d: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d;
  return Math.min(hi, Math.max(lo, n));
};
const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);

/** 讀檔或 UI 輸入：不合法的值換成預設、超出範圍的夾回來；回傳一份新的參數 */
export function sanitizeGuji(raw: unknown): GujiParams {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = GUJI_PRESETS.find((p) => p.id === r.preset)?.params ?? DEFAULT_GUJI;
  const L = GUJI_LIMITS;
  const fish = Math.round(clamp(r.fish, [1, 4], base.fish)) as GujiParams['fish'];
  const tail = pick(r.tail, ['shun', 'ni', 'single'] as const, base.tail);
  return {
    ...(typeof r.preset === 'string' && r.preset.length <= 24 ? { preset: r.preset } : {}),
    frame: clamp(r.frame, L.frame, base.frame),
    rule: clamp(r.rule, L.rule, base.rule),
    border: pick(r.border, ['four-double', 'four-single', 'side-double'] as const, base.border),
    rows: Math.round(clamp(r.rows, L.rows, base.rows)),
    pitch: clamp(r.pitch, L.pitch, base.pitch),
    height: clamp(r.height, L.height, base.height),
    heart: clamp(r.heart, L.heart, base.heart),
    noseTop: clamp(r.noseTop, L.noseTop, base.noseTop),
    noseBottom: clamp(r.noseBottom, L.noseBottom, base.noseBottom),
    noseWidth: clamp(r.noseWidth, L.noseWidth, base.noseWidth),
    tail: tail === 'single' ? 'single' : fish === 1 ? 'single' : tail,
    fish: tail === 'single' ? 1 : fish,
    blackFish: typeof r.blackFish === 'boolean' ? r.blackFish : base.blackFish,
    color: pick(r.color, ['black', 'cyan', 'green', 'red'] as const, base.color),
  };
}

/* ---------------- 幾何 ---------------- */

/** 雙邊的兩線間距 */
const DOUBLE_GAP = 1;
/** 文字上下離框線的留白（毫米，未縮放） */
const PAD = 1.5;
/** 字身與界行寬的比例：古籍刻本的字大約佔行寬七成 */
export const GUJI_LEADING = 1.42;
/** 古籍刻本的字級上限（pt）：大字本的字比一般正文大，其他模板仍是 16 pt */
export const GUJI_MAX_FONT = 28;
/** 字級下限（pt，與 LAYOUT_RANGE.fontSize.min 相同）：版框縮得太小時字會小過這個值 */
export const GUJI_MIN_FONT = 7;
/** 版式邊距上限（與 LAYOUT_RANGE.margin.max 相同） */
const MARGIN_MAX = 50;

/** 單邊的總厚度：外框粗＋（雙邊時）間距與內線 */
function sideThickness(p: GujiParams, side: 'x' | 'y'): number {
  const double = p.border === 'four-double' || (p.border === 'side-double' && side === 'x');
  return p.frame + (double ? DOUBLE_GAP + p.rule : 0);
}

/** 半葉（每頁一個版心）的外框尺寸 */
export function gujiPageFrameSize(p: GujiParams) {
  return { width: p.rows * p.pitch + p.heart + 2 * sideThickness(p, 'x'), height: p.height };
}

/** 整葉（兩個半葉共用中縫版心）的外框尺寸 */
export function gujiLeafSize(p: GujiParams) {
  return { width: 2 * p.rows * p.pitch + p.heart + 2 * sideThickness(p, 'x'), height: p.height };
}

export interface GujiFit {
  /** 等比縮放（1 = 原尺寸） */
  scale: number;
  marginTop: number;
  marginBottom: number;
  /** 訂口 */
  marginInner: number;
  /** 切口（含版心） */
  marginOuter: number;
  fontSize: number;
  leading: number;
  /** 每行字數（約） */
  perColumn: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * 依開本把半葉版框放進頁面：天頭比地腳大（約 3:2）、訂口比切口略寬；放不下就整體縮小。
 * 回傳的邊距與字級直接寫進版式，讓直排網格的行距等於界行寬。
 */
export function gujiFit(p: GujiParams, trim: { width: number; height: number }): GujiFit {
  const f = gujiPageFrameSize(p);
  const scale = Math.min(1, (trim.width - 2 * 8) / f.width, (trim.height - 14 - 10) / f.height);
  const s = Math.max(0.2, scale);
  const restW = trim.width - f.width * s, restH = trim.height - f.height * s;
  // 大開本時版框置中、天頭地腳各自封頂；多出來的寬度留在版心外，網格仍從訂口一側起排
  const inner = Math.min(restW * 0.55, MARGIN_MAX - s * sideThickness(p, 'x')), outer = Math.min(restW - inner, MARGIN_MAX - s * (sideThickness(p, 'x') + p.heart));
  const top = Math.min(restH * 0.6, MARGIN_MAX - s * (sideThickness(p, 'y') + PAD)), bottom = Math.min(restH - top, MARGIN_MAX - s * (sideThickness(p, 'y') + PAD));
  const ty = s * (sideThickness(p, 'y') + PAD), tx = s * sideThickness(p, 'x');
  const pitchPt = (s * p.pitch * 72) / 25.4;
  const fontSize = Math.min(GUJI_MAX_FONT, r2(pitchPt / GUJI_LEADING));
  const textH = f.height * s - 2 * ty;
  return {
    scale: +s.toFixed(4),
    marginTop: r2(top + ty),
    marginBottom: r2(bottom + ty),
    marginInner: r2(inner + tx),
    marginOuter: r2(outer + tx + s * p.heart),
    fontSize,
    // 行距倍數取到四位小數，讓字級×行距盡量等於界行寬
    leading: +(pitchPt / fontSize).toFixed(4),
    perColumn: Math.floor(textH / ((fontSize * 25.4) / 72)),
  };
}

/**
 * 版框太小時（相對開本；半頁已到最多行數時連界行寬一起放大），邊距會超過版式上限 50 mm，排版只能把多出來的空間給版心，
 * 實際行數與框高就和設定不一樣。這裡把框高與半頁行數提高到這個開本排得出的最小值，
 * 讓面板、書內版框和匯出的整葉 SVG／PDF 三者一致。版框太大的情況由 gujiFit 整體縮小處理，
 * 但只縮到字級不小於下限；再大就把框高與行數降到這個開本能保住下限字級的大小。
 */
export function gujiHonor(p: GujiParams, trim: { width: number; height: number }): GujiParams {
  const L = GUJI_LIMITS;
  const sy = sideThickness(p, 'y') + PAD, sx = sideThickness(p, 'x');
  // 天頭佔餘高六成、訂口佔餘寬 55%、切口另含版心：取最緊的一邊
  const restHMax = (MARGIN_MAX - sy) / 0.6;
  const restWMax = Math.min((MARGIN_MAX - sx) / 0.55, (MARGIN_MAX - sx - p.heart) / 0.45);
  const minHeight = Math.ceil((trim.height - restHMax) * 10) / 10;
  const minRows = Math.ceil((trim.width - restWMax - p.heart - 2 * sx) / p.pitch - 1e-9);
  // 版框太大時 gujiFit 會整體縮小，縮到字小於字級下限就存不回版式；框高與行數最多只到字還有下限大的程度
  const sNeed = (GUJI_MIN_FONT * GUJI_LEADING * 25.4) / 72 / p.pitch + 1e-6;
  const maxHeight = Math.floor(((trim.height - 14 - 10) / sNeed) * 10) / 10;
  const maxRows = Math.floor(((trim.width - 2 * 8) / sNeed - p.heart - 2 * sx) / p.pitch);
  let q: GujiParams = {
    ...p,
    height: Math.max(L.height[0], Math.min(L.height[1], maxHeight, Math.max(p.height, minHeight))),
    rows: Math.max(L.rows[0], Math.min(L.rows[1], maxRows, Math.max(p.rows, minRows))),
  };
  // 上面的估算當版框整體縮小時不準（縮小後版框變窄、邊距又超過上限）；逐步微調到排得剛好
  for (let i = 0; i < 400; i++) {
    const v = gujiStrain(q, trim);
    if (!v) break;
    const next = { ...q };
    if (v === 'small') { if (q.rows > L.rows[0] && widthBinds(q, trim)) next.rows--; else if (q.height > L.height[0]) next.height = +(q.height - 1).toFixed(1); else if (q.rows > L.rows[0]) next.rows--; }
    else if (v === 'wide') {
      if (q.rows < L.rows[1]) next.rows++;
      else if (scaleOf(q, trim) < 1 && q.height > L.height[0] && !widthBinds(q, trim)) next.height = +(q.height - 1).toFixed(1);
      else if (q.pitch < L.pitch[1]) next.pitch = +(q.pitch + 0.5).toFixed(1);
    }
    else if (v === 'tall') { if (q.height < L.height[1] && scaleOf(q, trim) >= 1) next.height = +(q.height + 1).toFixed(1); else if (q.rows > L.rows[0] && widthBinds(q, trim)) next.rows--; }
    if (next.rows === q.rows && next.height === q.height && next.pitch === q.pitch) break;
    q = next;
  }
  return q.height === p.height && q.rows === p.rows && q.pitch === p.pitch ? p : q;
}

function scaleOf(p: GujiParams, trim: { width: number; height: number }) {
  const f = gujiPageFrameSize(p);
  return Math.min(1, (trim.width - 2 * 8) / f.width, (trim.height - 14 - 10) / f.height);
}
/** 縮小倍數是不是被寬度卡住 */
function widthBinds(p: GujiParams, trim: { width: number; height: number }) {
  const f = gujiPageFrameSize(p);
  return (trim.width - 2 * 8) / f.width <= (trim.height - 14 - 10) / f.height;
}
/** 版框放進開本後哪裡不合：字小過下限（small）、左右或上下邊距超過上限（wide／tall）；都合就回 null */
function gujiStrain(p: GujiParams, trim: { width: number; height: number }): 'small' | 'wide' | 'tall' | null {
  const f = gujiPageFrameSize(p);
  const s = Math.max(0.2, scaleOf(p, trim));
  if ((s * p.pitch * 72) / 25.4 / GUJI_LEADING < GUJI_MIN_FONT - 0.005) return 'small';
  const sx = sideThickness(p, 'x'), sy = sideThickness(p, 'y') + PAD;
  const restW = trim.width - f.width * s, restH = trim.height - f.height * s;
  if (restW * 0.55 > MARGIN_MAX - s * sx + 1e-6 || restW * 0.45 > MARGIN_MAX - s * (sx + p.heart) + 1e-6) return 'wide';
  if (restH * 0.6 > MARGIN_MAX - s * sy + 1e-6 || restH * 0.4 > MARGIN_MAX - s * sy + 1e-6) return 'tall';
  return null;
}

/** 套用到版式的欄位（邊距、字級、行距、直排）；版框先依開本調到排得出的大小 */
export function gujiLayoutPatch(raw: GujiParams, trim: { width: number; height: number }) {
  const p = gujiHonor(raw, trim);
  const fit = gujiFit(p, trim);
  return {
    guji: p,
    direction: 'vertical' as const,
    columns: 1 as const,
    marginTop: fit.marginTop,
    marginBottom: fit.marginBottom,
    marginInner: fit.marginInner,
    marginOuter: fit.marginOuter,
    fontSize: fit.fontSize,
    leading: fit.leading,
  };
}

/* ---------------- 繪圖 ---------------- */

const n = (v: number) => +v.toFixed(3);

interface Ctx { p: GujiParams; s: number; ink: string }

/** 外框（含雙邊內線）：x0..x1, y0..y1 是框內（文字與版心）區域 */
function frameSVG({ p, s, ink }: Ctx, x0: number, y0: number, x1: number, y1: number): string {
  const out: string[] = [];
  const fr = p.frame * s, ru = p.rule * s, gap = DOUBLE_GAP * s;
  const dx = p.border === 'four-single' ? 0 : gap + ru;
  const dy = p.border === 'four-double' ? gap + ru : 0;
  // 粗外框：四條實心帶，四角接齊
  const ox0 = x0 - dx - fr, ox1 = x1 + dx + fr, oy0 = y0 - dy - fr, oy1 = y1 + dy + fr;
  out.push(`<path fill="${ink}" fill-rule="evenodd" d="M${n(ox0)} ${n(oy0)}H${n(ox1)}V${n(oy1)}H${n(ox0)}Z M${n(ox0 + fr)} ${n(oy0 + fr)}V${n(oy1 - fr)}H${n(ox1 - fr)}V${n(oy0 + fr)}Z"/>`);
  // 雙邊內細線
  if (dx) {
    out.push(`<rect fill="${ink}" x="${n(x0 - ru)}" y="${n(oy0 + fr)}" width="${n(ru)}" height="${n(oy1 - oy0 - 2 * fr)}"/>`);
    out.push(`<rect fill="${ink}" x="${n(x1)}" y="${n(oy0 + fr)}" width="${n(ru)}" height="${n(oy1 - oy0 - 2 * fr)}"/>`);
  }
  if (dy) {
    out.push(`<rect fill="${ink}" x="${n(x0 - ru)}" y="${n(y0 - ru)}" width="${n(x1 - x0 + 2 * ru)}" height="${n(ru)}"/>`);
    out.push(`<rect fill="${ink}" x="${n(x0 - ru)}" y="${n(y1)}" width="${n(x1 - x0 + 2 * ru)}" height="${n(ru)}"/>`);
  }
  return out.join('');
}

/** 欄線：在 xs 每個位置畫一條（線心在界上） */
function rulesSVG({ p, s, ink }: Ctx, xs: number[], y0: number, y1: number): string {
  const ru = p.rule * s;
  return xs.map((x) => `<rect fill="${ink}" x="${n(x - ru / 2)}" y="${n(y0)}" width="${n(ru)}" height="${n(y1 - y0)}"/>`).join('');
}

/** 一個魚尾：寬 w、高 h，flip 為 true 時開叉朝上 */
function fishSVG({ p, s, ink }: Ctx, x0: number, w: number, y: number, h: number, flip: boolean): string {
  const notch = h * 0.55, ru = Math.max(p.rule * s, 0.15);
  // 魚尾本體：平的一邊接一條橫線，另一邊開 V 叉
  const pts = flip
    ? [[x0, y + h], [x0 + w, y + h], [x0 + w, y], [x0 + w / 2, y + notch], [x0, y]]
    : [[x0, y], [x0 + w, y], [x0 + w, y + h], [x0 + w / 2, y + h - notch], [x0, y + h]];
  const d = `M${pts.map(([a, b]) => `${n(a!)} ${n(b!)}`).join('L')}Z`;
  const lineY = flip ? y + h - ru : y;
  const line = `<rect fill="${ink}" x="${n(x0)}" y="${n(lineY)}" width="${n(w)}" height="${n(ru)}"/>`;
  return p.blackFish ? `<path fill="${ink}" d="${d}"/>${line}` : `<path fill="none" stroke="${ink}" stroke-width="${n(ru)}" stroke-linejoin="miter" d="${d}"/>${line}`;
}

export interface HeartZones {
  /** 書名區上緣、葉碼區下緣（頁面座標，毫米） */
  titleTop: number;
  folioBottom: number;
}

/** 版心：象鼻與魚尾。x0..x0+w 是版心寬，y0..y1 是框內高 */
function heartSVG(ctx: Ctx, x0: number, w: number, y0: number, y1: number): { svg: string; zones: HeartZones } {
  const { p, s, ink } = ctx;
  const out: string[] = [];
  const nw = Math.min(w, p.noseWidth * s), nx = x0 + (w - nw) / 2;
  const top = Math.min(p.noseTop * s, (y1 - y0) * 0.4), bottom = Math.min(p.noseBottom * s, (y1 - y0) * 0.4);
  if (top > 0) out.push(`<rect fill="${ink}" x="${n(nx)}" y="${n(y0)}" width="${n(nw)}" height="${n(top)}"/>`);
  if (bottom > 0) out.push(`<rect fill="${ink}" x="${n(nx)}" y="${n(y1 - bottom)}" width="${n(nw)}" height="${n(bottom)}"/>`);
  const fh = Math.min(Math.max(w * 0.5, 4 * s), 9 * s), gap = 1.2 * s;
  const count = p.tail === 'single' ? 1 : p.fish;
  const upper = count === 1 ? 1 : Math.ceil(count / 2), lower = count - upper;
  let y = y0 + top;
  for (let i = 0; i < upper; i++) { out.push(fishSVG(ctx, x0, w, y, fh, false)); y += fh + gap; }
  const titleTop = y + 2 * s;
  let yb = y1 - bottom;
  for (let i = 0; i < lower; i++) { yb -= fh; out.push(fishSVG(ctx, x0, w, yb, fh, p.tail === 'ni')); yb -= gap; }
  return { svg: out.join(''), zones: { titleTop, folioBottom: yb - 2 * s } };
}

const wrap = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}mm" height="${n(h)}mm" viewBox="0 0 ${n(w)} ${n(h)}" preserveAspectRatio="none">${body}</svg>`;

export interface GujiPageGeometry {
  /** 版式的實際界行寬（毫米） */
  pitch: number;
  scale: number;
  rows: number;
  /** 框內區域（頁面座標） */
  inner: { x0: number; y0: number; x1: number; y1: number };
  heart: { x: number; w: number };
  zones: HeartZones;
  svg: string;
}

/**
 * 一頁的半葉版框，對齊實際版式（邊距、字級、行距）：文字從版心的另一側（訂口）開始排，
 * 每一行剛好落在兩條欄線之間；版心貼在最後一行外側（切口）。outer 是切口在頁面的哪一邊。
 */
export function gujiPage(p: GujiParams, page: { width: number; height: number; marginTop: number; marginBottom: number; marginInner: number; marginOuter: number; fontSize: number; leading: number }, outer: 'left' | 'right'): GujiPageGeometry {
  const pitch = (page.fontSize * page.leading * 25.4) / 72;
  const s = pitch / p.pitch;
  const ctx: Ctx = { p, s, ink: GUJI_COLORS[p.color].hex };
  const bodyL = outer === 'left' ? page.marginOuter : page.marginInner;
  const bodyR = page.width - (outer === 'left' ? page.marginInner : page.marginOuter);
  const rows = Math.max(1, Math.floor((bodyR - bodyL) / pitch + 0.02));
  const pad = PAD * s;
  const y0 = page.marginTop - pad, y1 = page.height - page.marginBottom + pad;
  const heartW = p.heart * s;
  // 直排從右往左：文字欄靠在版心對側的版心邊（右頁靠右、左頁靠左）
  let x0: number, x1: number, hx: number, lines: number[];
  if (outer === 'left') {
    x1 = bodyR; const textL = bodyR - rows * pitch; hx = textL - heartW; x0 = hx;
    lines = Array.from({ length: rows }, (_, i) => textL + i * pitch);
  } else {
    const textR = bodyR; const textL = textR - rows * pitch; x0 = textL; hx = textR; x1 = textR + heartW;
    lines = Array.from({ length: rows }, (_, i) => textL + (i + 1) * pitch);
  }
  const heart = heartSVG(ctx, hx, heartW, y0, y1);
  const svg = wrap(page.width, page.height, frameSVG(ctx, x0, y0, x1, y1) + rulesSVG(ctx, lines, y0, y1) + heart.svg);
  return { pitch, scale: s, rows, inner: { x0, y0, x1, y1 }, heart: { x: hx, w: heartW }, zones: heart.zones, svg };
}

/**
 * 整葉版框（一張紙對折成兩個半葉）：左右各一個半葉的界行，中間共用版心。
 * margin 是紙邊到外框的留白（毫米）；回傳 SVG 字串與紙張尺寸。
 */
export function gujiLeafSVG(p: GujiParams, margin = 15): { svg: string; width: number; height: number } {
  const ctx: Ctx = { p, s: 1, ink: GUJI_COLORS[p.color].hex };
  const leaf = gujiLeafSize(p);
  const W = leaf.width + 2 * margin, H = leaf.height + 2 * margin;
  const t = sideThickness(p, 'x'), ty = sideThickness(p, 'y');
  const x0 = margin + t, x1 = W - margin - t, y0 = margin + ty, y1 = H - margin - ty;
  const hx = x0 + p.rows * p.pitch;
  const lines = [
    ...Array.from({ length: p.rows }, (_, i) => x0 + (i + 1) * p.pitch),
    ...Array.from({ length: p.rows }, (_, i) => hx + p.heart + i * p.pitch),
  ];
  const heart = heartSVG(ctx, hx, p.heart, y0, y1);
  return { svg: wrap(W, H, frameSVG(ctx, x0, y0, x1, y1) + rulesSVG(ctx, lines, y0, y1) + heart.svg), width: W, height: H };
}

/** SVG 放進 CSS url()：單引號與括號也轉碼，可以安全放進行內樣式 */
export const svgCssUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29')}")`;

/**
 * 古籍刻本模板的頁面變數（放在 .ip-book 上）：左右頁的版框底圖、版心位置與書名／葉碼區。
 * 只在直排時生效；橫排時不畫版框（古籍版式只有直排）。
 */
export function gujiVars(p: GujiParams, page: Parameters<typeof gujiPage>[1]): Record<string, string> {
  // 右翻書：奇數頁（右頁 is-recto）在左手邊，切口在左；偶數頁切口在右
  const recto = gujiPage(p, page, 'left');
  const verso = gujiPage(p, page, 'right');
  return {
    '--gj-recto': svgCssUrl(recto.svg),
    '--gj-verso': svgCssUrl(verso.svg),
    '--gj-ink': GUJI_COLORS[p.color].hex,
    '--gj-heart-w': `${n(recto.heart.w)}mm`,
    // 版心離切口紙邊的距離（左右頁鏡像，所以只要一個值）
    '--gj-heart-x': `${n(recto.heart.x)}mm`,
    '--gj-title-top': `${n(recto.zones.titleTop)}mm`,
    '--gj-folio-bottom': `${n(page.height - recto.zones.folioBottom)}mm`,
    '--gj-frame-top': `${n(recto.inner.y0)}mm`,
    '--gj-frame-bottom': `${n(page.height - recto.inner.y1)}mm`,
  };
}
