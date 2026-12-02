import type { LayoutSpec, ShapeSpec } from '../spec';

/**
 * E 現代平面・幾何：色塊、幾何圖形、巨大字母或編號。
 * 圖形是參數化圖層（ShapeSpec，顏色取自配色或書系色），巨大編號綁定書系編號。
 */

/** E1 色階：一疊同色、深淺遞減的色條，書名小字置頂（參考 E1 Interaction of Color）。 */
const bars: ShapeSpec[] = [0.95, 0.78, 0.62, 0.46, 0.32, 0.2].map((o, i) => ({ kind: 'rect', box: { x: 22, y: 116 + i * 16, w: 132, h: 11 }, tone: 'series', opacity: o }));
export const eBars: LayoutSpec = {
  id: 'e-bars', zh: '色階', note: '一疊深淺遞減的色條，書名小字置頂',
  shapes: bars,
  text: { box: { x: 22, y: 24, w: 132, h: 80 }, align: 'left', valign: 'top', order: ['authors', 'title', 'subtitle'] },
  press: { x: 22, y: 226, w: 132, align: 'left', s: 7, pt: 8 },
  type: { titleFont: 'sans', titleWeight: 700, titleSize: 30, titleAccent2: false, gapTitle: 3, gapSub: 3, top: 24 },
  spineBand: 'series',
};

/** E2 字標：一個巨大的字母（或書名首字），旁邊細小的資訊（參考 E3 理想國譯叢）。 */
export const eLetter: LayoutSpec = {
  id: 'e-letter', zh: '巨字', note: '巨大字母或首字，細小資訊',
  big: [{ box: { x: 14, y: 18, w: 148, h: 150 }, source: 'initial', tone: 'ink', font: 'sans', weight: 900, align: 'left' }],
  text: { box: { x: 22, y: 178, w: 110, h: 40 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'authors'] },
  mark: { box: { x: 140, y: 178, w: 14, h: 40 }, label: true, v: true },
  press: { x: 22, y: 226, w: 132, align: 'left', s: 6.5, pt: 7.5 },
  type: { titleFont: 'sans', titleWeight: 700, titleSize: 20, titleAccent2: false, gapTitle: 2.5, gapSub: 2.5, top: 178 },
  spineBand: 'series',
};

/** E3 圓融：兩個大面積重疊圓，書名在頂部（參考 E5 南方的想像）。 */
export const eCircles: LayoutSpec = {
  id: 'e-circles', zh: '重疊圓', note: '兩個重疊大圓，兩色完成',
  shapes: [
    { kind: 'circle', box: { x: 8, y: 94, w: 112, h: 112 }, tone: 'accent', multiply: true },
    { kind: 'circle', box: { x: 56, y: 108, w: 112, h: 112 }, tone: 'mute', multiply: true },
  ],
  text: { box: { x: 20, y: 22, w: 136, h: 64 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'authors'] },
  press: { x: 20, y: 228, w: 136, align: 'left', s: 6.5, pt: 7.5 },
  type: { titleFont: 'sans', titleWeight: 900, titleSize: 34, titleAccent2: false, gapTitle: 3, gapSub: 3, top: 22 },
};

/** E4 期號：一個巨大的書系編號，書名放左上（參考 E6 思想史 14）。 */
export const eNumber: LayoutSpec = {
  id: 'e-number', zh: '巨大編號', note: '巨大的書系編號，書名在左上',
  big: [{ box: { x: 18, y: 112, w: 140, h: 108 }, source: 'seriesNo', tone: 'ink', font: 'serif', weight: 700, align: 'right' }],
  text: { box: { x: 22, y: 24, w: 132, h: 84 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'authors'] },
  press: { x: 22, y: 226, w: 90, align: 'left', s: 6.5, pt: 7.5 },
  type: { titleFont: 'kai', titleWeight: 700, titleSize: 36, titleAccent2: false, gapTitle: 4, gapSub: 3, top: 24 },
};

/** E5 小景：一張刻意做小的照片在上，大字書名在下（參考 E4 Learning from Las Vegas）。 */
export const ePhoto: LayoutSpec = {
  id: 'e-photo', zh: '小照大字', note: '上方一張小照片，下方大字書名',
  art: [{ box: { x: 52, y: 28, w: 72, h: 52 } }],
  text: { box: { x: 18, y: 96, w: 140, h: 116 }, align: 'center', valign: 'top', order: ['title', 'subtitle', 'authors', 'pinyin'] },
  press: { x: 18, y: 226, w: 140, align: 'center', s: 7, pt: 8 },
  type: { titleFont: 'serif', titleWeight: 600, titleSize: 46, titleAccent2: false, titleLeading: 1.12, gapTitle: 6, gapSub: 4, top: 96 },
};

export const GEOMETRIC = [eBars, eLetter, eCircles, eNumber, ePhoto];
