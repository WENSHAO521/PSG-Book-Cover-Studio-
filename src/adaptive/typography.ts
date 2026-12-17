/**
 * Adaptive Typography：字級、字距、行距與分欄的純計算（不碰 DOM）。
 *
 * 東亞文字以全形字身計算：一字寬 = 字級 ×（1 + 字距 em）。
 * 西文與混排無法只靠字數估算，必須交給 measure.ts 實際量測；這裡的估算只作初值與上限。
 */
import { PT_MM } from './units';

/** 一行（直排為一列）能放幾個全形字。 */
export function charsPerLine(measureMm: number, fontPt: number, trackingEm = 0): number {
  const adv = fontPt * PT_MM * (1 + trackingEm);
  return adv > 0 ? Math.max(0, Math.floor(measureMm / adv + 1e-6)) : 0;
}

/** 讓 chars 個全形字剛好排進 measureMm 的字級（pt）。 */
export function fontForChars(measureMm: number, chars: number, trackingEm = 0): number {
  return chars > 0 ? measureMm / (chars * (1 + trackingEm)) / PT_MM : 0;
}

/** n 行（列）文字佔的行向尺寸（毫米）：最後一行不計行距的多餘部分。 */
export function blockExtent(lines: number, fontPt: number, leading: number): number {
  if (lines <= 0) return 0;
  return fontPt * PT_MM * (leading * (lines - 1) + 1);
}

/** 在 extentMm 內最多能排幾行（列）。 */
export function linesIn(extentMm: number, fontPt: number, leading: number): number {
  const em = fontPt * PT_MM;
  if (em <= 0 || extentMm < em) return 0;
  return 1 + Math.floor((extentMm - em) / (em * leading) + 1e-6);
}

/**
 * 均衡分欄（分行）：total 個字、每欄最多 capacity 字時，不讓最後一欄只剩幾個字（短殘欄）。
 * 欄數不變（仍是最少欄數），只把字數平均分配，前面的欄多一個字。
 * 例：50 字、每欄 20 字 → 17／17／16，而不是 20／20／10。
 */
export function balanceRuns(total: number, capacity: number): number[] {
  if (total <= 0 || capacity <= 0) return [];
  const n = Math.ceil(total / capacity);
  const base = Math.floor(total / n);
  const extra = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < extra ? 1 : 0));
}

/** 是否為短殘欄（行）：只有在兩欄以上時，最後一欄字數低於容量的 ratio。 */
export const isRunt = (runs: readonly number[], capacity: number, ratio = 1 / 3) =>
  runs.length > 1 && capacity > 0 && runs[runs.length - 1]! < capacity * ratio;

/**
 * 依版心內容量選擇間距：可用空間緊時先壓縮非必要間距，再考慮字級。
 * want 為設計間距、floor 為最小間距（毫米）；slack 為目前剩餘空間（可為負）。
 */
export function squeezeGap(want: number, floor: number, slack: number): number {
  if (slack >= 0) return want;
  return Math.max(floor, want + slack);
}

/**
 * 依開本比例縮放字級上限，但不低於可讀下限、也不超過使用者明確設定的字級。
 * userPt 有值時永遠採用（尊重使用者設定），只回報是否低於下限。
 */
export function adaptSize(designPt: number, k: number, opts: { minPt?: number; userPt?: number } = {}): { pt: number; userSet: boolean; belowMin: boolean } {
  const min = opts.minPt ?? 0;
  if (opts.userPt !== undefined && opts.userPt > 0) return { pt: opts.userPt, userSet: true, belowMin: opts.userPt < min };
  const pt = Math.max(min, designPt * k);
  return { pt, userSet: false, belowMin: false };
}

/**
 * 估算段落文字（以全形字計）排在 widthMm 欄寬、fontPt 字級、leading 行距時的高度（毫米）。
 * extraLines 為標題等另外佔的行數；paraGapEm 為段間距（字級的倍數）。只作版面初值，實際以量測為準。
 */
export function estimateTextHeight(paragraphs: readonly string[], widthMm: number, fontPt: number, leading: number, extraLines = 0, paraGapEm = 0.8): number {
  const cpl = Math.max(1, charsPerLine(widthMm, fontPt));
  const lines = paragraphs.reduce((n, p) => n + Math.max(1, Math.ceil([...p].length / cpl)), 0) + extraLines;
  return blockExtent(lines, fontPt, leading) + paragraphs.length * paraGapEm * fontPt * PT_MM;
}

/**
 * 文字區起點自適應：母版給的起點 top 以下放不下 need 高度時，起點往上移，最多到 minTop。
 * 先用掉版面上方的留白，再交給段落流縮字（不裁字）。
 */
export function liftTop(top: number, bottom: number, need: number, minTop: number): number {
  return Math.max(Math.min(top, minTop), Math.min(top, bottom - need));
}
