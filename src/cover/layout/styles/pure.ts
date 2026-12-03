import type { LayoutSpec } from '../spec';

/**
 * A 純字排・大留白：沒有圖，好不好看全靠書名字級、字距與留白比例。
 * 版式只定義書名區、作者區、出版社區，加一個可選的色框或色塊；顏色只換一個。
 * 座標為 B5（176×250 mm）封面。
 */

/** A1 朱框：一道色框，書名在上、作者在下，中間大段留白（參考 A2 Capital）。 */
export const aFrame: LayoutSpec = {
  id: 'a-frame', zh: '色框', note: '一道色框，書名與作者分上下兩組',
  frame: { inset: 9, w: 1.8, tone: 'accent' },
  text: {
    box: { x: 24, y: 38, w: 128, h: 110 }, align: 'left', valign: 'top', order: ['pinyin', 'title', 'subtitle'],
    byline: { box: { x: 24, y: 176, w: 128, h: 30 }, align: 'left', valign: 'bottom' },
  },
  press: { x: 24, y: 222, w: 128, align: 'left', s: 7.5, pt: 8.5 },
  type: { titleFont: 'serif', titleWeight: 700, titleSize: 40, titleAccent2: false, gapTitle: 7, titleTracking: 0.04, subSize: 10.5, subTracking: 0.08, authorSize: 12, authorTracking: 0.22 },
  spineBand: 'accent',
};

/** A2 素箋：書名居中偏上，上下各一條細線，四周留白（參考 A1 岩波文庫、A3 Zone Books）。 */
export const aCenter: LayoutSpec = {
  id: 'a-center', zh: '居中留白', note: '小書名居中，上下細線，大量留白',
  rules: [
    { x1: 30, y1: 34, x2: 146, y2: 34, tone: 'ink', w: 0.3 },
    { x1: 30, y1: 212, x2: 146, y2: 212, tone: 'ink', w: 0.3 },
  ],
  text: { box: { x: 26, y: 62, w: 124, h: 120 }, align: 'center', valign: 'top', order: ['pinyin', 'title', 'rule', 'subtitle', 'authors'] },
  press: { x: 26, y: 222, w: 124, align: 'center', s: 7, pt: 8.5 },
  type: { titleFont: 'serif', titleWeight: 600, titleSize: 32, titleAccent2: false, pinyinUpper: false, titleTracking: 0.08, gapTitle: 9, gapSub: 6, subSize: 10, subTracking: 0.18, authorSize: 10.5, authorTracking: 0.32 },
};

/** A3 夜讀：一個深色底，淺色大字直排（參考 A5 啟蒙是連續的嗎？）。母版用深色 paper。 */
export const aDarkV: LayoutSpec = {
  id: 'a-dark-v', zh: '深底直排', note: '一色深底，淺色大字直排靠右',
  text: { box: { x: 22, y: 26, w: 134, h: 178 }, align: 'right', valign: 'top', dir: 'v', order: ['title', 'subtitle', 'authors'], titleLines: 2 },
  press: { x: 22, y: 224, w: 132, align: 'left', s: 7.5, pt: 8.5 },
  type: { titleFont: 'serif', titleWeight: 900, titleSize: 54, titleLeading: 1.12, titleTracking: 0.06, gapTitle: 6, gapSub: 4, top: 26, subSize: 10, subTracking: 0.14, authorSize: 11, authorTracking: 0.32 },
};

/** A4 墨痕：大片素白，小字書名直排靠右（參考 A6 文明論衡；作者名書法底紋已拿掉）。 */
export const aCalli: LayoutSpec = {
  id: 'a-calli', zh: '直排素白', note: '大片素白，小字直排書名靠右',
  text: { box: { x: 112, y: 30, w: 46, h: 172 }, align: 'right', valign: 'top', dir: 'v', order: ['title', 'subtitle', 'authors'], titleLines: 2 },
  press: { x: 96, y: 224, w: 62, align: 'right', s: 7, pt: 8 },
  type: { titleFont: 'serif', titleWeight: 700, titleSize: 28, titleTracking: 0.12, gapTitle: 5, gapSub: 4, top: 30, subSize: 9.5, subTracking: 0.16, authorSize: 10, authorTracking: 0.36 },
};
