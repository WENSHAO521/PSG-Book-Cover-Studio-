import type { LayoutSpec } from '../spec';

/**
 * D 圖像主導：一張好圖就是論點，書名退到小字。
 * 圖的放法三選一（窗口、滿版出血、居中物件），書名一律落在圖的留白處，字後不加任何底框。
 * 滿版款的書名位置依每張圖的留白處而定，由母版的 text 覆寫。
 */

/** D1 窗景：一色底，圖放在正中一個窗口，書名在上、作者在下（參考 D1 哲学とはなにか）。 */
export const dWindow: LayoutSpec = {
  id: 'd-window', zh: '窗口', note: '一色底，正中圖窗，書名在上、作者在下',
  art: [{ box: { x: 42, y: 76, w: 92, h: 106 } }],
  text: {
    box: { x: 20, y: 24, w: 136, h: 46 }, align: 'center', valign: 'top', order: ['pinyin', 'title', 'subtitle'],
    byline: { box: { x: 20, y: 190, w: 136, h: 20 }, align: 'center', valign: 'top' },
  },
  press: { x: 20, y: 224, w: 136, align: 'center', s: 7, pt: 8 },
  type: { titleFont: 'serif', titleWeight: 700, titleSize: 28, titleAccent2: false, gapPinyin: 2.5, gapTitle: 5, top: 24, titleTracking: 0.12, subSize: 9.5, subTracking: 0.14, authorSize: 10.5, authorTracking: 0.24, gapSub: 4 },
};

/** D2 長天：全幅圖出血，書名放在圖空出的地方（參考 D3、D4）。 */
export const dBleed: LayoutSpec = {
  id: 'd-bleed', zh: '滿版出血', note: '全幅出血，書名放在畫面留白處，不加底框',
  art: [{ box: { x: 0, y: 0, w: 176, h: 250 }, bleed: { t: true, b: true, l: true, r: true } }],
  text: { box: { x: 18, y: 20, w: 140, h: 80 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'authors'] },
  press: { x: 18, y: 226, w: 140, align: 'left', s: 7, pt: 8 },
  type: { titleFont: 'serif', titleWeight: 800, titleSize: 40, titleAccent2: false, gapTitle: 6, gapSub: 6, top: 20, titleTracking: 0.04, subSize: 10.5, subTracking: 0.08, authorSize: 11.5, authorTracking: 0.16 },
};

/** D3 器物：留白底，正中一件完整物件，書名很小（參考 D2 夜と霧）。 */
export const dObject: LayoutSpec = {
  id: 'd-object', zh: '居中物件', note: '素底，正中完整物件，小書名',
  art: [{ box: { x: 30, y: 66, w: 116, h: 128 }, fit: 'contain' }],
  text: {
    box: { x: 20, y: 24, w: 136, h: 36 }, align: 'center', valign: 'top', order: ['title', 'subtitle'],
    byline: { box: { x: 20, y: 200, w: 136, h: 16 }, align: 'center', valign: 'top' },
  },
  press: { x: 20, y: 224, w: 136, align: 'center', s: 6.5, pt: 7.5 },
  type: { titleFont: 'serif', titleWeight: 700, titleSize: 24, titleAccent2: false, gapTitle: 5, top: 24, titleTracking: 0.12, subSize: 9.5, subTracking: 0.16, authorSize: 10.5, authorTracking: 0.28 },
};
