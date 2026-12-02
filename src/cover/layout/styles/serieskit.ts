import type { LayoutSpec } from '../spec';

/**
 * B 書系色碼：單本樸素，顏色由「書系」決定（書稿的書系色碼取代母版強調色）。
 * 書系標記、編號與書脊色帶位置固定，整套上架就是一道色譜。
 */

/** B1 文庫：白邊內一大塊書系色，書名直排靠右，編號在左下（參考 B1 岩波新書）。 */
export const bBlock: LayoutSpec = {
  id: 'b-block', zh: '書系色塊', note: '書系色大色塊＋直排書名，左下書系編號',
  panels: [{ box: { x: 14, y: 14, w: 148, h: 176 }, tone: 'series' }],
  text: { box: { x: 26, y: 28, w: 124, h: 150 }, align: 'right', valign: 'top', dir: 'v', on: 'series', order: ['title', 'subtitle', 'authors'], titleLines: 2 },
  big: [{ box: { x: 14, y: 196, w: 70, h: 22 }, source: 'seriesNo', tone: 'series', font: 'sans', weight: 700, align: 'left' }],
  mark: { box: { x: 14, y: 223, w: 58, h: 7 }, label: true },
  press: { x: 92, y: 222, w: 70, align: 'right', s: 7, pt: 8 },
  type: { titleFont: 'serif', titleWeight: 800, titleSize: 40, titleTracking: 0.06, gapTitle: 6, gapSub: 4, top: 28 },
  spineBand: 'series',
};

/** B2 經典：上方一張名畫，下方固定深色書名欄，書系色細帶分隔（參考 B4 Penguin Classics）。 */
export const bClassic: LayoutSpec = {
  id: 'b-classic', zh: '上圖下欄', note: '上方名畫，下方深色書名欄，換畫不換版',
  art: [{ box: { x: 0, y: 0, w: 176, h: 150 }, bleed: { t: true, l: true, r: true } }],
  panels: [
    { box: { x: 0, y: 150, w: 176, h: 100 }, tone: 'ink', bleed: { l: true, r: true, b: true } },
    { box: { x: 0, y: 150, w: 176, h: 2.4 }, tone: 'series', bleed: { l: true, r: true } },
  ],
  mark: { box: { x: 62, y: 160, w: 52, h: 6 }, label: true },
  text: { box: { x: 16, y: 172, w: 144, h: 44 }, align: 'center', valign: 'center', on: 'ink', order: ['title', 'subtitle', 'authors'] },
  press: { x: 16, y: 226, w: 144, align: 'center', on: 'ink', s: 6.5, pt: 7.5 },
  type: { titleFont: 'serif', titleWeight: 700, titleSize: 28, titleAccent2: false, gapTitle: 3, gapSub: 2.5, top: 172 },
  spineBand: 'series',
};

/** B3 通識：上大圖、下白欄，左下彩色書系標記（參考 B5 牛津通識）。 */
export const bIntro: LayoutSpec = {
  id: 'b-intro', zh: '上圖下白', note: '上方大圖，下方白欄書名，左下書系色標',
  art: [{ box: { x: 0, y: 0, w: 176, h: 124 }, bleed: { t: true, l: true, r: true } }],
  text: { box: { x: 18, y: 136, w: 140, h: 76 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'authors', 'pinyin'] },
  mark: { box: { x: 18, y: 222, w: 36, h: 9 }, label: true },
  press: { x: 92, y: 223, w: 66, align: 'right', s: 7, pt: 8 },
  type: { titleFont: 'sans', titleWeight: 700, titleSize: 34, titleAccent2: false, gapTitle: 5, gapSub: 5, top: 136 },
  spineBand: 'series',
};

export const SERIESKIT = [bBlock, bClassic, bIntro];
