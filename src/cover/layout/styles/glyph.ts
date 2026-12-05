import type { LayoutSpec } from '../spec';

/**
 * F 書名造型：書名本身就是畫面。一字一格，按造型擺放（錯落、分欄、色簽、圓月），
 * 其他出版元素退成細小的字，大片留白。取自 2026-12-05 使用者上傳的 40 款書名排字樣稿，
 * 只用排字結構；需要圖的兩款（月門、卷軸）用館藏 CC0 古畫。
 * 字體（2026-12-05 使用者要書法或好看的標題字，且要支援繁體）：錯落、月門用正風毛筆（行書），
 * 圓月、中軸用莫大毛筆，印字、卷軸用仙人掌明體，題跋用正風行書，冊頁用仙人掌明體（2026-12-05 使用者要 F1、F6 改成藝術書版式；卷軸書名改成合在長卷上方）。
 * 都是樣式表的書名字體，使用者可以在「字體與間距」換掉。
 * 座標為 B5（176×250 mm）封面；書名字格上限 = 樣式表書名字級 × glyph.scale，放不下自動縮。
 */

const LIGHT = { titleFont: 'serif', titleWeight: 500, titleTracking: 0, titleAccent2: false, pinyinUpper: true, pinyinSize: 6.5, pinyinTracking: 0.6 } as const;

/**
 * F1 題跋（藝術書：畫心＋題跋）：一幅古畫像裱好的畫心立在左上，書名用行書直排在畫旁當題跋，
 * 末字壓一方朱印；作者與副書名像展品說明，小字收在畫下。
 */
export const fColophon: LayoutSpec = {
  id: 'f-colophon', zh: '題跋', note: '畫心在左，行書書名直排題在畫旁，末字鈐朱印',
  art: [{ box: { x: 20, y: 26, w: 96, h: 126 }, frame: 'mute' }],
  glyph: { mode: 'cols', box: { x: 124, y: 26, w: 32, h: 150 }, scale: 1, maxLines: 2, min: 9, gap: 0.06, align: 'center', valign: 'top', hi: { at: -1, kind: 'block', tone: 'accent' } },
  text: { box: { x: 20, y: 162, w: 96, h: 56 }, align: 'left', valign: 'top', order: ['subtitle', 'authors'] },
  press: { x: 96, y: 226, w: 60, align: 'right', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleFont: 'masa', titleSize: 54, gapTitle: 4, gapSub: 4, subSize: 9, subTracking: 0.08, authorSize: 10.5, authorTracking: 0.3 },
};

/** F2 錯落：兩欄直排，第二欄往下錯開一字；作者直排在右側。 */
export const fStagger: LayoutSpec = {
  id: 'f-stagger', zh: '錯落', note: '直排兩欄上下錯開，作者直排在旁',
  glyph: { mode: 'cols', box: { x: 34, y: 30, w: 96, h: 168 }, scale: 1.2, minLines: 2, stagger: 1, gap: 0.08, align: 'center' },
  text: { box: { x: 136, y: 46, w: 22, h: 150 }, align: 'right', valign: 'top', dir: 'v', order: ['authors', 'subtitle'] },
  press: { x: 22, y: 226, w: 132, align: 'center', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleFont: 'masa', titleSize: 72, gapTitle: 4, gapSub: 4, subSize: 8.5, subTracking: 0.12, authorSize: 10, authorTracking: 0.4 },
};

/** F3 印字：一行橫排大字，第三字反白在色塊裡；拼音拉開字距，作者居中。 */
export const fMark: LayoutSpec = {
  id: 'f-mark', zh: '印字', note: '橫排大字，點題字反白',
  glyph: { mode: 'rows', box: { x: 18, y: 56, w: 140, h: 66 }, scale: 1.1, maxLines: 3, gap: 0.1, align: 'center', valign: 'bottom', hi: { kind: 'block' } },
  text: { box: { x: 18, y: 130, w: 140, h: 64 }, align: 'center', valign: 'top', order: ['pinyin', 'authors', 'subtitle'] },
  press: { x: 18, y: 226, w: 140, align: 'center', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleFont: 'cactus', titleSize: 72, gapPinyin: 4, gapTitle: 6, gapSub: 4, subSize: 8.5, subTracking: 0.1, authorSize: 10.5, authorTracking: 0.3 },
  spineBand: 'ink',
};

/** F4 圓月：一輪淡色圓，兩欄直排書名壓在圓上，作者直排在圓內左側。 */
export const fDisc: LayoutSpec = {
  id: 'f-disc', zh: '圓月', note: '淡色圓月，直排書名壓在圓上',
  shapes: [{ kind: 'circle', box: { x: 58, y: 34, w: 100, h: 100 }, tone: 'mute', opacity: 0.45 }],
  glyph: { mode: 'cols', box: { x: 84, y: 40, w: 70, h: 132 }, scale: 1.15, minLines: 2, gap: 0.06, align: 'right' },
  text: { box: { x: 62, y: 98, w: 18, h: 110 }, align: 'right', valign: 'top', dir: 'v', order: ['authors', 'subtitle'] },
  press: { x: 22, y: 226, w: 132, align: 'left', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleFont: 'bakudai', titleSize: 68, gapTitle: 4, gapSub: 4, subSize: 8.5, subTracking: 0.12, authorSize: 10, authorTracking: 0.4 },
};

/** F5 中軸：直排書名立在封面中軸偏左，作者與副書名直排在右側，四周大片留白（2026-12-05 拿掉原本的淡色影字）。 */
export const fGhost: LayoutSpec = {
  id: 'f-ghost', zh: '中軸', note: '直排書名立在中軸，作者直排在旁',
  glyph: { mode: 'cols', box: { x: 58, y: 34, w: 58, h: 168 }, scale: 1, maxLines: 2, gap: 0.1, align: 'right', valign: 'top' },
  text: { box: { x: 122, y: 100, w: 20, h: 104 }, align: 'left', valign: 'top', dir: 'v', order: ['authors', 'subtitle'] },
  press: { x: 96, y: 226, w: 60, align: 'right', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleFont: 'bakudai', titleSize: 64, gapTitle: 4, gapSub: 4, subSize: 8.5, subTracking: 0.12, authorSize: 10, authorTracking: 0.4 },
};

/**
 * F6 冊頁（藝術書：圖錄）：同一本冊頁的三開小畫並排在上方，像展覽圖錄的封面；
 * 一條細線之下，細明體書名橫排靠左，拼音、副書名、作者依序跟著。
 */
export const fAlbum: LayoutSpec = {
  id: 'f-album', zh: '冊頁', note: '三開冊頁並排，細明體書名靠左',
  art: [
    { box: { x: 20, y: 34, w: 42, h: 46 }, n: 0, frame: 'mute' },
    { box: { x: 67, y: 34, w: 42, h: 46 }, n: 1, frame: 'mute' },
    { box: { x: 114, y: 34, w: 42, h: 46 }, n: 2, frame: 'mute' },
  ],
  rules: [{ x1: 20, y1: 96, x2: 156, y2: 96, tone: 'mute', w: 0.25 }],
  glyph: { mode: 'rows', box: { x: 20, y: 106, w: 136, h: 52 }, scale: 1, maxLines: 2, min: 8, gap: 0.14, align: 'left', valign: 'top' },
  text: { box: { x: 20, y: 166, w: 136, h: 52 }, align: 'left', valign: 'top', order: ['pinyin', 'subtitle', 'authors'] },
  press: { x: 96, y: 226, w: 60, align: 'right', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleFont: 'cactus', titleSize: 50, gapPinyin: 4, gapTitle: 5, gapSub: 4, subSize: 9.5, subTracking: 0.08, authorSize: 10.5, authorTracking: 0.3 },
};

/** F7 月門（融合：圓月＋錯落＋古畫）：一幅古畫裁成圓窗在左上，錯落直排書名在右。 */
export const fMoonGate: LayoutSpec = {
  id: 'f-moongate', zh: '月門', note: '古畫裁成圓窗，錯落直排書名在旁',
  art: [{ box: { x: 20, y: 32, w: 94, h: 94 }, round: true }],
  glyph: { mode: 'cols', box: { x: 116, y: 30, w: 42, h: 176 }, scale: 1, minLines: 2, stagger: 0.8, gap: 0.06, align: 'right' },
  text: { box: { x: 20, y: 138, w: 90, h: 80 }, align: 'left', valign: 'top', order: ['subtitle', 'authors'] },
  press: { x: 20, y: 226, w: 136, align: 'left', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleFont: 'masa', titleSize: 60, gapPinyin: 3, gapTitle: 5, gapSub: 6, subSize: 9, subTracking: 0.08, authorSize: 10.5, authorTracking: 0.3 },
};

/** F8 卷軸（融合：橫排書名＋長卷）：一條長卷橫貫中腰，書名兩行合在長卷上方，副書名與作者在長卷下方。 */
export const fScroll: LayoutSpec = {
  id: 'f-scroll', zh: '卷軸', note: '長卷橫貫中腰，書名在卷上、作者在卷下',
  art: [{ box: { x: 0, y: 104, w: 176, h: 58 }, bleed: { l: true, r: true }, multiply: true }],
  glyph: { mode: 'rows', box: { x: 20, y: 26, w: 136, h: 70 }, scale: 1, maxLines: 3, min: 8, gap: 0.12, align: 'left', valign: 'bottom' },
  text: { box: { x: 20, y: 172, w: 136, h: 46 }, align: 'left', valign: 'top', order: ['subtitle', 'authors'] },
  press: { x: 96, y: 226, w: 60, align: 'right', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleFont: 'cactus', titleSize: 60, gapTitle: 4, gapSub: 4, subSize: 9, subTracking: 0.08, authorSize: 10.5, authorTracking: 0.3 },
};
