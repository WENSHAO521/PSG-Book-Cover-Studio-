import type { LayoutSpec, ShapeSpec } from '../spec';

/**
 * E 現代平面・幾何：色塊、幾何圖形、巨大字母或編號。
 * 圖形是參數化圖層（ShapeSpec，顏色取自配色）。
 */

/** E1 色階：一疊同色、深淺遞減的色條，書名小字置頂（參考 E1 Interaction of Color）。 */
const bars: ShapeSpec[] = [0.95, 0.78, 0.62, 0.46, 0.32, 0.2].map((o, i) => ({ kind: 'rect', box: { x: 22, y: 116 + i * 16, w: 132, h: 11 }, tone: 'accent', opacity: o }));
export const eBars: LayoutSpec = {
  id: 'e-bars', zh: '色階', note: '一疊深淺遞減的色條，書名小字置頂',
  shapes: bars,
  text: { box: { x: 22, y: 24, w: 132, h: 80 }, align: 'left', valign: 'top', order: ['authors', 'title', 'subtitle'] },
  press: { x: 22, y: 226, w: 132, align: 'left', s: 7, pt: 8 },
  type: { titleFont: 'sans', titleWeight: 700, titleSize: 30, titleAccent2: false, gapTitle: 4, gapSub: 6, top: 24, titleTracking: 0.02, subSize: 9.5, subTracking: 0.04, authorSize: 10.5, authorTracking: 0.08 },
  spineBand: 'accent',
};

/** E2 字標：一個巨大的字母（或書名首字），旁邊細小的資訊（參考 E3 理想國譯叢）。 */
export const eLetter: LayoutSpec = {
  id: 'e-letter', zh: '巨字', note: '巨大字母或首字，細小資訊',
  big: [{ box: { x: 14, y: 18, w: 148, h: 150 }, source: 'initial', tone: 'ink', font: 'sans', weight: 900, align: 'left' }],
  text: { box: { x: 22, y: 178, w: 110, h: 40 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'authors'] },
  mark: { box: { x: 140, y: 178, w: 14, h: 40 } },
  press: { x: 22, y: 226, w: 132, align: 'left', s: 6.5, pt: 7.5 },
  type: { titleFont: 'sans', titleWeight: 700, titleSize: 20, titleAccent2: false, gapTitle: 3, gapSub: 5, top: 178, titleTracking: 0.02, subSize: 9, subTracking: 0.04, authorSize: 10, authorTracking: 0.08 },
  spineBand: 'accent',
};

/**
 * E3 疊印：兩塊錯位的矩形色塊在下半部疊印（正片疊底，重疊處自然變深），一條墨色細線收住上緣；
 * 書名在頂部（包浩斯式平面構成；原本的兩個重疊圓已換掉）。
 */
export const eCircles: LayoutSpec = {
  id: 'e-overprint', zh: '疊印色塊', note: '兩塊錯位矩形疊印，墨線收邊，兩色完成',
  shapes: [
    { kind: 'rect', box: { x: 20, y: 100, w: 62, h: 114 }, tone: 'accent', multiply: true },
    { kind: 'rect', box: { x: 56, y: 132, w: 100, h: 62 }, tone: 'mute', multiply: true },
    { kind: 'rect', box: { x: 20, y: 92, w: 136, h: 0.8 }, tone: 'ink' },
  ],
  text: { box: { x: 20, y: 22, w: 136, h: 64 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'authors'] },
  press: { x: 20, y: 228, w: 136, align: 'left', s: 6.5, pt: 7.5 },
  type: { titleFont: 'sans', titleWeight: 900, titleSize: 34, titleAccent2: false, gapTitle: 4, gapSub: 6, top: 22, titleTracking: 0.02, subSize: 9.5, subTracking: 0.04, authorSize: 10.5, authorTracking: 0.1 },
};

/**
 * E4 期號：期刊式封面（參考 E6 思想史 14、學術輯刊）。頂端一道強調色粗線當刊頭，
 * 書名在左上；下半部是一欄「要目」：取書稿的研究價值（沒有時取關鍵詞），編號＋標題＋一行說明，
 * 細線分隔，像期刊封面上的本期目錄。不用書法水印，也不印書系編號。
 */
/** 版式檔不引用 kit（會形成循環依賴），字體直接用封面的 CSS 變數。 */
const SERIF = "var(--cm-serif, 'Noto Serif TC', 'Noto Serif SC', serif)";
const SANS = "var(--cm-sans, 'Noto Sans TC', 'Noto Sans SC', sans-serif)";

export const eNumber: LayoutSpec = {
  id: 'e-number', zh: '期刊要目', note: '刊頭粗線，書名在左上，下半部列出本書要目',
  rules: [
    { x1: 22, y1: 16, x2: 154, y2: 16, tone: 'accent', w: 2.4 },
    { x1: 22, y1: 124, x2: 154, y2: 124, tone: 'ink', w: 0.5 },
  ],
  text: { box: { x: 22, y: 26, w: 132, h: 88 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'authors'] },
  press: { x: 22, y: 226, w: 90, align: 'left', s: 6.5, pt: 7.5 },
  type: { titleFont: 'serif', titleWeight: 700, titleSize: 40, titleAccent2: false, titleLeading: 1.15, gapTitle: 6, gapSub: 8, top: 26, titleTracking: 0.04, subSize: 10, subTracking: 0.1, authorSize: 11, authorTracking: 0.2 },
  decor: (c, m) => {
    const rows = c.t.values.length ? c.t.values.slice(0, 4) : c.t.keywords.slice(0, 4).map((k) => ({ title: k, text: '' }));
    if (!rows.length) return null;
    const ink = m.tone('ink');
    const mute = m.tone('mute');
    const acc = m.tone('accent');
    const k = Math.min(m.X, m.Y);
    const rowH = 19 * m.Y;
    return (
      <div className="cm-b cm-l-contents" data-el="deco:contents" style={{ left: m.x(22) + 'mm', top: m.y(128) + 'mm', width: 132 * m.X + 'mm', color: ink }}>
        <div style={{ font: `500 ${7.2 * k}pt/1 ${SANS}`, letterSpacing: '0.3em', color: mute, marginBottom: 4 * m.Y + 'mm' }}>本書要目</div>
        {rows.map((r, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: `${12 * m.X}mm 1fr`, alignItems: 'baseline', height: rowH + 'mm', paddingTop: 3.2 * m.Y + 'mm', boxSizing: 'border-box', borderTop: `0.2mm solid ${mute}` }}>
            <span style={{ font: `500 ${8 * k}pt/1 ${SANS}`, color: acc, fontVariantNumeric: 'tabular-nums' }}>{String(i + 1).padStart(2, '0')}</span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', font: `600 ${10.5 * k}pt/1.3 ${SERIF}`, letterSpacing: '0.08em' }}>{r.title}</span>
              {r.text && <span style={{ display: 'block', marginTop: 1.6 * m.Y + 'mm', font: `400 ${7.4 * k}pt/1.45 ${SERIF}`, color: mute, letterSpacing: '0.04em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.text}</span>}
            </span>
          </div>
        ))}
      </div>
    );
  },
};

/** E5 小景：一張刻意做小的照片在上，大字書名在下（參考 E4 Learning from Las Vegas）。 */
export const ePhoto: LayoutSpec = {
  id: 'e-photo', zh: '小照大字', note: '上方一張小照片，下方大字書名',
  art: [{ box: { x: 52, y: 28, w: 72, h: 52 } }],
  text: { box: { x: 18, y: 96, w: 140, h: 116 }, align: 'center', valign: 'top', order: ['title', 'subtitle', 'authors', 'pinyin'] },
  press: { x: 18, y: 226, w: 140, align: 'center', s: 7, pt: 8 },
  type: { titleFont: 'serif', titleWeight: 600, titleSize: 46, titleAccent2: false, titleLeading: 1.12, gapTitle: 7, gapSub: 6, top: 96, titleTracking: 0.08, subSize: 10, subTracking: 0.14, authorSize: 11, authorTracking: 0.24 },
};
