import type { BookState } from './mesh';

/**
 * 立體翻頁的動作：畫面只說「要翻到哪裡、從哪個角度看」，這裡依序決定先放平、再掀封面、再翻頁，
 * 並把鏡頭平順地帶過去。每一步只依經過的時間推進，影片輸出用固定的時間間隔重播同一套動作。
 */

export interface View {
  /** 水平轉角（度）：0 正對封面，負值看到左側 */
  yaw: number;
  /** 俯角（度）：0 平視，90 由正上方往下看 */
  pitch: number;
  /** 1 為剛好完整入鏡 */
  zoom: number;
  /** 平移，以畫面高度為單位 */
  panX: number;
  panY: number;
}

export type PresetId = 'oblique' | 'front' | 'spine' | 'back' | 'top';
export const PRESETS: { id: PresetId; label: string; hint: string }[] = [
  { id: 'oblique', label: '斜側', hint: '同時看到封面與書脊' },
  { id: 'front', label: '正面', hint: '正對封面' },
  { id: 'spine', label: '書脊', hint: '正對書脊' },
  { id: 'back', label: '封底', hint: '正對封底' },
  { id: 'top', label: '俯視', hint: '書平放，由上往下看' },
];

/** 固定視角。書脊在封面右側的書（右翻）左右取反。 */
export function presetView(id: PresetId, rtl = false): View {
  const m = rtl ? -1 : 1;
  const base = { zoom: 1, panX: 0, panY: 0 };
  if (id === 'front') return { ...base, yaw: 0, pitch: 3 };
  if (id === 'spine') return { ...base, yaw: -90 * m, pitch: 3 };
  if (id === 'back') return { ...base, yaw: 180 * m, pitch: 3 };
  if (id === 'top') return { ...base, yaw: 0, pitch: 89 };
  return { ...base, yaw: -38 * m, pitch: 14 };
}

/** 平放時預設的角度：看得到封面也看得到書口。 */
export const flatView = (rtl = false): View => ({ yaw: (rtl ? 1 : -1) * -24, pitch: 42, zoom: 1, panX: 0, panY: 0 });
/** 攤開看內頁時的角度。 */
export const readingView = (): View => ({ yaw: 0, pitch: 58, zoom: 1, panX: 0, panY: 0 });

export const PITCH = { min: 0, max: 89 };
export const ZOOM = { min: 0.5, max: 4 };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const clampView = (v: View): View => ({ yaw: v.yaw, pitch: clamp(v.pitch, PITCH.min, PITCH.max), zoom: clamp(v.zoom, ZOOM.min, ZOOM.max), panX: clamp(v.panX, -1.5, 1.5), panY: clamp(v.panY, -1.5, 1.5) });

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** 各動作的時間（秒）。 */
export const TIMES = { pose: 0.7, cover: 1, leaf: 0.9 };

/** 目前該貼哪些頁：左、右兩邊，以及正在翻的那張的正反面。對頁編號 k 的左邊是第 k−1 張的背面，右邊是第 k 張的正面。 */
export interface Faces {
  left: number | null;
  right: number | null;
  leafFront: number | null;
  leafBack: number | null;
}

export class StageMotion {
  view: View;
  private viewGoal: View;
  private pose = 0;
  private cover = 0;
  /** 目前攤開的對頁；0 是剛掀開封面 */
  private spread = 0;
  private flying: { to: number; t: number } | null = null;
  private goal: { pose: 0 | 1; spread: number | null } = { pose: 0, spread: null };

  /** leaves：書頁張數（頁數的一半，奇數進位）。 */
  constructor(private leaves = 1, private readonly rtl = false) {
    this.view = presetView('oblique', rtl);
    this.viewGoal = this.view;
  }

  setLeaves(n: number) {
    this.leaves = Math.max(1, Math.round(n));
    this.spread = Math.min(this.spread, this.leaves);
    if (this.flying) this.flying.to = Math.min(this.flying.to, this.leaves);
    if (this.goal.spread !== null) this.goal.spread = Math.min(this.goal.spread, this.leaves);
  }
  get leafCount() { return this.leaves; }

  /** 正要翻到、或已經攤開的對頁；闔上時為 null。 */
  get spreadGoal() { return this.goal.spread; }
  get poseGoal() { return this.goal.pose; }

  /** 手動轉動：直接到位，不補間。 */
  setView(v: View) { this.view = this.viewGoal = clampView(v); }
  /** 平順轉到某個角度；水平方向走較近的一側。 */
  goView(v: View) {
    const goal = clampView(v);
    const turn = ((((goal.yaw - this.view.yaw) % 360) + 540) % 360) - 180;
    this.viewGoal = { ...goal, yaw: this.view.yaw + turn };
  }
  /** 平順轉到某個角度，水平方向照數字轉（可以轉整圈）。 */
  spinTo(v: View) { this.viewGoal = clampView(v); }

  preset(id: PresetId) {
    if (id === 'top') this.goal.pose = 1;
    else this.goal = { pose: 0, spread: null };
    this.goView(presetView(id, this.rtl));
  }
  setPose(pose: 0 | 1) {
    this.goal = { pose, spread: pose === 0 ? null : this.goal.spread };
    this.goView(pose === 0 ? presetView('oblique', this.rtl) : this.goal.spread === null ? flatView(this.rtl) : readingView());
  }
  /** 翻到第 k 個對頁（0 是掀開封面）；書沒放平時先放平。 */
  openTo(k: number) {
    if (this.goal.spread === null && this.view.pitch < 80) this.goView(readingView());
    this.goal = { pose: 1, spread: clamp(Math.round(k), 0, this.leaves) };
  }
  close() { this.goal.spread = null; }

  /** 直接到最後的樣子（使用者的系統設定為減少動態效果時）。 */
  finish() {
    for (let i = 0; i < 64 && !this.settled; i++) this.step(1);
    this.view = this.viewGoal;
  }

  private get bookSettled() {
    if (this.flying) return false;
    if (this.goal.spread === null) return this.cover === 0 && this.pose === this.goal.pose;
    return this.pose === 1 && this.cover === 1 && this.spread === this.goal.spread;
  }
  get settled() {
    const a = this.view, b = this.viewGoal;
    return this.bookSettled && a.yaw === b.yaw && a.pitch === b.pitch && a.zoom === b.zoom && a.panX === b.panX && a.panY === b.panY;
  }

  /** 推進 dt 秒；回傳畫面是否還在動。 */
  step(dt: number): boolean {
    if (this.settled) return false;
    this.stepBook(dt);
    const k = 1 - Math.exp(-dt * 6);
    const a = this.view, b = this.viewGoal;
    const near = Math.abs(a.yaw - b.yaw) < 0.05 && Math.abs(a.pitch - b.pitch) < 0.05 && Math.abs(a.zoom - b.zoom) < 1e-3 && Math.abs(a.panX - b.panX) < 1e-3 && Math.abs(a.panY - b.panY) < 1e-3;
    const mix = (x: number, y: number) => x + (y - x) * k;
    this.view = near ? b : { yaw: mix(a.yaw, b.yaw), pitch: mix(a.pitch, b.pitch), zoom: mix(a.zoom, b.zoom), panX: mix(a.panX, b.panX), panY: mix(a.panY, b.panY) };
    return !this.settled;
  }

  private stepBook(dt: number) {
    const toward = (v: number, to: number, time: number) => (v < to ? Math.min(to, v + dt / time) : Math.max(to, v - dt / time));
    const want = this.goal.spread;
    if (this.flying) {
      this.flying.t += dt / TIMES.leaf;
      if (this.flying.t >= 1) { this.spread = this.flying.to; this.flying = null; }
      return;
    }
    if (want !== null) {
      if (this.pose < 1) this.pose = toward(this.pose, 1, TIMES.pose);
      else if (this.cover < 1) this.cover = toward(this.cover, 1, TIMES.cover);
      else if (this.spread !== want) this.flying = { to: want, t: 0 };
      return;
    }
    if (this.cover > 0) {
      if (this.spread > 0) this.flying = { to: 0, t: 0 };
      else this.cover = toward(this.cover, 0, TIMES.cover);
      return;
    }
    if (this.pose !== this.goal.pose) this.pose = toward(this.pose, this.goal.pose, TIMES.pose);
  }

  /** 現在的開合狀態（交給 mesh.ts 算形狀）。 */
  get book(): BookState {
    const at = (k: number) => k / this.leaves;
    if (!this.flying) return { pose: ease(this.pose), cover: ease(this.cover), turned: at(this.spread), leaf: null };
    const t = ease(Math.min(1, this.flying.t));
    const back = this.flying.to < this.spread;
    return { pose: 1, cover: 1, turned: at(this.spread) + (at(this.flying.to) - at(this.spread)) * t, leaf: back ? 1 - t : t };
  }

  /** 現在畫面上各面要貼第幾頁（0 起；沒有這一頁時為 null）。 */
  get faces(): Faces {
    const rightOf = (k: number) => (k < this.leaves ? 2 * k : null);
    const leftOf = (k: number) => (k > 0 ? 2 * k - 1 : null);
    if (!this.flying) return { left: leftOf(this.spread), right: rightOf(this.spread), leafFront: null, leafBack: null };
    const lo = Math.min(this.spread, this.flying.to), hi = Math.max(this.spread, this.flying.to);
    return { left: leftOf(lo), right: rightOf(hi), leafFront: rightOf(lo), leafBack: leftOf(hi) };
  }
}

/** 第 k 個對頁上的兩頁（0 起）。 */
export const spreadPages = (k: number, pages: number): number[] => [2 * k - 1, 2 * k].filter((i) => i >= 0 && i < pages);
/** 第 i 頁（0 起）在哪個對頁。 */
export const spreadOfPage = (i: number) => Math.ceil(i / 2);

/**
 * 影片要展示的對頁：書名頁、目錄、第一章起頭與正文中段，依先後排列、去掉重複，最多四個。
 * 書很短或沒有這些頁時，從前面的對頁補上。
 */
export function showcaseSpreads(pages: { kind: string; html?: string }[]): number[] {
  const leaves = Math.max(1, Math.ceil(pages.length / 2));
  const first = (test: (p: { kind: string; html?: string }, i: number) => boolean) => { const i = pages.findIndex(test); return i < 0 ? null : spreadOfPage(i); };
  const opening = pages.findIndex((p) => p.kind === 'opening');
  const picks = [
    first((p) => p.kind === 'title' || !!p.html),
    first((p) => p.kind === 'toc-first' || p.kind === 'toc'),
    opening < 0 ? null : spreadOfPage(opening),
    opening < 0 ? spreadOfPage(Math.floor(pages.length / 2)) : spreadOfPage(Math.min(pages.length - 1, opening + Math.max(2, Math.floor((pages.length - opening) * 0.4)))),
  ].filter((k): k is number => k !== null && k > 0 && k <= leaves);
  const out = [...new Set(picks)].sort((a, b) => a - b);
  for (let k = 1; out.length < Math.min(3, leaves) && k <= leaves; k++) if (!out.includes(k)) out.push(k);
  return out.sort((a, b) => a - b).slice(0, 4);
}

export type ClipId = 'turntable' | 'flip';
export const CLIPS: { id: ClipId; label: string; detail: string }[] = [
  { id: 'turntable', label: '旋轉一圈', detail: '立放，轉一整圈，看得到封面、書脊與封底' },
  { id: 'flip', label: '翻書展示', detail: '放平、掀開封面、翻幾個對頁，再闔上立起' },
];

/** 影片腳本：在第 at 秒對 StageMotion 下的指令；seconds 是總長度。 */
export interface Script {
  seconds: number;
  /** 影片會用到的對頁，先備好貼圖再開始 */
  spreads: number[];
  cues: { at: number; run: (m: StageMotion) => void }[];
  /** 逐格覆寫鏡頭（旋轉一圈用等速轉動） */
  view?: (t: number) => View;
}

export function clipScript(id: ClipId, rtl: boolean, spreads: number[]): Script {
  const start = presetView('oblique', rtl);
  if (id === 'turntable') {
    const seconds = 8;
    const m = rtl ? 1 : -1;
    // 頭尾同一個角度，可以循環播放
    return { seconds, spreads: [], cues: [], view: (t) => ({ ...start, yaw: start.yaw + m * 360 * Math.min(1, t / seconds) }) };
  }
  const cues: Script['cues'] = [{ at: 0.8, run: (m) => m.openTo(0) }];
  let at = 0.8 + TIMES.pose + TIMES.cover + 0.7;
  for (const k of spreads) {
    cues.push({ at, run: (m) => m.openTo(k) });
    at += TIMES.leaf + 1.3;
  }
  cues.push({ at, run: (m) => m.preset('oblique') });
  at += TIMES.leaf + TIMES.cover + TIMES.pose + 0.9;
  return { seconds: Math.round(at * 10) / 10, spreads: [0, ...spreads], cues };
}
