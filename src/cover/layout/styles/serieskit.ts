import type { LayoutSpec } from '../spec';

/**
 * B 書系色碼：單本樸素，書系色就是配色裡的強調色（同一書系的書在「配色」改成同一個強調色）。
 * 書系色標與書脊色帶位置固定，整套上架就是一道色譜。
 */

/** B1 文庫：白邊內一大塊書系色，書名直排靠右，左下一條書系色（參考 B1 岩波新書）。 */
export const bBlock: LayoutSpec = {
  id: 'b-block', zh: '書系色塊', note: '書系色大色塊＋直排書名，左下書系色條',
  panels: [{ box: { x: 14, y: 14, w: 148, h: 176 }, tone: 'accent' }],
  text: { box: { x: 26, y: 28, w: 124, h: 150 }, align: 'right', valign: 'top', dir: 'v', on: 'accent', order: ['title', 'subtitle', 'authors'], titleLines: 2 },
  mark: { box: { x: 14, y: 223, w: 58, h: 7 } },
  press: { x: 92, y: 222, w: 70, align: 'right', s: 7, pt: 8 },
  type: { titleFont: 'serif', titleWeight: 800, titleSize: 40, titleTracking: 0.06, gapTitle: 6, gapSub: 4, top: 28, subSize: 9.5, subTracking: 0.12, authorSize: 10.5, authorTracking: 0.28 },
  spineBand: 'accent',
};

/** B2 經典：上方一張名畫，下方固定深色書名欄，書系色細帶分隔（參考 B4 Penguin Classics）。 */
export const bClassic: LayoutSpec = {
  id: 'b-classic', zh: '上圖下欄', note: '上方名畫，下方深色書名欄，換畫不換版',
  art: [{ box: { x: 0, y: 0, w: 176, h: 150 }, bleed: { t: true, l: true, r: true } }],
  panels: [
    { box: { x: 0, y: 150, w: 176, h: 100 }, tone: 'ink', bleed: { l: true, r: true, b: true } },
    { box: { x: 0, y: 150, w: 176, h: 2.4 }, tone: 'accent', bleed: { l: true, r: true } },
  ],
  mark: { box: { x: 62, y: 160, w: 52, h: 6 } },
  text: { box: { x: 16, y: 172, w: 144, h: 44 }, align: 'center', valign: 'center', on: 'ink', order: ['title', 'subtitle', 'authors'] },
  press: { x: 16, y: 226, w: 144, align: 'center', on: 'ink', s: 6.5, pt: 7.5 },
  type: { titleFont: 'serif', titleWeight: 700, titleSize: 28, titleAccent2: false, gapTitle: 5, gapSub: 4, top: 172, titleTracking: 0.08, subSize: 9.5, subTracking: 0.12, authorSize: 10.5, authorTracking: 0.26 },
  spineBand: 'accent',
};

/** B3 通識：上大圖、下白欄，左下彩色書系標記（參考 B5 牛津通識）。 */
export const bIntro: LayoutSpec = {
  id: 'b-intro', zh: '上圖下白', note: '上方大圖，下方白欄書名，左下書系色標',
  art: [{ box: { x: 0, y: 0, w: 176, h: 124 }, bleed: { t: true, l: true, r: true } }],
  text: { box: { x: 18, y: 136, w: 140, h: 76 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'authors', 'pinyin'] },
  mark: { box: { x: 18, y: 222, w: 36, h: 9 } },
  press: { x: 92, y: 223, w: 66, align: 'right', s: 7, pt: 8 },
  type: { titleFont: 'sans', titleWeight: 700, titleSize: 34, titleAccent2: false, gapTitle: 5, gapSub: 6, top: 136, titleTracking: 0.02, subSize: 10.5, subTracking: 0.04, authorSize: 11, authorTracking: 0.12 },
  spineBand: 'accent',
};
