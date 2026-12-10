import type { LayoutSpec } from '../spec';

/**
 * G 文學書衣：2026-12-10 使用者上傳兩本書的整套書籍設計（日本文學譯本、宋代生活圖文書）當參考，
 * 要求設計成 6 款彼此不同的封面。只取構圖：直排巨字書名壓在畫上、深淺兩色版、半版滿圖、白底白描人物、
 * 分割色面、團扇居中；圖一律用大都會博物館 CC0 館藏，不畫火焰、不摳人物。
 * 封底、書脊、勒口照共用底層（文衡版式＋自動書脊），顏色跟各款配色。
 * 書名字體：昭源宋體（可變字重，港台字形，繁體可用）與仙人掌明體；都是樣式表的書名字體，可在「字體與間距」換掉。
 * 座標為 B5（176×250 mm）封面。
 */

const BASE = { titleTracking: 0, titleAccent2: false, pinyinUpper: true, pinyinSize: 6.5, pinyinTracking: 0.5 } as const;

/**
 * G1 焚金：土黃底，書名一欄直排巨字貼著切口，一幅燃燒的古畫以正片疊底淡入在書名後面；
 * 作者、譯者直排在左下，一段引文橫排靠右收在地腳。
 */
export const gFlame: LayoutSpec = {
  id: 'g-flame', zh: '焚金', note: '土黃底直排巨字，火焰古畫淡入書名後',
  art: [{ box: { x: 6, y: 26, w: 112, h: 138 }, multiply: true, fade: 'xy' }],
  glyph: { mode: 'cols', box: { x: 98, y: 14, w: 64, h: 168 }, scale: 1, maxLines: 2, min: 12, gap: 0.04, align: 'right', valign: 'top', fallback: { x: 60, y: 14, w: 102, h: 168 } },
  text: {
    box: { x: 52, y: 188, w: 108, h: 34 }, align: 'right', valign: 'bottom', order: ['subtitle'],
    byline: { box: { x: 18, y: 166, w: 26, h: 56 }, align: 'left', valign: 'top', dir: 'v' },
  },
  press: { x: 18, y: 230, w: 70, align: 'left', s: 5.5, pt: 7 },
  // 書脊用一般宋體：昭源宋體是可變字型，書脊窄欄裡多作者會被量成溢出
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 600, titleSize: 150, gapTitle: 4, gapSub: 4, subSize: 9, subTracking: 0.06, authorSize: 10, authorTracking: 0.3 },
};

/**
 * G2 夜窗：深墨底，金色直排書名；一條窄長的窗景（雪中金閣）立在左側，像從門縫看進去；
 * 一道朱紅短豎線點在窗景旁，作者與副書名橫排收在窗景下方。
 */
export const gNight: LayoutSpec = {
  id: 'g-night', zh: '夜窗', note: '深底金字直排，左側窄長窗景',
  art: [{ box: { x: 20, y: 30, w: 40, h: 160 }, frame: 'mute' }],
  rules: [{ x1: 68, y1: 30, x2: 68, y2: 74, tone: 'accent', w: 1.2 }],
  glyph: { mode: 'cols', box: { x: 78, y: 28, w: 80, h: 178 }, scale: 1, maxLines: 2, min: 11, gap: 0.08, align: 'right', valign: 'top' },
  text: { box: { x: 20, y: 198, w: 120, h: 24 }, align: 'left', valign: 'top', order: ['authors', 'subtitle'] },
  press: { x: 96, y: 230, w: 60, align: 'right', s: 5.5, pt: 7 },
  // 書脊用一般宋體：昭源宋體是可變字型，書脊窄欄裡多作者會被量成溢出
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 500, titleSize: 120, gapTitle: 3, gapSub: 2, subSize: 8.5, subTracking: 0.06, authorSize: 9.5, authorTracking: 0.3 },
  spineBand: 'accent',
};

/**
 * G3 雪晴：上半滿版一幅浮世繪（雪中金閣），下半白紙；明體書名橫排靠左，
 * 一道朱紅短線之下是副書名與作者——日本文庫本的乾淨分法。
 */
export const gSnow: LayoutSpec = {
  id: 'g-snow', zh: '雪晴', note: '上半滿版浮世繪，下半白紙橫排書名',
  art: [{ box: { x: 0, y: 0, w: 176, h: 136 }, bleed: { t: true, l: true, r: true } }],
  text: { box: { x: 20, y: 150, w: 136, h: 70 }, align: 'left', valign: 'top', order: ['pinyin', 'title', 'rule', 'subtitle', 'authors'], titleLines: 2 },
  press: { x: 96, y: 230, w: 60, align: 'right', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'cactus', titleWeight: 400, titleSize: 56, gapPinyin: 3, gapTitle: 5, gapSub: 3, subSize: 9.5, subTracking: 0.06, authorSize: 10.5, authorTracking: 0.3 },
  spineBand: 'ink',
};

/**
 * G4 宋韻：白底，綠色粗宋直排書名立在右上，一道細綠線把副書名與作者隔在左邊；
 * 左上一個淡灰巨字（書名首字）當底紋；下方一長條去掉絹色的白描仕女，人物直接站在白紙上。
 */
export const gSong: LayoutSpec = {
  id: 'g-song', zh: '宋韻', note: '白底綠字直排，白描仕女站在白紙上',
  big: [{ box: { x: 12, y: 16, w: 80, h: 80 }, source: 'titleChar', tone: '#ecebe6', font: 'title', weight: 400, align: 'left' }],
  art: [{ box: { x: 0, y: 148, w: 176, h: 68 }, bleed: { l: true, r: true }, multiply: true, fade: 'x' }],
  rules: [{ x1: 126, y1: 30, x2: 126, y2: 142, tone: 'accent', w: 0.35 }],
  glyph: { mode: 'cols', box: { x: 130, y: 22, w: 30, h: 122 }, scale: 1, maxLines: 2, min: 9, gap: 0.06, align: 'right', valign: 'top', tone: 'accent' },
  text: { box: { x: 98, y: 30, w: 24, h: 114 }, align: 'right', valign: 'top', dir: 'v', order: ['subtitle', 'authors'] },
  press: { x: 18, y: 228, w: 140, align: 'center', s: 5.5, pt: 7 },
  // 書脊用一般宋體：昭源宋體是可變字型，書脊窄欄裡多作者會被量成溢出
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 800, titleSize: 76, gapTitle: 4, gapSub: 6, subSize: 11, subTracking: 0.2, authorSize: 9, authorTracking: 0.3 },
  spineBand: 'accent',
};

/**
 * G5 青瓷：封面左半是一幅滿版的宋人立軸，右半一片青瓷色；細宋巨字反白直排在色面上，
 * 副書名與作者小字橫排收在色面下方——像扉頁一樣安靜的分割。
 */
export const gCeladon: LayoutSpec = {
  id: 'g-celadon', zh: '青瓷', note: '左半滿版立軸，右半青瓷色面反白細字',
  art: [{ box: { x: 0, y: 0, w: 84, h: 250 }, bleed: { t: true, b: true, l: true } }],
  glyph: { mode: 'cols', box: { x: 94, y: 24, w: 66, h: 150 }, scale: 1, maxLines: 2, min: 10, gap: 0.04, align: 'right', valign: 'top', tone: '#fbfdfc' },
  text: { box: { x: 94, y: 182, w: 64, h: 38 }, align: 'right', valign: 'top', order: ['subtitle', 'authors'] },
  press: { x: 94, y: 230, w: 64, align: 'right', s: 5.5, pt: 7 },
  // 書脊用一般宋體：昭源宋體是可變字型，書脊窄欄裡多作者會被量成溢出
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 300, titleSize: 118, gapTitle: 3, gapSub: 3, subSize: 9, subTracking: 0.06, authorSize: 9.5, authorTracking: 0.3 },
  spineBand: 'ink',
};

/**
 * G6 團扇：米色紙，一柄宋人團扇畫居中；明體書名與副書名居中在扇上，作者居中在扇下，
 * 全書沿中軸對稱，綠色書名。
 */
export const gFan: LayoutSpec = {
  id: 'g-fan', zh: '團扇', note: '宋人團扇居中，書名與作者沿中軸對稱',
  art: [{ box: { x: 30, y: 82, w: 116, h: 106 }, round: true }],
  text: {
    box: { x: 18, y: 24, w: 140, h: 52 }, align: 'center', valign: 'top', order: ['title', 'subtitle'], titleLines: 2, titleTone: 'accent',
    byline: { box: { x: 18, y: 200, w: 140, h: 20 }, align: 'center', valign: 'top' },
  },
  press: { x: 18, y: 228, w: 140, align: 'center', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'cactus', titleWeight: 400, titleSize: 56, gapTitle: 5, gapSub: 4, subSize: 10, subTracking: 0.2, authorSize: 10, authorTracking: 0.4 },
  spineBand: 'accent',
};
