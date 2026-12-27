import { BACKDROPS, MOCKUP_LABEL, texturedFace } from '../mockup';
import type { MockupBackdrop, MockupFaces, MockupPaper } from '../mockup';
import type { BookShape, BookState } from './mesh';
import type { View } from './motion';
import type { StageLook, StageRenderer, StageTextures } from './renderer';

/** 封面各面加上紙張質感，成為立體書的貼圖。 */
export function coverTextures(f: MockupFaces, paper: MockupPaper): StageTextures {
  const t = (c?: HTMLCanvasElement) => (c ? texturedFace(c, paper, f.pxPerMm) : undefined);
  return { front: t(f.front), back: t(f.back), spine: t(f.spine), frontFlap: t(f.frontFlap), backFlap: t(f.backFlap) };
}

/** 一格畫面：背景＋立體書＋標示，畫面、圖片與影片共用。 */
export interface Frame {
  shape: BookShape;
  state: BookState;
  view: View;
  look: Omit<StageLook, 'shadowStrength' | 'fadeEdge'>;
  textures: StageTextures;
  /** null 為透明底 */
  backdrop: MockupBackdrop | null;
  label: boolean;
}

export function drawFrame(ctx: CanvasRenderingContext2D, renderer: StageRenderer, width: number, height: number, f: Frame) {
  const bd = BACKDROPS[f.backdrop ?? 'light'];
  ctx.clearRect(0, 0, width, height);
  if (f.backdrop) {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, bd.top);
    bg.addColorStop(1, bd.bottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(width / 2, height * 0.62, 0, width / 2, height * 0.62, Math.max(width, height) * 0.7);
    glow.addColorStop(0, bd.glow);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }
  renderer.render(width, height, f.shape, f.state, f.view, { ...f.look, shadowStrength: Math.min(1, bd.shadow * 1.45), fadeEdge: !f.backdrop }, f.textures);
  ctx.drawImage(renderer.canvas, 0, 0);
  if (f.label) {
    const fs = Math.max(11, Math.round(Math.min(width, height * 1.3) / 80));
    ctx.font = `500 ${fs}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = bd.label;
    ctx.fillText(MOCKUP_LABEL, width - fs, height - fs * 0.8);
  }
}

export type RatioId = '1:1' | '4:3' | '3:4' | '16:9' | '9:16';
export const IMAGE_RATIOS: RatioId[] = ['1:1', '4:3', '3:4', '16:9'];
export const VIDEO_RATIOS: RatioId[] = ['16:9', '9:16', '3:4', '1:1'];
const RATIO: Record<RatioId, [number, number]> = { '1:1': [1, 1], '4:3': [4, 3], '3:4': [3, 4], '16:9': [16, 9], '9:16': [9, 16] };
export const ratioValue = (r: RatioId) => RATIO[r][0] / RATIO[r][1];

/** 圖片尺寸：長邊固定。 */
export function imageSize(r: RatioId, long: number): { width: number; height: number } {
  const k = ratioValue(r);
  return k >= 1 ? { width: long, height: Math.round(long / k) } : { width: Math.round(long * k), height: long };
}
/** 影片尺寸：短邊固定（720、1080、2160），兩邊都是偶數（編碼的要求）。 */
export function videoSize(r: RatioId, short: number): { width: number; height: number } {
  const k = ratioValue(r);
  const even = (n: number) => 2 * Math.round(n / 2);
  return k >= 1 ? { width: even(short * k), height: short } : { width: short, height: even(short / k) };
}
