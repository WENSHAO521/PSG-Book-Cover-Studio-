import type { ReactNode } from 'react';
import type { Ctx } from '../../masters/types';
import type { Box, LayoutSpec, Mapper } from '../spec';
import { ridge } from './classic';

/**
 * J 典藏特裝：2026-12-13 使用者上傳一組歷史類特裝本的封面照片當參考，要求逐張做對應的新封面樣式，「一筆一復刻，但是略有不同」。
 * 每款對一張參考：取構圖、字的擺法與配色氣質，位置、色相與紋樣都另做一版，不是照片的複製。
 * 不用參考書的出版社名、社標、印章、題字與插圖：布紋、古地圖、刷痕、石刻線描、帆船、拓字、裂帛全部由程式畫成；
 * 書名、作者、出版社一律取書稿欄位。書脊、封底、勒口照共用底層（文衡版式＋自動書脊）。座標為 B5（176×250 mm）封面。
 */

const BASE = { titleTracking: 0, titleAccent2: false, pinyinUpper: true, pinyinSize: 6.5, pinyinTracking: 0.5 } as const;

/** 字族（同 kit 的寫法；不 import kit，免得版式檔與母版登記互相引用） */
const SERIF = "var(--cm-serif, 'Noto Serif TC', 'Noto Serif SC', serif)";
const MASA = "'QJ Xingshu', var(--cm-serif, 'Noto Serif TC', 'Noto Serif SC', serif)";
const MAOBI = "'QJ Maobi', var(--cm-serif, 'Noto Serif TC', 'Noto Serif SC', serif)";

/** 固定種子的亂數（同一本書每次畫出同一張圖）。 */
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

const f = (v: number) => v.toFixed(2);

/** 放一張 SVG 在展開面座標的方框裡（viewBox 用 B5 毫米，跟著開本伸縮）。 */
function svgBox(m: Mapper, b: Box, key: string, children: ReactNode, extra?: { el?: string; bleed?: Parameters<Mapper['box']>[1]; keep?: string }) {
  const r = m.box(b, extra?.bleed);
  return (
    <div key={key} className="cm-b cm-l-svg" data-el={extra?.el} style={{ left: r.x + 'mm', top: r.y + 'mm', width: r.w + 'mm', height: r.h + 'mm' }}>
      <svg viewBox={`0 0 ${b.w} ${b.h}`} preserveAspectRatio={extra?.keep ?? 'none'} width="100%" height="100%" style={{ display: 'block', overflow: 'visible' }}>{children}</svg>
    </div>
  );
}

const ALL = { l: true, r: true, t: true, b: true } as const;
const FULL: Box = { x: 0, y: 0, w: 176, h: 250 };

/* ───────── 程式畫的裝飾（不用任何外部圖檔） ───────── */

/** 布紋：經緯細線織成的格子，加一些粗細不勻的紗結（精裝布面的手感）。 */
function cloth(c: Ctx, m: Mapper, tone: string, opacity: number, seed: number): ReactNode {
  const id = `${c.uid}-jcl`;
  const r = rand(seed);
  const slubs: ReactNode[] = [];
  for (let i = 0; i < 260; i++) {
    const x = r() * FULL.w;
    const y = r() * FULL.h;
    const horiz = r() > 0.5;
    const len = 1.5 + r() * 5;
    slubs.push(<line key={i} x1={f(x)} y1={f(y)} x2={f(horiz ? x + len : x)} y2={f(horiz ? y : y + len)} strokeWidth={f(0.12 + r() * 0.18)} />);
  }
  return svgBox(m, FULL, 'cloth', (
    <>
      <defs>
        <pattern id={id} width={0.9} height={0.9} patternUnits="userSpaceOnUse">
          <path d="M0 0.45H0.9M0.45 0V0.9" stroke={tone} strokeWidth={0.12} />
        </pattern>
      </defs>
      <g opacity={opacity}>
        <rect x={-2} y={-2} width={FULL.w + 4} height={FULL.h + 4} fill={`url(#${id})`} />
        <g stroke={tone} opacity={0.7}>{slubs}</g>
      </g>
    </>
  ), { el: 'deco:cloth', bleed: ALL });
}

/**
 * 直排書名巨字：書名逐字排成一欄（字多時分欄，由右往左），字級依框自動算；每個字單獨定位。
 * rub：拓片感，在字裡撒上底色斑點與橫向裂痕（只落在字形內）。frame：每個字外加一道方框（印面）。
 */
function bigColumn(c: Ctx, m: Mapper, b: Box, key: string, o: { tone: string; opacity: number; font: string; weight: number; el: string; maxPer: number; side: 'left' | 'right'; rub?: string; frame?: boolean; seed?: number }): ReactNode {
  const chars = [...c.t.title.replace(/\s+/g, '')];
  if (!chars.length) return null;
  const per = Math.min(chars.length, o.maxPer);
  const cols = Math.ceil(chars.length / per);
  const size = Math.min(b.w / cols, b.h / per);
  const id = `${c.uid}-j${key}`;
  const fs = o.frame ? size * 0.74 : size;
  // 整組靠框的左緣或右緣（巨字貼著版面外側），欄由右往左
  const right = o.side === 'right' ? b.w : size * cols;
  const pos = chars.map((ch, i) => ({ ch, x: right - size * (Math.floor(i / per) + 0.5), y: size * ((i % per) + 0.5) }));
  const textAttrs = { fontFamily: o.font, fontWeight: o.weight, fontSize: f(fs), textAnchor: 'middle', dominantBaseline: 'central' } as const;
  // clipPath 裡不能放 <g>，字的屬性直接寫在每個 <text> 上
  const glyphs = pos.map((p, i) => <text key={i} x={f(p.x)} y={f(p.y)} {...textAttrs}>{p.ch}</text>);
  let rub: ReactNode = null;
  if (o.rub) {
    const r = rand(o.seed ?? 7);
    const dots: ReactNode[] = [];
    const w = size * cols;
    const h = size * per;
    for (let i = 0; i < 900; i++) dots.push(<circle key={i} cx={f(right - w + r() * w)} cy={f(r() * h)} r={f(0.15 + r() ** 3 * 1.6)} />);
    for (let i = 0; i < 26; i++) {
      const x = right - w + r() * w;
      const y = r() * h;
      dots.push(<path key={'k' + i} d={`M${f(x)} ${f(y)}l${f(3 + r() * 9)} ${f((r() - 0.5) * 2)}`} fill="none" stroke={o.rub} strokeWidth={f(0.25 + r() * 0.6)} strokeLinecap="round" />);
    }
    rub = (
      <>
        <defs><clipPath id={id}>{glyphs}</clipPath></defs>
        <g clipPath={`url(#${id})`} fill={o.rub}>{dots}</g>
      </>
    );
  }
  return svgBox(m, b, key, (
    <g opacity={o.opacity}>
      {o.frame && (
        <g fill="none" stroke={o.tone}>
          {pos.map((p, i) => <rect key={i} x={f(p.x - size * 0.46)} y={f(p.y - size * 0.46)} width={f(size * 0.92)} height={f(size * 0.92)} strokeWidth={f(size * 0.035)} />)}
        </g>
      )}
      <g fill={o.tone}>{glyphs}</g>
      {rub}
    </g>
  ), { el: o.el, keep: o.side === 'right' ? 'xMaxYMin meet' : 'xMinYMin meet' });
}

/** 古地圖：雙線河道、山形記號、雙框地名格（格裡只畫短線，不寫字）、虛線界線，滿版鋪底。 */
function oldMap(_c: Ctx, m: Mapper, line: string, box: string, seed: number): ReactNode {
  const r = rand(seed);
  const { w, h } = FULL;
  const parts: ReactNode[] = [];
  // 河道：從上往下蜿蜒，主河雙線、支流單線
  const river = (x0: number, amp: number, ph: number, k: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 40; i++) {
      const y = -4 + (i / 40) * (h + 8);
      pts.push(`${f(x0 + Math.sin(i * 0.35 + ph) * amp + Math.sin(i * 0.9 + ph * 2) * amp * 0.3)} ${f(y)}`);
    }
    return <path key={'rv' + k} d={'M' + pts.join('L')} fill="none" />;
  };
  parts.push(<g key="rivers" stroke={line} strokeWidth={0.9} opacity={0.55}>{[river(40, 14, 0.4, 0), river(128, 18, 2.1, 1)]}</g>);
  parts.push(<g key="rivers2" stroke={line} strokeWidth={0.9} opacity={0.55} transform="translate(2.2 0)">{[river(40, 14, 0.4, 0), river(128, 18, 2.1, 1)]}</g>);
  const tribs: ReactNode[] = [];
  for (let k = 0; k < 9; k++) {
    const x = r() * w;
    const y = r() * h;
    const dx = (r() - 0.5) * 50;
    const dy = 18 + r() * 30;
    tribs.push(<path key={k} d={`M${f(x)} ${f(y)}q${f(dx * 0.6)} ${f(dy * 0.3)} ${f(dx)} ${f(dy)}t${f(dx * 0.4)} ${f(dy * 0.6)}`} fill="none" />);
  }
  parts.push(<g key="tribs" stroke={line} strokeWidth={0.45} opacity={0.5}>{tribs}</g>);
  // 山形記號：三五成群的小「人」字山
  const hills: ReactNode[] = [];
  for (let g = 0; g < 14; g++) {
    const cx = r() * w;
    const cy = r() * h;
    const n = 3 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const x = cx + (r() - 0.5) * 16;
      const y = cy + (r() - 0.5) * 10;
      const s = 2.2 + r() * 2.2;
      hills.push(<path key={`${g}-${i}`} d={`M${f(x - s)} ${f(y + s * 0.7)}Q${f(x - s * 0.3)} ${f(y)} ${f(x)} ${f(y - s * 0.5)}Q${f(x + s * 0.3)} ${f(y)} ${f(x + s)} ${f(y + s * 0.7)}`} fill="none" />);
    }
  }
  parts.push(<g key="hills" stroke={line} strokeWidth={0.4} opacity={0.6}>{hills}</g>);
  // 地名格：雙框，格裡兩三道短直線代表字跡
  const cells: ReactNode[] = [];
  for (let i = 0; i < 22; i++) {
    const x = r() * (w - 10);
    const y = r() * (h - 14);
    const vert = r() > 0.35;
    const bw = vert ? 4.6 : 9 + r() * 6;
    const bh = vert ? 9 + r() * 6 : 4.6;
    const ticks: ReactNode[] = [];
    const nt = 2 + Math.floor(r() * 2);
    for (let t = 0; t < nt; t++) {
      ticks.push(vert
        ? <line key={t} x1={f(x + bw / 2 - 1)} y1={f(y + 1.6 + (t * (bh - 3.2)) / nt)} x2={f(x + bw / 2 + 1)} y2={f(y + 1.6 + (t * (bh - 3.2)) / nt + 1.4)} />
        : <line key={t} x1={f(x + 1.6 + (t * (bw - 3.2)) / nt)} y1={f(y + bh / 2 - 1)} x2={f(x + 1.6 + (t * (bw - 3.2)) / nt + 1.4)} y2={f(y + bh / 2 + 1)} />);
    }
    cells.push(
      <g key={i}>
        <rect x={f(x)} y={f(y)} width={f(bw)} height={f(bh)} fill="none" strokeWidth={0.5} />
        <rect x={f(x + 0.8)} y={f(y + 0.8)} width={f(bw - 1.6)} height={f(bh - 1.6)} fill="none" strokeWidth={0.2} />
        <g strokeWidth={0.35}>{ticks}</g>
      </g>,
    );
  }
  parts.push(<g key="cells" stroke={box} opacity={0.75}>{cells}</g>);
  // 界線：一道虛線斜過
  parts.push(<path key="border" d={`M-4 ${f(h * 0.3)}C${f(w * 0.3)} ${f(h * 0.18)},${f(w * 0.55)} ${f(h * 0.62)},${f(w + 4)} ${f(h * 0.5)}`} fill="none" stroke={line} strokeWidth={0.5} strokeDasharray="2.4 1.6" opacity={0.6} />);
  return svgBox(m, FULL, 'map', <>{parts}</>, { el: 'deco:map', bleed: ALL });
}

/** 刷痕：滿版長短不一的乾筆橫刷，顏色比底色淺一階，透明度深淺交錯。 */
function dryBrush(m: Mapper, tone: string, seed: number): ReactNode {
  const r = rand(seed);
  const strokes: ReactNode[] = [];
  for (let i = 0; i < 90; i++) {
    const y = r() * FULL.h;
    const x = -10 + r() * 120;
    const len = 40 + r() * 140;
    const sw = 0.4 + r() ** 2 * 5;
    const bend = (r() - 0.5) * 6;
    strokes.push(<path key={i} d={`M${f(x)} ${f(y)}q${f(len / 2)} ${f(bend)} ${f(len)} ${f(bend * 0.4)}`} fill="none" strokeWidth={f(sw)} strokeLinecap="round" opacity={f(0.12 + r() * 0.3)} />);
  }
  return svgBox(m, FULL, 'brush', <g stroke={tone}>{strokes}</g>, { el: 'deco:brush', bleed: ALL });
}

/** 石刻線描：一塊不規則巨石的輪廓與裂紋，石面上幾行短刻痕（代表銘文，不寫真字），石腳幾道地平線。 */
function stoneOutline(m: Mapper, b: Box, tone: string, seed: number): ReactNode {
  const r = rand(seed);
  const { w, h } = b;
  const cx = w * 0.5;
  const cy = h * 0.52;
  const pts: string[] = [];
  const N = 22;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const k = 0.82 + r() * 0.22;
    pts.push(`${f(cx + Math.cos(a) * w * 0.4 * k)} ${f(cy + Math.sin(a) * h * 0.42 * k)}`);
  }
  const rock = 'M' + pts.join('L') + 'Z';
  const cracks: ReactNode[] = [];
  for (let i = 0; i < 7; i++) {
    let x = cx + (r() - 0.5) * w * 0.6;
    let y = cy + (r() - 0.5) * h * 0.6;
    const d = [`M${f(x)} ${f(y)}`];
    for (let k = 0; k < 4; k++) {
      x += (r() - 0.5) * 14;
      y += 3 + r() * 7;
      d.push(`L${f(x)} ${f(y)}`);
    }
    cracks.push(<path key={i} d={d.join('')} fill="none" />);
  }
  const ins: ReactNode[] = [];
  const colW = 4.2;
  const x0 = cx + colW * 3;
  for (let col = 0; col < 7; col++) {
    const x = x0 - col * colW;
    const n = 5 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const y = cy - h * 0.22 + i * 4.2;
      ins.push(<path key={`${col}-${i}`} d={`M${f(x - 1.1)} ${f(y)}h${f(2.2)}M${f(x)} ${f(y - 1)}v${f(1.6 + r() * 1.2)}${r() > 0.5 ? `M${f(x - 1)} ${f(y + 1.4)}l${f(2)} ${f(0.6)}` : ''}`} fill="none" />);
    }
  }
  const ground: ReactNode[] = [];
  for (let k = 0; k < 3; k++) ground.push(<path key={k} d={ridge(w, h, h * (0.92 + k * 0.03), [[w * 0.2, 2, w * 0.1], [w * 0.75, 3, w * 0.12]], 31 + k, false)} fill="none" />);
  return svgBox(m, b, 'stone', (
    <g stroke={tone} fill="none">
      <path d={rock} strokeWidth={0.6} strokeLinejoin="round" />
      <path d={rock} strokeWidth={0.25} transform={`translate(${f(cx * 0.04)} ${f(cy * 0.05)}) scale(0.96)`} />
      <g strokeWidth={0.3}>{cracks}</g>
      <g strokeWidth={0.35} opacity={0.85}>{ins}</g>
      <g strokeWidth={0.3}>{ground}</g>
    </g>
  ), { el: 'deco:stone', bleed: { l: true, r: true } });
}

/** 淡線山水：滿版細線水波，幾重山脊與兩三座樓閣屋頂的輪廓，顏色只比底色淺一點。 */
function lineScape(m: Mapper, tone: string, seed: number): ReactNode {
  const { w, h } = FULL;
  const parts: ReactNode[] = [];
  for (let y = 6; y < h; y += 3.2) {
    const ph = y * 0.37;
    const pts: string[] = [];
    for (let x = -4; x <= w + 4; x += 4) pts.push(`${f(x)} ${f(y + Math.sin(x * 0.18 + ph) * 0.7)}`);
    parts.push(<path key={'w' + y} d={'M' + pts.join('L')} strokeWidth={0.18} />);
  }
  for (let k = 0; k < 4; k++) parts.push(<path key={'r' + k} d={ridge(w, h, h * (0.3 + k * 0.17), [[w * (0.2 + k * 0.17), 18 - k * 2, 16], [w * (0.7 - k * 0.1), 12, 12]], seed + k, false)} strokeWidth={0.4} />);
  const roof = (x: number, y: number, s: number, k: string) => (
    <g key={k}>
      <path d={`M${f(x - s)} ${f(y)}Q${f(x - s * 0.4)} ${f(y - s * 0.15)} ${f(x)} ${f(y - s * 0.45)}Q${f(x + s * 0.4)} ${f(y - s * 0.15)} ${f(x + s)} ${f(y)}`} strokeWidth={0.45} />
      <path d={`M${f(x - s * 0.7)} ${f(y)}v${f(s * 0.5)}M${f(x + s * 0.7)} ${f(y)}v${f(s * 0.5)}M${f(x - s * 0.85)} ${f(y + s * 0.5)}h${f(s * 1.7)}`} strokeWidth={0.35} />
    </g>
  );
  parts.push(roof(w * 0.22, h * 0.24, 10, 'p1'), roof(w * 0.62, h * 0.46, 7, 'p2'), roof(w * 0.36, h * 0.62, 8, 'p3'));
  return svgBox(m, FULL, 'scape', <g stroke={tone} fill="none">{parts}</g>, { el: 'deco:landscape', bleed: ALL });
}

/** 帆船：三艘帆船的線描（船身、桅杆、帶橫骨的硬帆），底下幾道浪紋。 */
function junks(m: Mapper, b: Box, tone: string): ReactNode {
  const { w, h } = b;
  const ship = (x: number, y: number, s: number, k: string) => {
    const hull = `M${f(x - s)} ${f(y - s * 0.12)}Q${f(x)} ${f(y + s * 0.32)} ${f(x + s * 1.05)} ${f(y - s * 0.22)}L${f(x + s * 0.8)} ${f(y - s * 0.05)}L${f(x - s * 0.8)} ${f(y - s * 0.02)}Z`;
    const sail = (mx: number, top: number, sw: number, sk: string) => {
      const ribs: ReactNode[] = [];
      for (let i = 1; i < 6; i++) ribs.push(<line key={i} x1={f(mx - sw * 0.5)} y1={f(top + (i * (y - s * 0.12 - top)) / 6)} x2={f(mx + sw * 0.5)} y2={f(top + (i * (y - s * 0.12 - top)) / 6 - 0.4)} />);
      return (
        <g key={sk}>
          <line x1={f(mx)} y1={f(top - s * 0.08)} x2={f(mx)} y2={f(y)} strokeWidth={0.4} />
          <path d={`M${f(mx - sw * 0.5)} ${f(top)}L${f(mx + sw * 0.5)} ${f(top - 0.6)}L${f(mx + sw * 0.55)} ${f(y - s * 0.12)}L${f(mx - sw * 0.55)} ${f(y - s * 0.12)}Z`} strokeWidth={0.45} />
          <g strokeWidth={0.22}>{ribs}</g>
        </g>
      );
    };
    return (
      <g key={k}>
        <path d={hull} strokeWidth={0.55} />
        {sail(x - s * 0.35, y - s * 0.95, s * 0.5, 'a')}
        {sail(x + s * 0.3, y - s * 1.2, s * 0.6, 'b')}
      </g>
    );
  };
  const waves: ReactNode[] = [];
  for (let k = 0; k < 4; k++) {
    const y = h * 0.8 + k * 3;
    const pts: string[] = [];
    for (let x = 0; x <= w; x += 3) pts.push(`${f(x)} ${f(y + Math.sin(x * 0.5 + k) * 0.8)}`);
    waves.push(<path key={k} d={'M' + pts.join('L')} strokeWidth={0.25} />);
  }
  return svgBox(m, b, 'ships', (
    <g stroke={tone} fill="none">
      {ship(w * 0.24, h * 0.78, 14, 's1')}
      {ship(w * 0.58, h * 0.7, 19, 's2')}
      {ship(w * 0.86, h * 0.8, 10, 's3')}
      {waves}
    </g>
  ), { el: 'deco:ships' });
}

/**
 * 裂帛：一道斜過版面的撕裂口，口內露出底下一層深色紙，紙上有界行與淡墨山影；
 * 撕口兩緣一道淺色紙纖維。
 */
function tornReveal(c: Ctx, m: Mapper, b: Box, under: string, fiber: string, seed: number): ReactNode {
  const r = rand(seed);
  const { w, h } = b;
  const edge = (ya: number, yb: number) => {
    const pts: [number, number][] = [];
    const n = 46;
    for (let i = 0; i <= n; i++) {
      const x = -4 + (i / n) * (w + 8);
      pts.push([x, ya + ((yb - ya) * i) / n + (r() - 0.5) * 5 + (i % 3 === 0 ? (r() - 0.5) * 4 : 0)]);
    }
    return pts;
  };
  const top = edge(h * 0.18, h * 0.42);
  const bot = edge(h * 0.6, h * 0.88);
  const line = (p: [number, number][]) => 'M' + p.map(([x, y]) => `${f(x)} ${f(y)}`).join('L');
  const area = line(top) + 'L' + [...bot].reverse().map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
  const id = `${c.uid}-jtorn`;
  const cols: ReactNode[] = [];
  for (let x = 6; x < w; x += 9) cols.push(<line key={x} x1={x} y1={0} x2={x} y2={h} />);
  return svgBox(m, b, 'torn', (
    <>
      <defs><clipPath id={id}><path d={area} /></clipPath></defs>
      <path d={area} fill={under} />
      <g clipPath={`url(#${id})`}>
        <g stroke={fiber} strokeWidth={0.2} opacity={0.22}>{cols}</g>
        <path d={ridge(w, h, h * 0.78, [[w * 0.3, h * 0.3, w * 0.14], [w * 0.7, h * 0.22, w * 0.12]], seed, true)} fill={fiber} opacity={0.08} />
        <path d={ridge(w, h, h * 0.86, [[w * 0.12, h * 0.18, w * 0.1], [w * 0.55, h * 0.26, w * 0.16]], seed + 1, true)} fill={fiber} opacity={0.1} />
      </g>
      <g fill="none" stroke={fiber} strokeLinejoin="round">
        <path d={line(top)} strokeWidth={0.9} opacity={0.55} />
        <path d={line(bot)} strokeWidth={0.9} opacity={0.55} />
        <path d={line(top)} strokeWidth={0.25} opacity={0.4} transform="translate(0 -1.2)" />
        <path d={line(bot)} strokeWidth={0.25} opacity={0.4} transform="translate(0 1.2)" />
      </g>
    </>
  ), { el: 'deco:torn', bleed: { l: true, r: true } });
}

/* ───────── 版式 ───────── */

/**
 * J1 青布影字（人物傳記）：青藍布面，左上一條深色書系條，宋體書名橫排在左側中段，
 * 書名放大成淡淡的行書影字直排鋪在右半（白字低透明度，換底色時跟著變成淺一階的同色），出版社在左下。
 */
export const jYingzi: LayoutSpec = {
  id: 'j-yingzi', zh: '布面影字', note: '青藍布面，宋體書名橫排在左，行書影字直排鋪右半',
  ownWatermark: true,
  mark: { box: { x: 18, y: 18, w: 64, h: 7 }, text: 'paper' },
  text: { box: { x: 18, y: 96, w: 80, h: 112 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'rule', 'authors'], titleLines: 3 },
  press: { x: 18, y: 230, w: 80, align: 'left', s: 5.5, pt: 7 },
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 700, titleSize: 44, gapTitle: 4, gapSub: 5, subSize: 11, subTracking: 0.12, authorSize: 10, authorTracking: 0.3 },
  decor: (c, m) => [
    cloth(c, m, m.tone('ink'), 0.12, 3),
    bigColumn(c, m, { x: 102, y: 16, w: 60, h: 218 }, 'ghost', { tone: '#ffffff', opacity: 0.26, font: MASA, weight: 400, el: 'deco:ghost', maxPer: 4, side: 'right' }),
  ],
  spineBand: 'accent',
};

/**
 * J2 輿圖題字（歷史地理）：亮綠紙面滿版程式畫的古地圖（河道、山形、地名格），
 * 金黃毛筆大字書名直排居中偏左，副書名小字直排在左，作者直排在右下，左上一方朱色小印。
 */
export const jYutu: LayoutSpec = {
  id: 'j-yutu', zh: '輿圖題字', note: '綠底滿版古地圖，金黃毛筆大字直排，左上一方小印',
  ownWatermark: true,
  shapes: [{ kind: 'rect', box: { x: 18, y: 18, w: 9, h: 9 }, tone: '#b8322a' }],
  glyph: { mode: 'cols', box: { x: 58, y: 34, w: 56, h: 156 }, scale: 1, maxLines: 2, min: 9, gap: 0.1, align: 'center', valign: 'top', tone: 'accent', fallback: { x: 44, y: 34, w: 80, h: 156 } },
  text: { box: { x: 36, y: 40, w: 14, h: 100 }, align: 'right', valign: 'top', dir: 'v', order: ['subtitle'], byline: { box: { x: 128, y: 100, w: 30, h: 110 }, align: 'right', valign: 'top', dir: 'v' } },
  press: { x: 18, y: 232, w: 100, align: 'left', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'bakudai', titleWeight: 400, titleSize: 118, gapTitle: 4, gapSub: 6, subSize: 11, subTracking: 0.2, authorSize: 10, authorTracking: 0.3 },
  decor: (c, m) => oldMap(c, m, m.tone('mute'), '#d9782f', 11),
  spineBand: 'mute',
};

/**
 * J3 石刻金線（考古、邊疆）：深藍紙面滿版淺藍乾筆刷痕，下半一塊金線描的巨石，石面幾行刻痕；
 * 金色毛筆書名橫排在上方，副書名一行小字壓在書名上，作者直排在右緣一道金線旁。
 */
export const jShike: LayoutSpec = {
  id: 'j-shike', zh: '石刻金線', note: '深藍刷痕底，金線巨石，金色毛筆書名橫排在上',
  ownWatermark: true,
  glyph: { mode: 'rows', box: { x: 30, y: 42, w: 110, h: 72 }, scale: 1, maxLines: 2, min: 9, gap: 0.08, align: 'center', valign: 'top', tone: 'accent' },
  text: { box: { x: 30, y: 28, w: 110, h: 12 }, align: 'center', valign: 'top', order: ['subtitle'], byline: { box: { x: 150, y: 42, w: 12, h: 96 }, align: 'right', valign: 'top', dir: 'v' } },
  rules: [{ x1: 146, y1: 42, x2: 146, y2: 138, tone: 'accent', w: 0.3 }],
  press: { x: 18, y: 232, w: 140, align: 'center', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'bakudai', titleWeight: 400, titleSize: 100, gapTitle: 4, gapSub: 4, subSize: 12, subTracking: 0.3, authorSize: 10, authorTracking: 0.3 },
  decor: (_c, m) => [
    dryBrush(m, m.tone('mute'), 23),
    stoneOutline(m, { x: 10, y: 132, w: 156, h: 94 }, m.tone('accent'), 5),
  ],
  spineBand: 'accent',
};

/**
 * J4 海帆變局（斷代史）：寶藍紙面滿版淡線山水（水波、山脊、樓閣屋頂），
 * 金色書名兩欄直排在右、第二欄往下錯一格，作者與副書名直排在左隔一道金線，下方一列金線帆船。
 */
export const jBianju: LayoutSpec = {
  id: 'j-bianju', zh: '海帆變局', note: '寶藍淡線山水，金色書名錯落兩欄直排，下方金線帆船',
  ownWatermark: true,
  glyph: { mode: 'cols', box: { x: 98, y: 22, w: 62, h: 140 }, scale: 1, maxLines: 2, minLines: 2, stagger: 1, min: 9, gap: 0.08, align: 'right', valign: 'top', tone: 'accent', fallback: { x: 70, y: 22, w: 90, h: 140 } },
  text: { box: { x: 40, y: 28, w: 12, h: 100 }, align: 'left', valign: 'top', dir: 'v', order: ['subtitle'], byline: { box: { x: 18, y: 28, w: 14, h: 112 }, align: 'left', valign: 'top', dir: 'v' } },
  rules: [{ x1: 36, y1: 28, x2: 36, y2: 140, tone: 'accent', w: 0.3 }],
  press: { x: 18, y: 232, w: 140, align: 'center', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'iming', titleWeight: 400, titleSize: 96, gapTitle: 4, gapSub: 6, subSize: 11, subTracking: 0.2, authorSize: 10, authorTracking: 0.3 },
  decor: (_c, m) => [
    lineScape(m, m.tone('mute'), 51),
    junks(m, { x: 28, y: 166, w: 120, h: 54 }, m.tone('accent')),
  ],
  spineBand: 'accent',
};

/**
 * J5 拓字巨書（帝王傳記）：橘紅布面，書名放大成反白拓片巨字直排佔滿左半，字裡有剝落斑點；
 * 小宋體書名、副書名、作者橫排在右上，出版社在右下。
 */
export const jTazi: LayoutSpec = {
  id: 'j-tazi', zh: '拓字巨書', note: '橘紅布面，反白拓片巨字直排佔左半，小書名在右上',
  ownWatermark: true,
  text: { box: { x: 94, y: 26, w: 66, h: 112 }, align: 'right', valign: 'top', order: ['title', 'subtitle', 'authors'], titleLines: 3 },
  press: { x: 94, y: 232, w: 66, align: 'right', s: 5.5, pt: 7 },
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 700, titleSize: 28, gapTitle: 3, gapSub: 4, subSize: 10, subTracking: 0.1, authorSize: 9.5, authorTracking: 0.2 },
  decor: (c, m) => [
    cloth(c, m, m.tone('ink'), 0.1, 7),
    bigColumn(c, m, { x: 12, y: 14, w: 74, h: 222 }, 'rubbing', { tone: '#fffaf2', opacity: 0.96, font: MAOBI, weight: 400, el: 'deco:rubbing', maxPer: 4, side: 'left', rub: m.tone('paper'), seed: 13 }),
  ],
  spineBand: 'accent',
};

/**
 * J6 裂帛分題（亂世史）：朱紅紙面一道斜撕口，口內露出深紅底紙的界行與山影；
 * 反白毛筆書名一分為二，前半在左上、後半在右下，副書名金色直排在中間，作者橫排在左下。
 */
export const jLiebo: LayoutSpec = {
  id: 'j-liebo', zh: '裂帛分題', note: '朱紅紙斜撕口露出深紅底紙，反白毛筆書名左上右下分題',
  ownWatermark: true,
  glyph: { mode: 'split', box: { x: 20, y: 22, w: 136, h: 178 }, dir: 'v', scale: 1, min: 9, fallback: { x: 104, y: 22, w: 56, h: 178 } },
  text: { box: { x: 82, y: 40, w: 14, h: 110 }, align: 'center', valign: 'top', dir: 'v', order: ['subtitle'], byline: { box: { x: 18, y: 204, w: 84, h: 20 }, align: 'left', valign: 'bottom' } },
  press: { x: 96, y: 232, w: 64, align: 'right', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'bakudai', titleWeight: 400, titleSize: 130, gapTitle: 4, gapSub: 6, subSize: 12, subTracking: 0.24, authorSize: 10, authorTracking: 0.3 },
  decor: (c, m) => tornReveal(c, m, { x: 0, y: 40, w: 176, h: 170 }, m.tone('mute'), m.tone('ink'), 19),
  spineBand: 'mute',
};

/**
 * J7 篆印巨字（人物傳記）：赭黃布面，書名逐字放進方框成白色印面巨字，直排佔滿右半，字裡有剝落斑點；
 * 小宋體書名、副書名、作者橫排在左上，出版社在左下。與 J5 左右對調，一套兩本並排時對稱。
 */
export const jZhuanyin: LayoutSpec = {
  id: 'j-zhuanyin', zh: '印框巨字', note: '赭黃布面，方框白色巨字直排佔右半，小書名在左上',
  ownWatermark: true,
  text: { box: { x: 16, y: 26, w: 66, h: 112 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'authors'], titleLines: 3 },
  press: { x: 16, y: 232, w: 66, align: 'left', s: 5.5, pt: 7 },
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 700, titleSize: 28, gapTitle: 3, gapSub: 4, subSize: 10, subTracking: 0.1, authorSize: 9.5, authorTracking: 0.2 },
  decor: (c, m) => [
    cloth(c, m, m.tone('ink'), 0.1, 17),
    bigColumn(c, m, { x: 90, y: 14, w: 74, h: 222 }, 'stamp', { tone: '#fffaf2', opacity: 0.96, font: SERIF, weight: 900, el: 'deco:stamp', maxPer: 4, side: 'right', rub: m.tone('paper'), frame: true, seed: 29 }),
  ],
  spineBand: 'accent',
};
