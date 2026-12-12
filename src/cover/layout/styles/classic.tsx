import type { ReactNode } from 'react';
import type { Ctx } from '../../masters/types';
import type { Box, LayoutSpec, Mapper } from '../spec';

/**
 * H 古典書衣：2026-12-11 使用者上傳一組中文古籍、中醫與文化讀物的書籍設計當參考，要求加入新的書籍樣式。
 * 只取構圖與氣質：米黃紙直排書名配淡墨山水、深綠底燙金線描山月、同一版式換色的叢書、青銅紋樣滿版留出直排題框。
 * 不用參考書的圖、書法題字與紋樣原件：山水、山月與雲雷紋全部由程式畫成（下方函式），換開本時按比例重畫。
 * 書脊、封底、勒口照共用底層（文衡版式＋自動書脊）。座標為 B5（176×250 mm）封面。
 */

const BASE = { titleTracking: 0, titleAccent2: false, pinyinUpper: true, pinyinSize: 6.5, pinyinTracking: 0.5 } as const;

/* ───────── 程式畫的裝飾（不用任何外部圖檔） ───────── */

/** 固定種子的亂數（同一本書每次畫出同一幅山水）。 */
function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 一道山脊（viewBox 0..w × 0..h）：幾個高斯山峰疊上小起伏。closed 時封到底邊成為面。 */
export function ridge(w: number, h: number, base: number, peaks: [number, number, number][], seed: number, closed = true): string {
  const r = rand(seed);
  const n = 64;
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const x = (w * i) / n;
    let y = base;
    for (const [cx, ph, pw] of peaks) y -= ph * Math.exp(-(((x - cx) / pw) ** 2));
    y += Math.sin(i * 1.7 + seed) * 0.6 + (r() - 0.5) * 0.9;
    pts.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return closed ? `M0 ${h}L${pts.join('L')}L${w} ${h}Z` : `M${pts.join('L')}`;
}

/** 放一張 SVG 在展開面座標的方框裡（viewBox 用 B5 毫米，跟著開本伸縮）。 */
function svgBox(m: Mapper, b: Box, key: string, children: ReactNode, extra?: { el?: string; bleed?: Parameters<Mapper['box']>[1]; opacity?: number }) {
  const r = m.box(b, extra?.bleed);
  return (
    <div key={key} className="cm-b cm-l-svg" data-el={extra?.el} style={{ left: r.x + 'mm', top: r.y + 'mm', width: r.w + 'mm', height: r.h + 'mm', opacity: extra?.opacity }}>
      <svg viewBox={`0 0 ${b.w} ${b.h}`} preserveAspectRatio="none" width="100%" height="100%" style={{ display: 'block', overflow: 'visible' }}>{children}</svg>
    </div>
  );
}

/** 淡墨山水：遠中近三層山，山腳以霧氣淡出到紙色；右上一輪淡月。 */
function inkLandscape(c: Ctx, m: Mapper, b: Box) {
  const ink = m.tone('ink');
  const id = `${c.uid}-hmist`;
  const layers: [string, number][] = [
    [ridge(b.w, b.h, b.h * 0.62, [[b.w * 0.16, b.h * 0.42, b.w * 0.1], [b.w * 0.3, b.h * 0.28, b.w * 0.07], [b.w * 0.78, b.h * 0.5, b.w * 0.09], [b.w * 0.9, b.h * 0.3, b.w * 0.06]], 1), 0.13],
    [ridge(b.w, b.h, b.h * 0.72, [[b.w * 0.06, b.h * 0.2, b.w * 0.08], [b.w * 0.44, b.h * 0.36, b.w * 0.12], [b.w * 0.58, b.h * 0.22, b.w * 0.06], [b.w * 0.7, b.h * 0.3, b.w * 0.1]], 2), 0.2],
    [ridge(b.w, b.h, b.h * 0.84, [[b.w * 0.22, b.h * 0.18, b.w * 0.08], [b.w * 0.64, b.h * 0.2, b.w * 0.11], [b.w * 0.95, b.h * 0.14, b.w * 0.07]], 3), 0.3],
  ];
  return svgBox(m, b, 'land', (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.7" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={id + 'm'} maskUnits="userSpaceOnUse" x="0" y="0" width={b.w} height={b.h}>
          <rect width={b.w} height={b.h} fill={`url(#${id})`} />
        </mask>
      </defs>
      <circle cx={b.w * 0.86} cy={b.h * 0.2} r={b.h * 0.07} fill={ink} fillOpacity="0.08" />
      <g mask={`url(#${id}m)`}>{layers.map(([d, o], i) => <path key={i} d={d} fill={ink} fillOpacity={o} />)}</g>
    </>
  ), { el: 'deco:landscape', bleed: { l: true, r: true } });
}

/** 金線山月：一輪月、幾重平行山線、底下一排海水紋，全部只用線（燙金版）。 */
function goldMountains(_c: Ctx, m: Mapper, b: Box) {
  const gold = m.tone('accent');
  const lines: ReactNode[] = [];
  const peaks: [number, number, number][] = [[b.w * 0.22, b.h * 0.3, b.w * 0.12], [b.w * 0.52, b.h * 0.46, b.w * 0.14], [b.w * 0.84, b.h * 0.26, b.w * 0.1]];
  for (let k = 0; k < 7; k++) {
    const base = b.h * 0.6 + k * b.h * 0.035;
    const scale = 1 - k * 0.11;
    lines.push(<path key={'r' + k} d={ridge(b.w, b.h, base, peaks.map(([x, h, w]) => [x, h * scale, w]), 11 + k, false)} fill="none" stroke={gold} strokeWidth={k === 0 ? 0.5 : 0.28} />);
  }
  // 海水紋（青海波）：一排同心半圓
  const waveY = b.h * 0.95;
  const R = 5;
  for (let x = R; x < b.w; x += R * 2) {
    for (const rr of [R, R * 0.66, R * 0.33]) lines.push(<path key={`w${x}-${rr}`} d={`M${x - rr} ${waveY}A${rr} ${rr} 0 0 1 ${x + rr} ${waveY}`} fill="none" stroke={gold} strokeWidth={0.25} />);
  }
  // 月：一圈細線加一道內圈
  const mx = b.w * 0.3;
  const my = b.h * 0.2;
  lines.push(<circle key="moon" cx={mx} cy={my} r={b.h * 0.1} fill="none" stroke={gold} strokeWidth={0.5} />);
  lines.push(<circle key="moon2" cx={mx} cy={my} r={b.h * 0.085} fill="none" stroke={gold} strokeWidth={0.2} />);
  return svgBox(m, b, 'gold', <>{lines}</>, { el: 'deco:goldline' });
}

/** 雲雷紋一格（cell × cell）：雷紋方螺旋與雲紋圓螺旋交錯，flip 讓相鄰格反向。 */
function thunderCell(x: number, y: number, s: number, kind: 'lei' | 'yun', flip: boolean) {
  const k = s / 12;
  const tr = `translate(${x} ${y}) scale(${flip ? -k : k} ${k})${flip ? ' translate(-12 0)' : ''}`;
  const d = kind === 'lei'
    ? 'M1 11V1H11V9H3V3H9V7H5V5'
    : 'M6 6.2a1 1 0 0 1 1.4-1.2a2.2 2.2 0 0 1-0.6 3.6a3.4 3.4 0 0 1-4.2-3.4a4.6 4.6 0 0 1 4.4-4.4a5 5 0 0 1 4.6 4.8v5.6H1';
  return <path key={`${x}-${y}`} d={d} transform={tr} fill="none" strokeLinecap="square" />;
}

/** 青銅紋樣滿版：雲雷紋格子鋪在上半，留出右邊一個直排題框；紋樣只用線，退成次要色。 */
function bronzeField(c: Ctx, m: Mapper, b: Box, frame: Box) {
  const line = m.tone('mute');
  const acc = m.tone('accent');
  const paper = m.tone('paper');
  const s = 11;
  const cells: ReactNode[] = [];
  for (let j = 0; j * s < b.h; j++) {
    for (let i = 0; i * s < b.w; i++) cells.push(thunderCell(i * s, j * s, s, (i + j) % 2 ? 'yun' : 'lei', (i + j) % 4 > 1));
  }
  const id = `${c.uid}-hbr`;
  const fr = { x: frame.x - b.x, y: frame.y - b.y, w: frame.w, h: frame.h };
  return [
    svgBox(m, b, 'bronze', (
      <>
        <defs>
          <clipPath id={id}><rect width={b.w} height={b.h} /></clipPath>
        </defs>
        <g clipPath={`url(#${id})`} stroke={line} strokeWidth={0.9}>{cells}</g>
        <line x1="0" y1={b.h - 0.6} x2={b.w} y2={b.h - 0.6} stroke={acc} strokeWidth={0.6} />
      </>
    ), { el: 'deco:pattern', bleed: { l: true, r: true, t: true } }),
    // 題框：紙色底（不屬於加工鍵，免得燙金版把整塊底連書名一起填滿）、強調色雙線（deco:cartouche，只有線）
    svgBox(m, frame, 'cartouche-bg', <rect x="0" y="0" width={fr.w} height={fr.h} fill={paper} />),
    svgBox(m, frame, 'cartouche', (
      <>
        <rect x="0.6" y="0.6" width={fr.w - 1.2} height={fr.h - 1.2} fill="none" stroke={acc} strokeWidth={0.9} />
        <rect x="2.2" y="2.2" width={fr.w - 4.4} height={fr.h - 4.4} fill="none" stroke={acc} strokeWidth={0.3} />
      </>
    ), { el: 'deco:cartouche' }),
  ];
}

/* ───────── 版式 ───────── */

/**
 * H1 山居：米黃紙，書名一欄直排在右上，副書名與作者直排在旁；下半一幅淡墨山水，
 * 山腳霧氣淡出到紙色，一方朱印點在作者下方。
 */
export const hShanju: LayoutSpec = {
  id: 'h-shanju', zh: '米黃山水', note: '米黃紙直排書名，下半程式繪淡墨山水',
  shapes: [{ kind: 'rect', box: { x: 104, y: 120, w: 7, h: 7 }, tone: 'accent' }],
  glyph: { mode: 'cols', box: { x: 118, y: 24, w: 42, h: 116 }, scale: 1, maxLines: 2, min: 9, gap: 0.12, align: 'right', valign: 'top', fallback: { x: 72, y: 24, w: 88, h: 116 } },
  text: { box: { x: 94, y: 26, w: 20, h: 90 }, align: 'right', valign: 'top', dir: 'v', order: ['subtitle', 'authors'] },
  press: { x: 18, y: 228, w: 140, align: 'center', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'cactus', titleWeight: 400, titleSize: 76, gapTitle: 4, gapSub: 6, subSize: 9.5, subTracking: 0.2, authorSize: 10, authorTracking: 0.3 },
  decor: (c, m) => inkLandscape(c, m, { x: 0, y: 138, w: 176, h: 80 }),
  spineBand: 'accent',
};

/**
 * H2 碧山：深綠底，金色細宋直排書名靠右，左上一輪線描月；下半幾重平行山線與一排海水紋，
 * 全部單線，可整版燙金。
 */
export const hBishan: LayoutSpec = {
  id: 'h-bishan', zh: '金線山月', note: '深綠底金字直排，線描山月可燙金',
  glyph: { mode: 'cols', box: { x: 124, y: 24, w: 36, h: 112 }, scale: 1, maxLines: 2, min: 9, gap: 0.12, align: 'right', valign: 'top', tone: 'accent', fallback: { x: 84, y: 24, w: 76, h: 112 } },
  text: { box: { x: 104, y: 26, w: 16, h: 96 }, align: 'right', valign: 'top', dir: 'v', order: ['subtitle', 'authors'] },
  press: { x: 18, y: 230, w: 140, align: 'center', s: 5.5, pt: 7 },
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 300, titleSize: 72, gapTitle: 4, gapSub: 6, subSize: 9, subTracking: 0.2, authorSize: 9.5, authorTracking: 0.3 },
  decor: (c, m) => goldMountains(c, m, { x: 14, y: 22, w: 148, h: 200 }),
  spineBand: 'accent',
};

/**
 * H3–H5 叢書：同一版式換色。右邊一條書系色直帶，書名反白直排在帶上；
 * 左上書系色塊印叢書名與冊號，左下一段回紋，整套上架顏色成列、位置不變。
 */
export const hCongshu: LayoutSpec = {
  id: 'h-congshu', zh: '叢書直帶', note: '書系色直帶反白直排書名，叢書名色塊與回紋',
  panels: [{ box: { x: 118, y: 0, w: 42, h: 250 }, tone: 'accent', bleed: { t: true, b: true } }],
  mark: { box: { x: 18, y: 20, w: 64, h: 9 } },
  pattern: [{ box: { x: 18, y: 204, w: 84, h: 9 }, kind: 'huiwen', tone: 'accent', cell: 9, opacity: 0.85 }],
  glyph: { mode: 'cols', box: { x: 124, y: 28, w: 30, h: 150 }, scale: 1, maxLines: 2, min: 8, gap: 0.12, align: 'center', valign: 'top', on: 'accent', tone: 'paper' },
  text: { box: { x: 94, y: 40, w: 22, h: 150 }, align: 'right', valign: 'top', dir: 'v', order: ['subtitle', 'volume'], byline: { box: { x: 60, y: 40, w: 30, h: 150 }, align: 'right', valign: 'top', dir: 'v' } },
  press: { x: 18, y: 226, w: 84, align: 'left', s: 6, pt: 7.5 },
  type: { ...BASE, titleFont: 'serif', titleWeight: 700, titleSize: 64, gapTitle: 4, gapSub: 8, subSize: 9.5, subTracking: 0.2, authorSize: 10, authorTracking: 0.3 },
  spineBand: 'accent',
};

/** 紋樣區與題框（B5）：紋樣鋪滿上半，題框在右側。 */
const BRONZE: Box = { x: 0, y: 0, w: 176, h: 192 };
const CARTOUCHE: Box = { x: 112, y: 22, w: 42, h: 156 };

/**
 * H6–H7 紋樣：雲雷紋鋪滿上半（只用線，退成次要色），右側留一個雙線題框直排書名；
 * 下半素紙，副書名與作者橫排，深淺兩版同一版式。
 */
export const hWenyang: LayoutSpec = {
  id: 'h-wenyang', zh: '紋樣題框', note: '雲雷紋滿版上半，雙線題框直排書名',
  glyph: { mode: 'cols', box: { x: 117, y: 30, w: 32, h: 140 }, scale: 1, maxLines: 2, min: 8, gap: 0.12, align: 'center', valign: 'top' },
  text: { box: { x: 18, y: 202, w: 112, h: 22 }, align: 'left', valign: 'top', order: ['subtitle', 'authors'] },
  press: { x: 18, y: 230, w: 140, align: 'right', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'cactus', titleWeight: 400, titleSize: 64, gapTitle: 4, gapSub: 3, subSize: 10, subTracking: 0.16, authorSize: 10, authorTracking: 0.3 },
  decor: (c, m) => bronzeField(c, m, BRONZE, CARTOUCHE),
  spineBand: 'accent',
};
