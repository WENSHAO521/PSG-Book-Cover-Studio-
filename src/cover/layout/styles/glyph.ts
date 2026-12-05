import type { LayoutSpec } from '../spec';

/**
 * F 書名造型：書名本身就是畫面。一字一格，按造型擺放（階梯、錯落、對角、分欄），
 * 其他出版元素退成細小的字，大片留白。取自 2026-12-05 使用者上傳的 40 款書名排字樣稿，
 * 只用排字結構；需要圖的兩款（月門、卷軸）用館藏 CC0 古畫。
 * 字體（2026-12-05 使用者要書法或好看的標題字，且要支援繁體）：錯落、月門用正風毛筆（行書），
 * 圓月、影字用莫大毛筆，印字、卷軸用仙人掌明體，階梯用霞鶩文楷粗體，對角用思源宋體特粗。
 * 都是樣式表的書名字體，使用者可以在「字體與間距」換掉。
 * 座標為 B5（176×250 mm）封面；書名字格上限 = 樣式表書名字級 × glyph.scale，放不下自動縮。
 */

const LIGHT = { titleFont: 'serif', titleWeight: 500, titleTracking: 0, titleAccent2: false, pinyinUpper: true, pinyinSize: 6.5, pinyinTracking: 0.6 } as const;

/** F1 階梯：書名一字一階，從左上斜落到右下；作者與副書名小字收在左下。 */
export const fStair: LayoutSpec = {
  id: 'f-stair', zh: '階梯', note: '書名一字一階斜落，小字收在左下',
  glyph: { mode: 'stair', box: { x: 20, y: 22, w: 136, h: 156 }, scale: 1.25 },
  text: { box: { x: 20, y: 186, w: 100, h: 34 }, align: 'left', valign: 'bottom', order: ['authors', 'subtitle'] },
  press: { x: 96, y: 226, w: 60, align: 'right', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleFont: 'kai', titleWeight: 700, titleSize: 72, gapSub: 3, gapTitle: 3, gapPinyin: 3, subSize: 8.5, subTracking: 0.06, authorSize: 10, authorTracking: 0.3 },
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

/** F5 影字：整個書名放大成淡色影字直落出血，前面一組小直排書名與作者。 */
export const fGhost: LayoutSpec = {
  id: 'f-ghost', zh: '影字', note: '書名放大成淡影出血，前面小直排書名',
  big: [{ box: { x: 6, y: -6, w: 54, h: 262 }, source: 'title', tone: 'mute', font: 'title', weight: 400, v: true, opacity: 0.22 }],
  glyph: { mode: 'cols', box: { x: 70, y: 62, w: 46, h: 128 }, scale: 0.85, maxLines: 2, gap: 0.1, align: 'center' },
  text: { box: { x: 122, y: 118, w: 20, h: 94 }, align: 'left', valign: 'top', dir: 'v', order: ['authors', 'subtitle'] },
  press: { x: 96, y: 226, w: 60, align: 'right', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleFont: 'bakudai', titleSize: 64, gapTitle: 4, gapSub: 4, subSize: 8.5, subTracking: 0.12, authorSize: 10, authorTracking: 0.4 },
};

/** F6 對角：書名拆成兩半，前半直排在左上、後半直排在右下，中間一小段資訊。 */
export const fCorner: LayoutSpec = {
  id: 'f-corner', zh: '對角', note: '書名拆兩半，左上與右下對角呼應',
  // 長書名退回分欄時只排在左側一欄寬，不壓到中間的作者資訊
  glyph: { mode: 'split', box: { x: 20, y: 22, w: 136, h: 196 }, scale: 1.25, fallback: { x: 20, y: 22, w: 34, h: 196 } },
  text: { box: { x: 56, y: 90, w: 66, h: 72 }, align: 'center', valign: 'center', order: ['authors', 'subtitle'] },
  press: { x: 20, y: 226, w: 80, align: 'left', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleWeight: 900, titleSize: 72, gapPinyin: 3, gapTitle: 4, gapSub: 3, subSize: 8, subTracking: 0.08, authorSize: 10, authorTracking: 0.3 },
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

/** F8 卷軸（融合：對角＋圖窗）：一條長卷橫貫中腰，書名前半在卷上、後半在卷下對角收住。 */
export const fScroll: LayoutSpec = {
  id: 'f-scroll', zh: '卷軸', note: '長卷橫貫中腰，書名上下對角',
  art: [{ box: { x: 0, y: 104, w: 176, h: 58 }, bleed: { l: true, r: true }, multiply: true }],
  // 長書名退回分行時只排在長卷上方，不壓到副書名、作者與長卷
  glyph: { mode: 'split', dir: 'h', box: { x: 20, y: 22, w: 136, h: 194 }, scale: 1.15, min: 7, fallback: { x: 20, y: 22, w: 136, h: 34 } },
  text: { box: { x: 20, y: 60, w: 136, h: 38 }, align: 'left', valign: 'top', order: ['subtitle', 'authors'] },
  press: { x: 20, y: 226, w: 80, align: 'left', s: 6.5, pt: 7.5 },
  type: { ...LIGHT, titleFont: 'cactus', titleSize: 68, gapTitle: 4, gapSub: 4, subSize: 9, subTracking: 0.08, authorSize: 10.5, authorTracking: 0.3 },
};
