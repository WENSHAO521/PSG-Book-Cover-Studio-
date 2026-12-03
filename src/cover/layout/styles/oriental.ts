import type { LayoutSpec } from '../spec';

/**
 * C 東方古典意趣：紋樣只做底、古畫只取局部，焦點永遠是題簽或直排書名。
 * 底紋是獨立的一層（PatternSpec），和圖片層分開，母版可以換紋樣。
 */

/** C1 題簽：滿版紋樣做底，一條題簽直排書名（參考 C1 寒柳堂集）。 */
export const cSlip: LayoutSpec = {
  id: 'c-slip', zh: '紋樣題簽', note: '滿版紋樣，直排題簽是唯一焦點',
  pattern: [{ box: { x: 0, y: 0, w: 176, h: 250 }, bleed: { t: true, b: true, l: true, r: true }, kind: 'huiwen', tone: 'mute' }],
  text: {
    box: { x: 114, y: 22, w: 42, h: 168 }, align: 'right', valign: 'top', dir: 'v', order: ['title', 'authors'], titleLines: 2,
    slip: { bg: '#f3ecdc', line: 'accent' },
  },
  press: { x: 20, y: 224, w: 120, align: 'left', s: 7, pt: 8 },
  type: { titleFont: 'kai', titleWeight: 600, titleSize: 30, titleTracking: 0.16, gapTitle: 4, top: 22, subSize: 9.5, subTracking: 0.12, authorSize: 10, authorTracking: 0.3 },
  spineBg: 'paper',
};

/** C2 畫意：古畫只用一角，大量留白，黑色大書名直排靠右（參考 C3 權力的毛細管作用）。 */
export const cDetail: LayoutSpec = {
  id: 'c-detail', zh: '古畫局部', note: '古畫取一角，留白，大字直排書名',
  art: [{ box: { x: 0, y: 112, w: 100, h: 138 }, bleed: { l: true, b: true }, multiply: true }],
  text: { box: { x: 112, y: 22, w: 46, h: 184 }, align: 'right', valign: 'top', dir: 'v', order: ['title', 'subtitle', 'authors'], titleLines: 2 },
  press: { x: 106, y: 226, w: 52, align: 'right', s: 6.5, pt: 7.5 },
  type: { titleFont: 'serif', titleWeight: 900, titleSize: 40, titleTracking: 0.04, gapTitle: 5, gapSub: 4, top: 22, subSize: 10, subTracking: 0.12, authorSize: 10.5, authorTracking: 0.3 },
};

/** C3 赭書：淺色紋理底，一塊色塊放直排書名（參考 C4 思想是生活的一種方式）。 */
export const cBlock: LayoutSpec = {
  id: 'c-block', zh: '色塊直排', note: '淺紋理底，色塊裡放直排書名',
  pattern: [{ box: { x: 0, y: 0, w: 176, h: 250 }, bleed: { t: true, b: true, l: true, r: true }, kind: 'hatch', tone: 'mute', opacity: 0.35 }],
  panels: [{ box: { x: 102, y: 0, w: 50, h: 184 }, tone: 'accent', bleed: { t: true } }],
  text: {
    box: { x: 106, y: 18, w: 42, h: 156 }, align: 'center', valign: 'top', dir: 'v', on: 'accent', order: ['title', 'subtitle'], titleLines: 2,
    byline: { box: { x: 18, y: 196, w: 80, h: 22 }, align: 'left', valign: 'bottom' },
  },
  press: { x: 100, y: 224, w: 56, align: 'right', s: 6.5, pt: 7.5 },
  type: { titleFont: 'serif', titleWeight: 700, titleSize: 30, titleTracking: 0.1, gapTitle: 5, top: 18, subSize: 9.5, subTracking: 0.14, authorSize: 10.5, authorTracking: 0.32 },
};

/** C4 簡牘：一色底上一組竹簡般的直條，淺色字直排（參考 C5 隋唐制度淵源略論稿）。母版用深色 paper。 */
export const cSlips: LayoutSpec = {
  id: 'c-slips', zh: '竹簡條紋', note: '深色底，竹簡直條紋樣，淺字直排',
  pattern: [{ box: { x: 0, y: 0, w: 92, h: 250 }, bleed: { t: true, b: true, l: true }, kind: 'slips', tone: 'ink', opacity: 0.2 }],
  text: { box: { x: 102, y: 24, w: 54, h: 186 }, align: 'right', valign: 'top', dir: 'v', order: ['title', 'subtitle', 'authors'], titleLines: 2 },
  press: { x: 102, y: 226, w: 54, align: 'right', s: 6.5, pt: 7.5 },
  type: { titleFont: 'serif', titleWeight: 800, titleSize: 40, titleTracking: 0.06, gapTitle: 6, gapSub: 4, top: 24, subSize: 10, subTracking: 0.12, authorSize: 10.5, authorTracking: 0.3 },
};
