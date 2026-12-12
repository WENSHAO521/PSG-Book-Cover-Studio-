import type { ReactNode } from 'react';
import type { Ctx } from '../../masters/types';
import type { Box, LayoutSpec, Mapper } from '../spec';
import { ridge } from './classic';

/**
 * I 全景經典學術：2026-12-12 使用者上傳一組人文學術叢書與一本中醫古方書的封面當參考，要求單獨加一組「全景經典學術」專用樣式。
 * 只取構圖：整面色底配毛筆大字書名與一方版畫感的底圖（同版換三色成套）、色底上中英雙書名、淺底淡彩山水配一個小色點、
 * 斜切雙色（一邊書影紙色、一邊色底大字）。不用參考書的插圖、人物、題字與古籍書影：底圖、山水、書影格線全部由程式畫成。
 * 書脊、封底、勒口照共用底層（文衡版式＋自動書脊）。座標為 B5（176×250 mm）封面。
 */

const BASE = { titleTracking: 0, titleAccent2: false, pinyinUpper: true, pinyinSize: 6.5, pinyinTracking: 0.5 } as const;

/** 放一張 SVG 在展開面座標的方框裡（viewBox 用 B5 毫米，跟著開本伸縮）。 */
function svgBox(m: Mapper, b: Box, key: string, children: ReactNode, extra?: { el?: string; bleed?: Parameters<Mapper['box']>[1]; keep?: string }) {
  const r = m.box(b, extra?.bleed);
  return (
    <div key={key} className="cm-b cm-l-svg" data-el={extra?.el} style={{ left: r.x + 'mm', top: r.y + 'mm', width: r.w + 'mm', height: r.h + 'mm' }}>
      <svg viewBox={`0 0 ${b.w} ${b.h}`} preserveAspectRatio={extra?.keep ?? 'none'} width="100%" height="100%" style={{ display: 'block', overflow: 'visible' }}>{children}</svg>
    </div>
  );
}

/** 書影：只取書稿已有的提要或題名，不杜撰古文、不重複填滿空欄。 */
function shadowText(c: Ctx, quoteFirst = false): string {
  const settings = c.ty.bookShadow;
  const abstract = c.t.abstract.join('').trim();
  const title = [c.t.title, c.t.subtitle].filter(Boolean).join('　').trim();
  if (settings?.source === 'custom') return settings.text?.trim() ?? '';
  if (settings?.source === 'title') return title;
  if (settings?.source === 'abstract') return abstract;
  const quote = c.t.quote?.trim();
  return (quoteFirst ? quote || abstract : abstract || quote) || title;
}

/** 界行與逐字定位的真實直排文字（右起左行）；未填文字時只留界線。 */
function bookShadow(c: Ctx, b: Box, tone: string, baseOpacity: number, baseCols: number, quoteFirst = false, diagonal = false): ReactNode {
  const s = c.ty.bookShadow;
  if (s?.visible === false) return null;
  const cols = s?.columns ?? baseCols;
  const opacity = s?.opacity === undefined ? baseOpacity : s.opacity / 100;
  const ruleOpacity = s?.ruleOpacity === undefined ? baseOpacity * 0.65 : s.ruleOpacity / 100;
  const text = shadowText(c, quoteFirst);
  const chars = Array.from(text.replace(/\s+/gu, ''));
  const inset = diagonal ? 7 : 0;
  const pitch = (b.w - inset) / cols;
  const size = pitch * 0.68 * ((s?.size ?? 100) / 100);
  const step = Math.max(pitch * 0.94, size * 1.15);
  const pad = pitch * 0.55;
  // I6 的色塊從右上往左下切入。依曲線保守估算每列可見高度，避開出血邊。
  const glyphs: ReactNode[] = [];
  const width = b.w - inset;
  for (let col = 0; col < cols && glyphs.length < chars.length; col++) {
    const x = b.w - (col + 0.5) * width / cols;
    const limit = diagonal ? diagonalLimit((x + size / 2) * 0.38 / b.w) * b.h : b.h;
    for (let y = inset + pad + step / 2; y + step / 2 <= limit - pad - inset && glyphs.length < chars.length; y += step) {
      const i = glyphs.length;
      glyphs.push(<text key={i} x={x} y={y}>{chars[i]}</text>);
    }
  }
  return (
    <g>
      {s?.rules !== false && <g stroke={tone} strokeWidth={0.18} opacity={ruleOpacity}>
        {Array.from({ length: cols + 1 }, (_, i) => <line key={i} x1={inset + i * pitch} y1={0} x2={inset + i * pitch} y2={b.h} />)}
      </g>}
      <g data-book-shadow-text="" fill={tone} opacity={opacity} fontFamily={s?.font === 'kai' ? KAI : SERIF} fontWeight={400} fontSize={size} textAnchor="middle" dominantBaseline="central">
        {glyphs}
      </g>
    </g>
  );
}

/** 版畫山：一面山形裡填滿細橫線（木刻的刀痕），上緣再描一道粗線。 */
function printHills(c: Ctx, m: Mapper, b: Box, key: string, tone: string): ReactNode {
  const id = `${c.uid}-${key}`;
  const far = ridge(b.w, b.h, b.h * 0.55, [[b.w * 0.2, b.h * 0.35, b.w * 0.12], [b.w * 0.62, b.h * 0.5, b.w * 0.14], [b.w * 0.92, b.h * 0.3, b.w * 0.08]], 21);
  const near = ridge(b.w, b.h, b.h * 0.8, [[b.w * 0.08, b.h * 0.2, b.w * 0.1], [b.w * 0.42, b.h * 0.28, b.w * 0.13], [b.w * 0.78, b.h * 0.22, b.w * 0.1]], 22);
  const hatch: ReactNode[] = [];
  for (let y = 0; y < b.h; y += 1.1) hatch.push(<line key={y} x1={0} y1={y} x2={b.w} y2={y} />);
  return svgBox(m, b, key, (
    <>
      <defs>
        <clipPath id={id + 'f'}><path d={far} /></clipPath>
        <clipPath id={id + 'n'}><path d={near} /></clipPath>
      </defs>
      <g clipPath={`url(#${id}f)`} stroke={tone} strokeWidth={0.45} opacity={0.55}>{hatch}</g>
      <path d={far} fill="none" stroke={tone} strokeWidth={0.9} opacity={0.7} />
      <path d={near} fill={tone} />
      <g clipPath={`url(#${id}n)`} stroke={m.tone('paper')} strokeWidth={0.35} opacity={0.5}>{hatch.filter((_, i) => i % 3 === 0)}</g>
    </>
  ), { el: 'deco:print', bleed: { l: true, r: true, b: true } });
}

/** 層山：三道山脊面由淺到深疊在下緣（色底上用深一階的同色）。 */
function layerHills(_c: Ctx, m: Mapper, b: Box, tone: string, seed: number): ReactNode {
  const layers: [string, number][] = [
    [ridge(b.w, b.h, b.h * 0.5, [[b.w * 0.15, b.h * 0.3, b.w * 0.12], [b.w * 0.55, b.h * 0.42, b.w * 0.16], [b.w * 0.9, b.h * 0.28, b.w * 0.1]], seed), 0.35],
    [ridge(b.w, b.h, b.h * 0.68, [[b.w * 0.32, b.h * 0.3, b.w * 0.14], [b.w * 0.74, b.h * 0.26, b.w * 0.12]], seed + 1), 0.55],
    [ridge(b.w, b.h, b.h * 0.86, [[b.w * 0.1, b.h * 0.16, b.w * 0.1], [b.w * 0.5, b.h * 0.2, b.w * 0.15], [b.w * 0.94, b.h * 0.14, b.w * 0.08]], seed + 2), 0.85],
  ];
  return svgBox(m, b, 'hills', <>{layers.map(([d, o], i) => <path key={i} d={d} fill={tone} fillOpacity={o} />)}</>, { el: 'deco:hills', bleed: { l: true, r: true, b: true } });
}

/** 淡彩山水：滿版淺色山影與幾道水紋曲線，壓得很淡，讓書名浮在上面。 */
function paleScape(c: Ctx, m: Mapper, b: Box): ReactNode {
  const tone = m.tone('mute');
  const id = `${c.uid}-ipale`;
  const hills: [string, number][] = [
    [ridge(b.w, b.h, b.h * 0.42, [[b.w * 0.12, b.h * 0.2, b.w * 0.1], [b.w * 0.36, b.h * 0.14, b.w * 0.08]], 31), 0.16],
    [ridge(b.w, b.h, b.h * 0.66, [[b.w * 0.7, b.h * 0.26, b.w * 0.14], [b.w * 0.95, b.h * 0.18, b.w * 0.08]], 32), 0.2],
    [ridge(b.w, b.h, b.h * 0.9, [[b.w * 0.25, b.h * 0.18, b.w * 0.14], [b.w * 0.6, b.h * 0.12, b.w * 0.1]], 33), 0.24],
  ];
  const river = (y: number, k: number) => `M0 ${y}C${b.w * 0.25} ${y - 8 * k},${b.w * 0.45} ${y + 10 * k},${b.w * 0.7} ${y + 2 * k}S${b.w * 0.95} ${y - 6 * k},${b.w} ${y - 2 * k}`;
  return svgBox(m, b, 'pale', (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.9" />
        </linearGradient>
        <mask id={id + 'm'} maskUnits="userSpaceOnUse" x="0" y="0" width={b.w} height={b.h}><rect width={b.w} height={b.h} fill={`url(#${id})`} /></mask>
      </defs>
      <g mask={`url(#${id}m)`}>
        {hills.map(([d, o], i) => <path key={i} d={d} fill={tone} fillOpacity={o} />)}
        {[0.3, 0.52, 0.76].map((y, i) => <path key={'r' + i} d={river(b.h * y, i % 2 ? -1 : 1)} fill="none" stroke={tone} strokeOpacity={0.35} strokeWidth={0.6} />)}
      </g>
    </>
  ), { el: 'deco:landscape', bleed: { l: true, r: true, t: true, b: true } });
}

/** 斜切雙色：右下一大片色底（斜邊），左上紙色上鋪書影格線，斜邊旁幾圈雲紋細線。 */
function diagonalLimit(right: number): number {
  // 由上而下取樣下方 cut 的同一條三次貝茲曲線。
  let height = 0;
  for (let i = 1; i <= 100; i++) {
    const t = i / 100, u = 1 - t;
    if (0.52 * u ** 3 + 0.9 * u * u * t + 1.02 * u * t * t + 0.2 * t ** 3 < right) break;
    height = 0.96 * u * u * t + 1.8 * u * t * t + t ** 3;
  }
  return height;
}

function diagonalSplit(c: Ctx, m: Mapper, b: Box): ReactNode[] {
  const acc = m.tone('accent');
  const ink = m.tone('ink');
  const cut = `M${b.w * 0.52} 0L${b.w} 0L${b.w} ${b.h}L${b.w * 0.2} ${b.h}C${b.w * 0.34} ${b.h * 0.6},${b.w * 0.3} ${b.h * 0.32},${b.w * 0.52} 0Z`;
  const cloud = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${r * 1.4} ${-r * 0.6}a${r * 0.6} ${r * 0.6} 0 1 0 ${-r * 0.7} ${r * 0.9}`;
  return [
    svgBox(m, b, 'shadow', bookShadow(c, { x: 0, y: 0, w: b.w * 0.38, h: b.h }, ink, 0.18, 8, false, true), { el: 'deco:shadow', bleed: { l: true, t: true, b: true } }),
    svgBox(m, b, 'split', (
      <>
        <path d={cut} fill={acc} />
        {[[0.36, 0.42, 6], [0.3, 0.7, 4.5], [0.62, 0.9, 5]].map(([x, y, r], i) => <path key={i} d={cloud(b.w * x!, b.h * y!, r!)} fill="none" stroke={acc} strokeWidth={0.4} opacity={0.7} />)}
      </>
    ), { el: 'deco:panel', bleed: { r: true, t: true, b: true } }),
  ];
}

/** 字族（同 kit 的 FONT 寫法；不 import kit，免得版式檔與母版登記互相引用） */
const SERIF = "var(--cm-serif, 'Noto Serif TC', 'Noto Serif SC', serif)";
const KAI = "var(--cm-kai, 'LXGW WenKai TC', 'Noto Serif TC', 'Noto Serif SC', serif)";

/**
 * 直排書名字列：書名逐字擺成一欄（字多時兩欄，由右往左），字級依框自動算。
 * 每個字單獨定位，不靠瀏覽器的直排排版，換字型也不會疊字。用於淡色影字與小題簽。
 */
function titleColumn(c: Ctx, m: Mapper, b: Box, key: string, o: { tone: string; opacity: number; font: string; weight: number; el: string; maxPer?: number }): ReactNode {
  const chars = [...c.t.title.replace(/\s+/g, '')];
  if (!chars.length) return null;
  const per = Math.min(chars.length, o.maxPer ?? chars.length);
  const cols = Math.ceil(chars.length / per);
  const size = Math.min(b.w / cols, b.h / per);
  return svgBox(m, b, key, (
    <g fill={o.tone} opacity={o.opacity} fontFamily={o.font} fontWeight={o.weight} fontSize={size} textAnchor="middle" dominantBaseline="central">
      {chars.map((ch, i) => {
        const col = Math.floor(i / per);
        return <text key={i} x={b.w - size * (col + 0.5)} y={size * ((i % per) + 0.5)}>{ch}</text>;
      })}
    </g>
  ), { el: o.el, keep: 'xMaxYMin meet' });
}

/** 網點城影：一排高低不一的方塊（樓、闕、塔的剪影），塊內填網點，淡灰壓在巨字後面。 */
function dotSkyline(c: Ctx, m: Mapper, b: Box, tone: string): ReactNode {
  const id = `${c.uid}-isky`;
  let s = 17;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const blocks: ReactNode[] = [];
  let x = 0;
  while (x < b.w) {
    const w = 5 + rnd() * 12;
    const h = b.h * (0.25 + rnd() * 0.7);
    blocks.push(<rect key={x.toFixed(1)} x={x} y={b.h - h} width={w} height={h} />);
    if (rnd() > 0.7) blocks.push(<path key={'t' + x.toFixed(1)} d={`M${x + w / 2 - 1.2} ${b.h - h}L${x + w / 2} ${b.h - h - 6}L${x + w / 2 + 1.2} ${b.h - h}Z`} />);
    x += w + 0.8 + rnd() * 2;
  }
  return svgBox(m, b, 'sky', (
    <>
      <defs>
        <pattern id={id} width={1.6} height={1.6} patternUnits="userSpaceOnUse"><circle cx={0.8} cy={0.8} r={0.42} fill={tone} /></pattern>
        <clipPath id={id + 'c'}>{blocks}</clipPath>
      </defs>
      <rect width={b.w} height={b.h} fill={`url(#${id})`} clipPath={`url(#${id}c)`} />
      <g fill="none" stroke={tone} strokeWidth={0.3} opacity={0.8}>{blocks}</g>
    </>
  ), { el: 'deco:skyline', bleed: { l: true, r: true } });
}

/** 綢帶：一條寬帶由左上繞成 S 形流到右下，帶內細斜紋；帶緣一道細線。 */
function ribbon(c: Ctx, m: Mapper, b: Box, tone: string): ReactNode {
  const id = `${c.uid}-irib`;
  const { w, h } = b;
  const edge = (d: number) => `M${-4} ${h * 0.12 + d}C${w * 0.45} ${h * 0.02 + d},${w * 1.05} ${h * 0.2 + d},${w * 0.62} ${h * 0.42 + d}S${w * 0.05} ${h * 0.62 + d},${w * 0.4} ${h * 0.74 + d}S${w * 0.95} ${h * 0.8 + d},${w + 4} ${h * 0.68 + d}`;
  const top = edge(0);
  const bot = edge(20);
  const stripes: ReactNode[] = [];
  for (let k = -h; k < w + h; k += 2.2) stripes.push(<line key={k} x1={k} y1={0} x2={k + h} y2={h} />);
  return svgBox(m, b, 'ribbon', (
    <>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x={-10} y={-10} width={w + 20} height={h + 20}>
          <path d={top} fill="none" stroke="#fff" strokeWidth={20} strokeLinecap="butt" transform="translate(0 10)" />
        </mask>
      </defs>
      <g mask={`url(#${id})`}>
        <rect x={-10} y={-10} width={w + 20} height={h + 20} fill={tone} opacity={0.9} />
        <g stroke={m.tone('paper')} strokeWidth={0.35} opacity={0.35}>{stripes}</g>
      </g>
      <path d={top} fill="none" stroke={tone} strokeWidth={0.4} transform="translate(0 -2)" />
      <path d={bot} fill="none" stroke={tone} strokeWidth={0.4} transform="translate(0 2)" />
    </>
  ), { el: 'deco:ribbon', bleed: { l: true, r: true } });
}

/** 紙紋：細碎纖維點與短絲，暖紙底的肌理。 */
function paperGrain(m: Mapper, b: Box, tone: string, seed: number): ReactNode {
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const out: ReactNode[] = [];
  for (let i = 0; i < 520; i++) {
    const x = rnd() * b.w;
    const y = rnd() * b.h;
    if (rnd() > 0.82) out.push(<path key={i} d={`M${x} ${y}q${2 + rnd() * 3} ${(rnd() - 0.5) * 2} ${4 + rnd() * 5} ${(rnd() - 0.5) * 3}`} fill="none" stroke={tone} strokeWidth={0.12} />);
    else out.push(<circle key={i} cx={x} cy={y} r={0.12 + rnd() * 0.25} fill={tone} />);
  }
  return svgBox(m, b, 'grain', <g opacity={0.22}>{out}</g>, { el: 'deco:grain', bleed: { l: true, r: true, t: true, b: true } });
}

/** 雷紋圓：一個方折回旋的雷紋盤，外圍兩道圈線（青銅器紋樣的簡化，程式畫成）。 */
function thunderDisc(x: number, y: number, r: number, tone: string, key: string): ReactNode {
  const steps: string[] = [];
  const d = r * 0.72;
  let px = x - d;
  let py = y - d;
  steps.push(`M${px} ${py}`);
  const dirs: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  let len = d * 2;
  for (let i = 0; i < 9 && len > r * 0.08; i++) {
    const [dx, dy] = dirs[i % 4]!;
    px += dx * len;
    py += dy * len;
    steps.push(`L${px} ${py}`);
    if (i % 2 === 1) len -= r * 0.2;
  }
  return (
    <g key={key} fill="none" stroke={tone}>
      <circle cx={x} cy={y} r={r} strokeWidth={0.5} />
      <circle cx={x} cy={y} r={r * 0.9} strokeWidth={0.25} />
      <path d={steps.join('')} strokeWidth={0.45} strokeLinejoin="miter" />
    </g>
  );
}

/** 銘文帶：一條細雙線橫帶，帶內一列雷紋圓，兩端各一枚大的。 */
function bronzeBand(m: Mapper, b: Box, tone: string): ReactNode {
  const n = 5;
  const discs: ReactNode[] = [];
  for (let i = 0; i < n; i++) discs.push(thunderDisc(b.w * (0.12 + (i * 0.76) / (n - 1)), b.h / 2, i === 0 || i === n - 1 ? b.h * 0.42 : b.h * 0.3, tone, 'd' + i));
  return svgBox(m, b, 'bronze', (
    <g opacity={0.85}>
      <line x1={0} y1={0.6} x2={b.w} y2={0.6} stroke={tone} strokeWidth={0.5} />
      <line x1={0} y1={b.h - 0.6} x2={b.w} y2={b.h - 0.6} stroke={tone} strokeWidth={0.5} />
      {discs}
    </g>
  ), { el: 'deco:bronze', bleed: { l: true } });
}

/** 引文框：左右兩道直線夾住書稿已有引文，沒有引文時取提要。 */
function quoteRules(c: Ctx, m: Mapper, b: Box, tone: string): ReactNode {
  if (c.ty.bookShadow?.visible === false) return null;
  return svgBox(m, b, 'quote', (
    <>
      {c.ty.bookShadow?.rules !== false && <g opacity={(c.ty.bookShadow?.ruleOpacity ?? 100) / 100}>
      <line x1={0.3} y1={0} x2={0.3} y2={b.h} stroke={tone} strokeWidth={0.45} />
      <line x1={b.w - 0.3} y1={0} x2={b.w - 0.3} y2={b.h} stroke={tone} strokeWidth={0.45} />
      </g>}
      <g transform={`translate(3 0)`}>{bookShadow(c, { x: 0, y: 0, w: b.w - 6, h: b.h }, tone, 0.5, 5, true)}</g>
    </>
  ), { el: 'deco:quote' });
}

/* ───────── 版式 ───────── */

/**
 * I1–I3 經典色底：整面色底，毛筆大字書名直排在右上，副書名直排在旁；
 * 下半一片版畫山（刀痕細線），上半淡淡的書影格線。同一版式換三色就是一套。
 */
export const iJingdian: LayoutSpec = {
  id: 'i-jingdian', zh: '色底大字', note: '整面色底，毛筆大字直排書名，下半版畫山',
  glyph: { mode: 'cols', box: { x: 112, y: 18, w: 48, h: 132 }, scale: 1, maxLines: 2, min: 9, gap: 0.1, align: 'right', valign: 'top', tone: 'accent', fallback: { x: 76, y: 18, w: 84, h: 132 } },
  text: { box: { x: 94, y: 24, w: 16, h: 120 }, align: 'right', valign: 'top', dir: 'v', order: ['subtitle'], byline: { box: { x: 72, y: 24, w: 20, h: 120 }, align: 'right', valign: 'top', dir: 'v' } },
  mark: { box: { x: 18, y: 18, w: 7, h: 52 }, text: 'paper' },
  press: { x: 18, y: 230, w: 140, align: 'left', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'bakudai', titleWeight: 400, titleSize: 96, gapTitle: 4, gapSub: 6, subSize: 11, subTracking: 0.16, authorSize: 9.5, authorTracking: 0.3 },
  decor: (c, m) => [
    svgBox(m, { x: 30, y: 14, w: 40, h: 120 }, 'shadow', bookShadow(c, { x: 0, y: 0, w: 40, h: 120 }, m.tone('ink'), 0.18, 7), { el: 'deco:shadow' }),
    printHills(c, m, { x: 0, y: 150, w: 176, h: 100 }, 'iprint', m.tone('accent')),
  ],
  spineBand: 'accent',
};

/**
 * I4 雙璧：色底上中英兩個書名。英文書名與副書名橫排在左上，中文毛筆大字直排在右；
 * 下緣三重同色層山，整體只用一個色相，適合要外譯或國際發行的學術書。
 */
export const iShuangbi: LayoutSpec = {
  id: 'i-shuangbi', zh: '中英雙名', note: '色底中英雙書名，英文橫排、中文毛筆大字直排',
  glyph: { mode: 'cols', box: { x: 120, y: 26, w: 40, h: 128 }, scale: 1, maxLines: 2, min: 9, gap: 0.1, align: 'right', valign: 'top', fallback: { x: 92, y: 26, w: 68, h: 128 } },
  text: { box: { x: 18, y: 30, w: 92, h: 100 }, align: 'left', valign: 'top', order: ['pinyin', 'subtitle', 'authors'] },
  press: { x: 18, y: 232, w: 140, align: 'right', s: 5.5, pt: 7 },
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'masa', titleWeight: 400, titleSize: 84, pinyinUpper: false, pinyinSize: 22, pinyinTracking: 0, gapTitle: 4, gapSub: 6, subSize: 10, subTracking: 0.12, authorSize: 9.5, authorTracking: 0.2 },
  decor: (c, m) => layerHills(c, m, { x: 0, y: 176, w: 176, h: 74 }, m.tone('accent'), 41),
  spineBand: 'accent',
};

/**
 * I5 淡彩：淺紙底滿版淡彩山水，墨色大字書名直排居中偏右，一方小色印點在書名下；
 * 副書名直排在書名右側，作者直排在左上。
 */
export const iSujian: LayoutSpec = {
  id: 'i-sujian', zh: '淺底淡彩', note: '淺紙滿版淡彩山水，墨色大字直排，一方小色印',
  shapes: [{ kind: 'rect', box: { x: 103, y: 150, w: 9, h: 14 }, tone: 'accent' }],
  glyph: { mode: 'cols', box: { x: 92, y: 40, w: 32, h: 104 }, scale: 1, maxLines: 2, min: 9, gap: 0.12, align: 'center', valign: 'top', fallback: { x: 74, y: 40, w: 68, h: 104 } },
  text: { box: { x: 128, y: 34, w: 16, h: 110 }, align: 'right', valign: 'top', dir: 'v', order: ['subtitle'], byline: { box: { x: 30, y: 30, w: 18, h: 100 }, align: 'left', valign: 'top', dir: 'v' } },
  press: { x: 18, y: 232, w: 140, align: 'center', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'bakudai', titleWeight: 400, titleSize: 70, gapTitle: 4, gapSub: 6, subSize: 11, subTracking: 0.2, authorSize: 9.5, authorTracking: 0.3 },
  decor: (c, m) => paleScape(c, m, { x: 0, y: 0, w: 176, h: 250 }),
  spineBand: 'accent',
};

/**
 * I6 懸壺：斜切雙色。左上紙色鋪書影格線，右下一大片色底，書名毛筆大字反白直排在色底上，
 * 副書名直排在旁，斜邊附近幾圈雲紋細線。給中醫古方、醫史一類的書。
 */
export const iXuanhu: LayoutSpec = {
  id: 'i-xuanhu', zh: '斜切雙色', note: '書影紙色與色底斜切，色底上反白大字直排',
  // 書名、副書名、出版社都反白在色底上：這塊色底放在結構層，關掉插圖時仍在，字不會白字白底
  panels: [{ box: { x: 96, y: 90, w: 80, h: 160 }, tone: 'accent', bleed: { r: true, b: true } }],
  glyph: { mode: 'cols', box: { x: 128, y: 96, w: 34, h: 130 }, scale: 1, maxLines: 2, min: 9, gap: 0.1, align: 'right', valign: 'top', on: 'accent', tone: 'paper', fallback: { x: 100, y: 96, w: 62, h: 130 } },
  text: { box: { x: 106, y: 104, w: 18, h: 110 }, align: 'right', valign: 'top', dir: 'v', order: ['subtitle', 'authors'], on: 'accent' },
  press: { x: 96, y: 232, w: 64, align: 'right', on: 'accent', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'bakudai', titleWeight: 400, titleSize: 84, gapTitle: 4, gapSub: 6, subSize: 11, subTracking: 0.16, authorSize: 9.5, authorTracking: 0.3 },
  decor: (c, m) => diagonalSplit(c, m, { x: 0, y: 0, w: 176, h: 250 }),
  spineBand: 'accent',
};

/**
 * I7 直落：淺灰紙，毛筆巨字書名一欄從天頭直落到地腳，壓在一排網點城影上；
 * 英文書名、細線、副書名、作者橫排在左下，像城門邊的題名牌。
 */
export const iZhiluo: LayoutSpec = {
  id: 'i-zhiluo', zh: '巨字直落', note: '毛筆巨字一欄直落整高，網點城影，左下英文書名',
  glyph: { mode: 'cols', box: { x: 104, y: 12, w: 58, h: 226 }, scale: 1, maxLines: 2, min: 9, gap: 0.06, align: 'right', valign: 'top', tone: 'accent', fallback: { x: 84, y: 12, w: 78, h: 226 } },
  text: { box: { x: 18, y: 150, w: 70, h: 70 }, align: 'left', valign: 'bottom', order: ['pinyin', 'rule', 'subtitle', 'authors'] },
  press: { x: 18, y: 232, w: 70, align: 'left', s: 5.5, pt: 7 },
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'bakudai', titleWeight: 400, titleSize: 180, pinyinUpper: false, pinyinSize: 15, pinyinTracking: 0, gapTitle: 4, gapSub: 4, subSize: 10, subTracking: 0.12, authorSize: 9, authorTracking: 0.2 },
  decor: (c, m) => dotSkyline(c, m, { x: 0, y: 92, w: 176, h: 58 }, m.tone('mute')),
  spineBand: 'accent',
};

/**
 * I8 雲帶：白紙上一條寬綢帶由左上繞成 S 形流到右下；宋體書名與英文書名橫排在右下，
 * 左下直排一行小書名當題簽。版面乾淨，適合思想史、科技史一類的叢書。
 */
export const iYundai: LayoutSpec = {
  id: 'i-yundai', zh: '綢帶曲線', note: '白紙寬綢帶 S 形穿過版面，宋體書名與英文書名在右下',
  text: { box: { x: 62, y: 176, w: 98, h: 54 }, align: 'right', valign: 'bottom', order: ['title', 'subtitle', 'pinyin', 'rule', 'authors'], titleLines: 2 },
  press: { x: 18, y: 232, w: 60, align: 'left', s: 5.5, pt: 7 },
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 600, titleSize: 44, pinyinUpper: false, pinyinSize: 12, pinyinTracking: 0, gapTitle: 3, gapSub: 4, subSize: 10, subTracking: 0.1, authorSize: 9, authorTracking: 0.2 },
  decor: (c, m) => [
    ribbon(c, m, { x: 0, y: 46, w: 176, h: 120 }, m.tone('accent')),
    titleColumn(c, m, { x: 16, y: 150, w: 8, h: 70 }, 'slip', { tone: m.tone('ink'), opacity: 0.85, font: SERIF, weight: 500, el: 'deco:slip', maxPer: 12 }),
  ],
  spineBand: 'accent',
};

/**
 * I9 銘文：暖色紙紋底，整個書名放大成淡淡的影字鋪在左半；一條雷紋圓銘文帶橫過中段，
 * 楷體書名直排在右，英文書名橫排在下。給考古、器物、上古史的書。
 */
export const iMingwen: LayoutSpec = {
  id: 'i-mingwen', zh: '影字銘文', note: '暖紙紋底，書名淡影字鋪底，一條雷紋圓銘文帶',
  glyph: { mode: 'cols', box: { x: 120, y: 26, w: 40, h: 120 }, scale: 1, maxLines: 2, min: 9, gap: 0.1, align: 'right', valign: 'top', fallback: { x: 104, y: 26, w: 56, h: 120 } },
  text: { box: { x: 70, y: 186, w: 90, h: 40 }, align: 'right', valign: 'top', order: ['pinyin', 'subtitle', 'authors'] },
  press: { x: 18, y: 232, w: 60, align: 'left', s: 5.5, pt: 7 },
  spine: { font: 'kai' },
  type: { ...BASE, titleFont: 'kai', titleWeight: 600, titleSize: 72, pinyinUpper: false, pinyinSize: 16, pinyinTracking: 0, gapTitle: 4, gapSub: 4, subSize: 10, subTracking: 0.12, authorSize: 9, authorTracking: 0.2 },
  decor: (c, m) => [
    paperGrain(m, { x: 0, y: 0, w: 176, h: 250 }, m.tone('ink'), 5),
    titleColumn(c, m, { x: 10, y: 14, w: 92, h: 222 }, 'ghost', { tone: m.tone('mute'), opacity: 0.32, font: KAI, weight: 600, el: 'deco:ghost', maxPer: 4 }),
    bronzeBand(m, { x: 0, y: 156, w: 176, h: 20 }, m.tone('accent')),
  ],
  spineBand: 'accent',
};

/**
 * I10 素面：深色素底不加圖，強調色宋體大字書名直排在右上，副書名反白直排在旁；
 * 左上兩道直線夾一段直排引文位，作者橫排在左下壓一道短線。最省工的一款，適合斷代史、通論。
 */
export const iSumian: LayoutSpec = {
  id: 'i-sumian', zh: '深色素面', note: '深色素底，強調色宋體大字直排，左上引文框',
  glyph: { mode: 'cols', box: { x: 118, y: 18, w: 42, h: 150 }, scale: 1, maxLines: 2, min: 9, gap: 0.12, align: 'right', valign: 'top', tone: 'accent', fallback: { x: 96, y: 18, w: 64, h: 150 } },
  text: { box: { x: 100, y: 22, w: 14, h: 130 }, align: 'right', valign: 'top', dir: 'v', order: ['subtitle'], byline: { box: { x: 18, y: 196, w: 80, h: 24 }, align: 'left', valign: 'bottom' } },
  rules: [{ x1: 18, y1: 222, x2: 52, y2: 222, tone: 'ink', w: 0.35 }],
  press: { x: 96, y: 232, w: 64, align: 'right', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 700, titleSize: 90, gapTitle: 4, gapSub: 6, subSize: 11, subTracking: 0.2, authorSize: 9.5, authorTracking: 0.3 },
  decor: (c, m) => quoteRules(c, m, { x: 18, y: 20, w: 34, h: 76 }, m.tone('ink')),
  spineBand: 'accent',
};
