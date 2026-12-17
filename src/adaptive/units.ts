/**
 * 全景自適應排版引擎（PSG Adaptive Typography Engine）：度量單位。
 *
 * 出版物一律以成品的物理尺寸計算（毫米、點），不以瀏覽器視窗或畫面縮放為準。
 * 這裡是全站唯一的換算常數，其他模組不要再各自寫 25.4 / 72。
 */

/** 1 pt（1/72 in）等於多少毫米。 */
export const PT_MM = 25.4 / 72;
/** 1 mm 等於多少 pt。 */
export const MM_PT = 72 / 25.4;
/** CSS 1 pt 等於多少 CSS px（瀏覽器固定 96 dpi）。 */
export const PT_PX = 96 / 72;
/** CSS 1 mm 等於多少 CSS px。 */
export const MM_PX = 96 / 25.4;

export const ptToMm = (pt: number) => pt * PT_MM;
export const mmToPt = (mm: number) => mm * MM_PT;
export const pxToMm = (px: number) => px / MM_PX;
export const mmToPx = (mm: number) => mm * MM_PX;

/** 四捨五入到指定小數位（量測結果的報告用；不要拿來做排版中間值）。 */
export const roundTo = (n: number, digits = 2) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
