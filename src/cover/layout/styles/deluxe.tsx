import type { CSSProperties, ReactNode } from 'react';
import type { Ctx } from '../../masters/types';
import type { Box, LayoutSpec, Mapper } from '../spec';
import { ridge } from './classic';

/**
 * J 典藏特裝：2026-12-13 使用者上傳一組歷史類特裝本的封面照片當參考，要求逐張做對應的新封面樣式，「一筆一復刻，但是略有不同」。
 * 每款對一張參考：取構圖、字的擺法與配色氣質，位置、色相與紋樣都另做一版，不是照片的複製。
 * 不用參考書的出版社名、社標、印章、題字與插圖：布紋、古地圖、刷痕、石刻線描、帆船、拓字、裂帛全部由程式畫成；
 * 參考書上放畫的位置，改放一張大都會博物館公有領域（CC0）館藏古畫（母版 art，關掉圖層時只剩線描）；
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

/**
 * 放一張 SVG 在展開面座標的方框裡（viewBox 用 B5 毫米，跟著開本伸縮）。帶 el 的裝飾透過 m.Deco 接上專業編輯：隱藏、透明度與位移都照使用者的設定；
 * hide 為母版預設隱藏（例如海帆變局下方可換的城樓、駝隊、亭台），使用者可在專業編輯打開。
 */
function svgBox(m: Mapper, b: Box, key: string, children: ReactNode, extra?: { el?: string; bleed?: Parameters<Mapper['box']>[1]; keep?: string; hide?: boolean; view?: { w: number; h: number } }) {
  const r = m.box(b, extra?.bleed);
  const style: CSSProperties = { left: r.x + 'mm', top: r.y + 'mm', width: r.w + 'mm', height: r.h + 'mm' };
  const vb = extra?.view ?? b;
  const svg = <svg viewBox={`0 0 ${vb.w} ${vb.h}`} preserveAspectRatio={extra?.keep ?? 'none'} width="100%" height="100%" style={{ display: 'block', overflow: 'visible' }}>{children}</svg>;
  const D = m.Deco;
  if (D) return <D key={key} el={extra?.el} hide={extra?.hide} className="cm-b cm-l-svg" style={style}>{svg}</D>;
  const hide = !!extra?.hide;
  return (
    <div key={key} className="cm-b cm-l-svg" data-el={extra?.el} data-hidden={hide ? '' : undefined} data-default-hidden={hide ? '' : undefined}
      style={hide ? { ...style, visibility: 'hidden' } : style}>{svg}</div>
  );
}

/** 設色線描的兩個填色：深色（船身、屋頂）與淺色（帆、牆面）。 */
type Fill = { hull: string; sail: string };

/** 海帆變局下方圖案的繪圖座標（寬 136、高 70）；放進較窄的框時等比縮小、靠右下，不變形。 */
const MOTIF = { w: 136, h: 70 } as const;
const MOTIF_FIT = { view: MOTIF, keep: 'xMaxYMax meet' };

const ALL = { l: true, r: true, t: true, b: true } as const;
const FULL: Box = { x: 0, y: 0, w: 176, h: 250 };

/* ───────── 程式畫的裝飾（線描與紋樣，不用外部圖檔；古畫走母版的 art 圖層） ───────── */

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

/** 古地圖地名（歷代常見州郡縣名，兩字一組，只當紋樣用，不對應真實位置）。 */
const PLACES = '長安洛陽汴梁臨安金陵成都襄陽江陵幽州涼州太原揚州蘇州錢塘番禺會稽豫章長沙漢中南陽許昌鄴城晉陽雲中敦煌酒泉張掖武威隴西天水巴郡蜀郡南海遼東邯鄲臨淄彭城下邳壽春合肥九江廬江丹陽吳郡吳興句章鄱陽宜春零陵桂陽武陵黔中滇池永昌牂牁朔方上郡北地安定扶風馮翊弘農河內河東上黨代郡漁陽右平遼西樂浪濟南東萊琅琊東海泰山魯國梁國陳留潁川汝南沛郡廣陵九真日南';
const NAMES = Array.from({ length: PLACES.length / 2 }, (_, i) => PLACES.slice(i * 2, i * 2 + 2));
/** 《千字文》開頭幾句（公有領域），裂帛底紙的淡墨字行與石刻的刻字用。 */
const QIANZI = '天地玄黃宇宙洪荒日月盈昃辰宿列張寒來暑往秋收冬藏閏餘成歲律呂調陽雲騰致雨露結為霜金生麗水玉出崑岡劍號巨闕珠稱夜光果珍李柰菜重芥薑海鹹河淡鱗潛羽翔';

/**
 * 古地圖：滿版密排的輿圖。兩道寬河（雙線河道，中間淺一階）、多條支流，
 * 八十來個直排小地名（部分加方框、部分用橙色），方城、山形、等高線與兩道虛線界。
 */
function oldMap(_c: Ctx, m: Mapper, o: { line: string; band: string; label: string; hot: string; seed: number }): ReactNode {
  const r = rand(o.seed);
  const { w, h } = FULL;
  const parts: ReactNode[] = [];
  const curve = (pts: [number, number][]) => {
    const [sx, sy] = pts[0]!;
    let d = `M${f(sx)} ${f(sy)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [x, y] = pts[i]!;
      const [nx, ny] = pts[i + 1]!;
      d += `Q${f(x)} ${f(y)} ${f((x + nx) / 2)} ${f((y + ny) / 2)}`;
    }
    const [lx, ly] = pts[pts.length - 1]!;
    return d + `L${f(lx)} ${f(ly)}`;
  };
  // 寬河：先畫一道寬橙線，再蓋一道略窄的淺色，成雙線河道
  const rivers = [
    curve([[-6, 40], [24, 28], [52, 34], [84, 20], [118, 26], [150, 12], [184, 18]]),
    curve([[184, 96], [150, 104], [128, 124], [138, 150], [112, 172], [84, 168], [58, 196], [30, 204], [-6, 230]]),
  ];
  for (const [i, d] of rivers.entries()) {
    parts.push(<path key={'rb' + i} d={d} fill="none" stroke={o.hot} strokeWidth={5.6} strokeLinecap="round" opacity={0.9} />);
    parts.push(<path key={'rf' + i} d={d} fill="none" stroke={o.band} strokeWidth={4.6} strokeLinecap="round" />);
    parts.push(<path key={'rc' + i} d={d} fill="none" stroke={o.hot} strokeWidth={0.18} strokeDasharray="1.4 1.1" opacity={0.6} />);
  }
  const tribs: ReactNode[] = [];
  for (let k = 0; k < 16; k++) {
    let x = r() * w;
    let y = r() * h;
    const pts: [number, number][] = [[x, y]];
    for (let i = 0; i < 4; i++) {
      x += (r() - 0.5) * 30;
      y += 8 + r() * 14;
      pts.push([x, y]);
    }
    tribs.push(<path key={k} d={curve(pts)} fill="none" />);
  }
  parts.push(<g key="tribs" stroke={o.hot} strokeWidth={0.4} opacity={0.75}>{tribs}</g>);
  // 等高線與山形
  const hills: ReactNode[] = [];
  for (let g = 0; g < 22; g++) {
    const cx = r() * w;
    const cy = r() * h;
    const n = 3 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const x = cx + (r() - 0.5) * 14;
      const y = cy + (r() - 0.5) * 8;
      const s = 1.8 + r() * 1.8;
      hills.push(<path key={`${g}-${i}`} d={`M${f(x - s)} ${f(y + s * 0.6)}Q${f(x - s * 0.3)} ${f(y)} ${f(x)} ${f(y - s * 0.5)}Q${f(x + s * 0.3)} ${f(y)} ${f(x + s)} ${f(y + s * 0.6)}`} fill="none" />);
    }
  }
  parts.push(<g key="hills" stroke={o.line} strokeWidth={0.35} opacity={0.8}>{hills}</g>);
  // 界線：兩道橙色虛線
  parts.push(<path key="b1" d={curve([[-6, 120], [40, 98], [76, 118], [120, 84], [184, 70]])} fill="none" stroke={o.hot} strokeWidth={0.45} strokeDasharray="2.2 1.2" opacity={0.85} />);
  parts.push(<path key="b2" d={curve([[30, -6], [44, 60], [22, 120], [40, 180], [24, 256]])} fill="none" stroke={o.hot} strokeWidth={0.45} strokeDasharray="0.6 1" opacity={0.85} />);
  // 方城
  const towns: ReactNode[] = [];
  for (let i = 0; i < 9; i++) {
    const s = 3.6 + r() * 3;
    const x = 6 + r() * (w - 12 - s);
    const y = 6 + r() * (h - 12 - s);
    towns.push(<g key={i}><rect x={f(x)} y={f(y)} width={f(s)} height={f(s)} /><rect x={f(x + 0.7)} y={f(y + 0.7)} width={f(s - 1.4)} height={f(s - 1.4)} strokeWidth={0.18} /></g>);
  }
  parts.push(<g key="towns" fill="none" stroke={o.hot} strokeWidth={0.4} opacity={0.9}>{towns}</g>);
  // 地名：直排兩字，大小不一；三成加框、兩成橙色
  const labels: ReactNode[] = [];
  const font = { fontFamily: SERIF, fontWeight: 600, textAnchor: 'middle', dominantBaseline: 'central' } as const;
  for (let i = 0; i < 84; i++) {
    const name = NAMES[Math.floor(r() * NAMES.length)] ?? '';
    const s = 2.1 + r() ** 2 * 1.8;
    const x = 3 + r() * (w - 6);
    const y = 3 + r() * (h - 3 - s * 2.2);
    const hot = r() < 0.2;
    const framed = r() < 0.3;
    labels.push(
      <g key={i} fill={hot ? o.hot : o.label}>
        {framed && <rect x={f(x - s * 0.62)} y={f(y - s * 0.62)} width={f(s * 1.24)} height={f(s * 2.3)} fill="none" stroke={o.hot} strokeWidth={0.22} />}
        {[...name].map((ch, k) => <text key={k} x={f(x)} y={f(y + k * s * 1.05)} fontSize={f(s)} {...font}>{ch}</text>)}
      </g>,
    );
  }
  parts.push(<g key="labels" opacity={0.85}>{labels}</g>);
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

/**
 * 石刻長卷：一道橫過版面的巨石山岩，金線描上下輪廓（上緣雙線）、層理與裂紋，
 * 石面上散落十來個空心刻字（取《千字文》字），石腳幾道地平線與草叢。
 */
/** 書稿自己的字（書名、副書名、關鍵詞）裡的漢字，去掉重複；不足 4 字回到千字文。 */
function bookHan(c: Ctx): string[] {
  const src = [c.t.title, c.t.subtitle, ...c.t.keywords].join('');
  const han = Array.from(new Set(Array.from(src).filter((ch) => /\p{Script=Han}/u.test(ch))));
  return han.length >= 4 ? han : Array.from(QIANZI);
}

function stoneOutline(c: Ctx, m: Mapper, b: Box, tone: string, seed: number): ReactNode {
  const r = rand(seed);
  const pool = bookHan(c);
  const { w, h } = b;
  const N = 48;
  const top: [number, number][] = [];
  const bot: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const x = -4 + (i / N) * (w + 8);
    const t = i / N;
    top.push([x, h * (0.34 - 0.22 * Math.sin(t * Math.PI * 1.1 + 0.3)) + (r() - 0.5) * 4 + (i % 4 === 0 ? -r() * 5 : 0)]);
    bot.push([x, h * (0.8 + 0.08 * Math.sin(t * 5 + 1)) + (r() - 0.5) * 2.4]);
  }
  const line = (p: [number, number][]) => 'M' + p.map(([x, y]) => `${f(x)} ${f(y)}`).join('L');
  // 層理：上下輪廓之間幾道順著石勢的細線
  const strata: ReactNode[] = [];
  for (let k = 1; k < 5; k++) {
    const q = k / 5;
    const pts = top.map(([x, y], i) => [x, y + (bot[i]![1] - y) * q + (r() - 0.5) * 2] as [number, number]).filter((_, i) => i % 2 === 0);
    const from = Math.floor(r() * 6);
    strata.push(<path key={k} d={line(pts.slice(from, pts.length - Math.floor(r() * 6)))} />);
  }
  const cracks: ReactNode[] = [];
  for (let i = 0; i < 12; i++) {
    const j = 2 + Math.floor(r() * (N - 4));
    let [x, y] = top[j]!;
    const d = [`M${f(x)} ${f(y)}`];
    const end = bot[j]![1];
    while (y < end - 4) {
      x += (r() - 0.5) * 6;
      y += 3 + r() * 6;
      d.push(`L${f(x)} ${f(Math.min(y, end))}`);
    }
    cracks.push(<path key={i} d={d.join('')} />);
  }
  // 空心刻字：分三列散在石面
  const chars: ReactNode[] = [];
  const font = { fontFamily: MAOBI, textAnchor: 'middle', dominantBaseline: 'central' } as const;
  for (let i = 0; i < 16; i++) {
    const t = (i + 0.5 + (r() - 0.5) * 0.6) / 16;
    const j = Math.min(N, Math.round(t * N));
    const x = top[j]![0];
    const y0 = top[j]![1];
    const y1 = bot[j]![1];
    const s = 6 + r() * 6;
    const y = y0 + s * 0.7 + r() * Math.max(0, y1 - y0 - s * 1.6);
    chars.push(<text key={i} x={f(x)} y={f(y)} fontSize={f(s)} transform={`rotate(${f((r() - 0.5) * 10)} ${f(x)} ${f(y)})`} {...font}>{pool[i % pool.length]}</text>);
  }
  const grass: ReactNode[] = [];
  for (let i = 0; i < 14; i++) {
    const j = Math.floor(r() * N);
    const [gx, gy] = bot[j]!;
    grass.push(<path key={i} d={`M${f(gx)} ${f(gy)}q-0.8 -2.4 -2.2 -3.2M${f(gx)} ${f(gy)}q0.2 -2.8 0.6 -3.8M${f(gx)} ${f(gy)}q1 -2 2.4 -2.6`} />);
  }
  const ground: ReactNode[] = [];
  for (let k = 0; k < 3; k++) ground.push(<path key={k} d={ridge(w, h, h * (0.88 + k * 0.04), [[w * 0.2, 2, w * 0.1], [w * 0.75, 3, w * 0.12]], 31 + k, false)} />);
  return svgBox(m, b, 'stone', (
    <g stroke={tone} fill="none" strokeLinejoin="round">
      <path d={line(top)} strokeWidth={0.55} />
      <path d={line(top)} strokeWidth={0.22} transform="translate(0 1.6)" opacity={0.8} />
      <path d={line(bot)} strokeWidth={0.4} />
      <g strokeWidth={0.2} opacity={0.75}>{strata}</g>
      <g strokeWidth={0.28} opacity={0.85}>{cracks}</g>
      <g strokeWidth={0.28} opacity={0.9}>{chars}</g>
      <g strokeWidth={0.25}>{ground}</g>
      <g strokeWidth={0.22} opacity={0.8} strokeLinecap="round">{grass}</g>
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
  const r = rand(seed * 7 + 3);
  // 披麻皴：山脊下一簇簇順坡的細短線
  const tex: ReactNode[] = [];
  for (let k = 0; k < 4; k++) {
    const base = h * (0.3 + k * 0.17);
    for (let i = 0; i < 16; i++) {
      const x = r() * w;
      const y = base - 2 - r() * 10;
      const len = 2.5 + r() * 3.5;
      const lean = (r() - 0.5) * 2.4;
      tex.push(<path key={`${k}-${i}`} d={`M${f(x)} ${f(y)}q${f(lean * 0.6)} ${f(len * 0.5)} ${f(lean)} ${f(len)}`} />);
    }
  }
  parts.push(<g key="tex" strokeWidth={0.16} opacity={0.8} strokeLinecap="round">{tex}</g>);
  // 松樹：主幹加三層橫枝的針葉團
  const pine = (x: number, y: number, s: number, k: string) => {
    const d = [`M${f(x)} ${f(y)}q${f(s * 0.08)} ${f(-s * 0.5)} ${f(-s * 0.04)} ${f(-s)}`];
    for (let i = 0; i < 3; i++) {
      const yy = y - s * (0.45 + i * 0.22);
      const ww = s * (0.42 - i * 0.1);
      d.push(`M${f(x - ww)} ${f(yy)}Q${f(x)} ${f(yy - s * 0.14)} ${f(x + ww)} ${f(yy)}`);
      d.push(`M${f(x - ww * 0.7)} ${f(yy + s * 0.04)}h${f(ww * 1.4)}`);
    }
    return <path key={k} d={d.join('')} strokeWidth={0.3} />;
  };
  parts.push(pine(w * 0.1, h * 0.31, 9, 't1'), pine(w * 0.15, h * 0.32, 6, 't2'), pine(w * 0.78, h * 0.49, 7, 't3'), pine(w * 0.47, h * 0.65, 6, 't4'));
  // 雲頭：幾朵卷雲，三道弧收成一個小卷
  const cloud = (x: number, y: number, s: number, k: string) => (
    <path key={k} d={`M${f(x - s * 2)} ${f(y)}Q${f(x - s * 1.6)} ${f(y - s)} ${f(x - s * 0.8)} ${f(y - s * 0.4)}Q${f(x - s * 0.2)} ${f(y - s * 1.4)} ${f(x + s * 0.6)} ${f(y - s * 0.5)}Q${f(x + s * 1.6)} ${f(y - s * 0.9)} ${f(x + s * 1.8)} ${f(y)}Z M${f(x + s * 0.6)} ${f(y - s * 0.5)}q${f(-s * 0.5)} ${f(s * 0.35)} ${f(-s * 0.1)} ${f(s * 0.5)}`} strokeWidth={0.3} />
  );
  parts.push(cloud(w * 0.45, h * 0.16, 3.2, 'c1'), cloud(w * 0.82, h * 0.36, 2.6, 'c2'), cloud(w * 0.12, h * 0.52, 2.4, 'c3'));
  // 飛鳥：一行小人字
  const birds: string[] = [];
  for (let i = 0; i < 5; i++) {
    const bx = w * 0.56 + i * 3.4 + r() * 1.2;
    const by = h * 0.1 + i * 1.1 + r() * 0.8;
    birds.push(`M${f(bx - 1)} ${f(by - 0.4)}q0.5 0.1 1 0.5q0.5 -0.4 1 -0.5`);
  }
  parts.push(<path key="birds" d={birds.join('')} strokeWidth={0.25} />);
  return svgBox(m, FULL, 'scape', <g stroke={tone} fill="none">{parts}</g>, { el: 'deco:landscape', bleed: ALL });
}

/** 帆船：三大一小四艘帆船（船身、桅杆、帶橫骨的硬帆、索具與旗），可填色成設色帆船；底下幾道浪紋。 */
function junks(m: Mapper, b: Box, tone: string, fill?: Fill, hide?: boolean): ReactNode {
  const { w, h } = MOTIF;
  const ship = (x: number, y: number, s: number, k: string) => {
    const hull = `M${f(x - s)} ${f(y - s * 0.12)}Q${f(x)} ${f(y + s * 0.32)} ${f(x + s * 1.05)} ${f(y - s * 0.22)}L${f(x + s * 0.8)} ${f(y - s * 0.05)}L${f(x - s * 0.8)} ${f(y - s * 0.02)}Z`;
    const sail = (mx: number, top: number, sw: number, sk: string) => {
      const ribs: ReactNode[] = [];
      for (let i = 1; i < 8; i++) ribs.push(<line key={i} x1={f(mx - sw * 0.52)} y1={f(top + (i * (y - s * 0.12 - top)) / 8)} x2={f(mx + sw * 0.52)} y2={f(top + (i * (y - s * 0.12 - top)) / 8 - 0.4)} />);
      return (
        <g key={sk}>
          <line x1={f(mx)} y1={f(top - s * 0.08)} x2={f(mx)} y2={f(y)} strokeWidth={0.4} />
          <path d={`M${f(mx - sw * 0.5)} ${f(top)}L${f(mx + sw * 0.5)} ${f(top - 0.6)}L${f(mx + sw * 0.55)} ${f(y - s * 0.12)}L${f(mx - sw * 0.55)} ${f(y - s * 0.12)}Z`} strokeWidth={0.45} fill={fill?.sail ?? 'none'} />
          <g strokeWidth={0.22}>{ribs}</g>
        </g>
      );
    };
    const mTop = y - s * 1.2 - s * 0.08;
    const mx = x + s * 0.3;
    const planks = [0.08, 0.16].map((q) => `M${f(x - s * 0.88)} ${f(y - s * 0.04 + s * q * 0.4)}Q${f(x)} ${f(y + s * q)} ${f(x + s * 0.92)} ${f(y - s * 0.14 + s * q * 0.4)}`);
    return (
      <g key={k}>
        <path d={hull} strokeWidth={0.55} fill={fill?.hull ?? 'none'} />
        <path d={planks.join('')} strokeWidth={0.2} />
        <path d={`M${f(x - s * 0.98)} ${f(y - s * 0.12)}v${f(-s * 0.22)}h${f(s * 0.32)}v${f(s * 0.2)}M${f(x - s * 0.92)} ${f(y - s * 0.24)}h${f(s * 0.2)}`} strokeWidth={0.3} />
        {sail(x - s * 0.35, y - s * 0.95, s * 0.5, 'a')}
        {sail(mx, y - s * 1.2, s * 0.6, 'b')}
        {sail(x + s * 0.86, y - s * 0.55, s * 0.26, 'c')}
        <path d={`M${f(mx)} ${f(mTop)}L${f(x + s * 1.05)} ${f(y - s * 0.22)}M${f(mx)} ${f(mTop)}L${f(x - s)} ${f(y - s * 0.14)}M${f(x - s * 0.35)} ${f(y - s * 1.03)}L${f(x - s * 0.9)} ${f(y - s * 0.12)}`} strokeWidth={0.16} opacity={0.85} />
        <path d={`M${f(mx)} ${f(mTop)}l${f(s * 0.22)} ${f(s * 0.05)}l${f(-s * 0.1)} ${f(s * 0.05)}l${f(s * 0.12)} ${f(s * 0.05)}L${f(mx)} ${f(mTop + s * 0.12)}`} strokeWidth={0.25} />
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
      <g opacity={0.6}>{ship(w * 0.42, h * 0.5, 5, 's4')}</g>
      {waves}
    </g>
  ), { el: 'deco:ships', hide, ...MOTIF_FIT });
}

/** 水岸的細波紋（城樓的護城河、亭台下的溪水）。 */
function ripples(w: number, y0: number, n: number, k0: number): ReactNode[] {
  const out: ReactNode[] = [];
  for (let k = 0; k < n; k++) {
    const y = y0 + k * 3;
    const pts: string[] = [];
    for (let x = 0; x <= w; x += 3) pts.push(`${f(x)} ${f(y + Math.sin(x * 0.5 + k + k0) * 0.7)}`);
    out.push(<path key={`rp${k}`} d={'M' + pts.join('L')} strokeWidth={0.25} />);
  }
  return out;
}

/** 起翹的屋頂：簷口兩端上揚，填深色；cx 為中線，w 為簷寬，top 為屋脊高度，eave 為簷口高度。 */
function roof(cx: number, w: number, top: number, eave: number, fill: string, k: string): ReactNode {
  const l = cx - w / 2;
  const r = cx + w / 2;
  const rw = w * 0.36;
  const d = `M${f(l)} ${f(eave - 1.4)}Q${f(l + w * 0.12)} ${f(eave - 0.2)} ${f(l + w * 0.2)} ${f(eave - 1.6)}L${f(cx - rw / 2)} ${f(top)}L${f(cx + rw / 2)} ${f(top)}L${f(r - w * 0.2)} ${f(eave - 1.6)}Q${f(r - w * 0.12)} ${f(eave - 0.2)} ${f(r)} ${f(eave - 1.4)}Q${f(r - w * 0.1)} ${f(eave + 0.6)} ${f(r - w * 0.16)} ${f(eave + 0.4)}L${f(l + w * 0.16)} ${f(eave + 0.4)}Q${f(l + w * 0.1)} ${f(eave + 0.6)} ${f(l)} ${f(eave - 1.4)}Z`;
  return (
    <g key={k}>
      <path d={d} strokeWidth={0.4} fill={fill} />
      <path d={`M${f(cx - rw / 2 - 1)} ${f(top)}h${f(rw + 2)}M${f(cx - rw / 2 - 1)} ${f(top)}l-0.4 -1.2M${f(cx + rw / 2 + 1)} ${f(top)}l0.4 -1.2`} strokeWidth={0.45} />
    </g>
  );
}

/** 一層樓身：淺色牆面，等距立柱，上下兩道枋。 */
function storey(x: number, y: number, w: number, h: number, cols: number, fill: string, k: string): ReactNode {
  const posts: ReactNode[] = [];
  for (let i = 0; i <= cols; i++) posts.push(<line key={i} x1={f(x + (i * w) / cols)} y1={f(y)} x2={f(x + (i * w) / cols)} y2={f(y + h)} strokeWidth={0.35} />);
  return (
    <g key={k}>
      <rect x={f(x)} y={f(y)} width={f(w)} height={f(h)} strokeWidth={0.4} fill={fill} />
      {posts}
      <path d={`M${f(x)} ${f(y + 1.2)}h${f(w)}M${f(x)} ${f(y + h - 1)}h${f(w)}`} strokeWidth={0.22} />
    </g>
  );
}

/** 城樓：雉堞城牆與磚縫，圓拱城門，牆上重簷城樓與兩座角樓，旗幟，牆下護城河。 */
function cityGate(m: Mapper, b: Box, tone: string, fill: Fill, hide: boolean): ReactNode {
  const { w } = MOTIF;
  const top = 40;
  const base = 60;
  const bricks: ReactNode[] = [];
  for (let row = 0, y = top + 4; y < base; row++, y += 4) {
    bricks.push(<line key={`h${row}`} x1={12} y1={f(y)} x2={124} y2={f(y)} strokeWidth={0.15} />);
    for (let x = 14 + (row % 2) * 4; x < 124; x += 8) if (x < 58 || x > 78) bricks.push(<line key={`v${row}-${x}`} x1={x} y1={f(y)} x2={x} y2={f(y + 4)} strokeWidth={0.15} />);
  }
  const merlons: ReactNode[] = [];
  for (let x = 12; x < 124; x += 4.4) merlons.push(<rect key={x} x={f(x)} y={f(top - 2.6)} width={2.6} height={2.6} strokeWidth={0.25} fill={fill.sail} />);
  const corner = (cx: number, k: string) => (
    <g key={k}>
      {storey(cx - 6, 29, 12, 9, 3, fill.sail, `${k}s`)}
      {roof(cx, 20, 24, 30, fill.hull, `${k}r`)}
    </g>
  );
  return svgBox(m, b, 'gate', (
    <g stroke={tone} fill="none">
      <path d={`M12 ${top}L10 ${base}H126L124 ${top}Z`} strokeWidth={0.5} fill={fill.sail} />
      {merlons}
      <g opacity={0.7}>{bricks}</g>
      <path d={`M59 ${base}V51A9 9 0 0 1 77 51V${base}Z`} strokeWidth={0.5} fill={fill.hull} />
      <path d={`M57 ${base}V51A11 11 0 0 1 79 51V${base}`} strokeWidth={0.3} />
      {storey(48, 26, 40, 11, 7, fill.sail, 'lo')}
      <path d={`M44 ${top - 2.6}h48`} strokeWidth={0.4} />
      {roof(68, 58, 19, 27, fill.hull, 'r1')}
      {storey(54, 11, 28, 9, 5, fill.sail, 'up')}
      {roof(68, 44, 3, 12, fill.hull, 'r2')}
      {corner(20, 'cl')}
      {corner(116, 'cr')}
      <line x1={36} y1={top - 2.6} x2={36} y2={20} strokeWidth={0.35} />
      <path d="M36 20q4 1 7 0.2q-2 2.2 0 4.6q-3.5 0.8 -7 -0.4Z" strokeWidth={0.3} fill={fill.hull} />
      <line x1={100} y1={top - 2.6} x2={100} y2={22} strokeWidth={0.35} />
      <path d="M100 22q4 1 7 0.2q-2 2.2 0 4.6q-3.5 0.8 -7 -0.4Z" strokeWidth={0.3} fill={fill.hull} />
      {ripples(w, 63, 3, 2)}
    </g>
  ), { el: 'deco:gate', hide, ...MOTIF_FIT });
}

/** 駝隊：沙丘起伏，四峰雙峰駝負貨相連而行，牽駝人在前，遠方一輪落日。 */
function caravan(m: Mapper, b: Box, tone: string, fill: Fill, hide: boolean): ReactNode {
  const { w } = MOTIF;
  // 一隻朝右走的駱駝，(x, y) 為後蹄著地處，s 為比例；身長約 16s，高約 15s
  const camel = (x: number, y: number, s: number, k: string) => {
    const P = (px: number, py: number) => `${f(x + px * s)} ${f(y + py * s)}`;
    const body = `M${P(0, -7)}Q${P(0, -9.2)} ${P(2, -9.6)}Q${P(3.6, -13.4)} ${P(5.2, -10.2)}Q${P(6.8, -13.8)} ${P(8.4, -10.2)}Q${P(9.8, -9.8)} ${P(10.8, -9.2)}L${P(13, -14)}Q${P(13.6, -15.8)} ${P(15.2, -15.2)}L${P(16.3, -14.4)}Q${P(15, -13.8)} ${P(14.2, -13.4)}L${P(11.8, -7.4)}Q${P(10.4, -5.8)} ${P(8.4, -5.9)}L${P(2, -6)}Q${P(0, -6)} ${P(0, -7)}Z`;
    const legs = `M${P(1.6, -6)}L${P(1.2, -3)}L${P(1.5, 0)}M${P(3, -6)}L${P(3.4, -3)}L${P(3.8, 0)}M${P(8, -6)}L${P(7.6, -3)}L${P(7.9, 0)}M${P(9.6, -6.4)}L${P(10, -3)}L${P(10.6, 0)}`;
    return (
      <g key={k}>
        <path d={body} strokeWidth={0.45} fill={fill.sail} />
        <path d={legs} strokeWidth={0.55 * Math.min(1, s)} />
        <path d={`M${P(0.1, -8)}q${f(-0.9 * s)} ${f(1.6 * s)} ${f(-0.5 * s)} ${f(3.4 * s)}`} strokeWidth={0.3} />
        <path d={`M${P(3.2, -10.6)}L${P(7.6, -10.6)}L${P(8.2, -7.2)}L${P(2.6, -7.2)}Z`} strokeWidth={0.3} fill={fill.hull} />
        <path d={`M${P(3, -8.8)}h${f(5.4 * s)}M${P(5.4, -10.6)}v${f(3.4 * s)}`} strokeWidth={0.2} stroke={fill.sail} />
        <circle cx={f(x + 15 * s)} cy={f(y - 14.8 * s)} r={f(0.25 * s)} fill={tone} strokeWidth={0} />
      </g>
    );
  };
  const herd: [number, number, number][] = [[6, 59, 1.45], [34, 57, 1.4], [62, 55, 1.35], [90, 53.5, 1.3]];
  const rope = herd.slice(1).map(([x, y], i) => {
    const [px, py, ps] = herd[i]!;
    return `M${f(px + 15.4 * ps)} ${f(py - 14 * ps)}Q${f((px + 15.4 * ps + x) / 2)} ${f(Math.max(py - 9 * ps, y - 5))} ${f(x + 0.2)} ${f(y - 8 * (herd[i + 1]![2]))}`;
  }).join('');
  const guide = (x: number, y: number) => (
    <g key="guide">
      <circle cx={f(x)} cy={f(y - 15)} r={1.4} strokeWidth={0.35} fill={fill.hull} />
      <path d={`M${f(x - 2.2)} ${f(y - 13.6)}Q${f(x)} ${f(y - 15.8)} ${f(x + 2.2)} ${f(y - 13.6)}`} strokeWidth={0.35} />
      <path d={`M${f(x - 1.4)} ${f(y - 13.4)}L${f(x - 2.6)} ${f(y - 4)}H${f(x + 2.4)}L${f(x + 1.4)} ${f(y - 13.4)}Z`} strokeWidth={0.35} fill={fill.sail} />
      <path d={`M${f(x - 1.2)} ${f(y - 4)}l-0.6 4M${f(x + 1)} ${f(y - 4)}l1.2 4M${f(x + 1.6)} ${f(y - 12)}l3.2 3.4M${f(x + 4.8)} ${f(y - 18)}V${f(y)}`} strokeWidth={0.35} />
    </g>
  );
  const sand: ReactNode[] = [];
  for (let k = 0; k < 3; k++) sand.push(<path key={k} d={`M${f(-2)} ${f(63 + k * 2.6)}Q${f(w * 0.3)} ${f(60 + k * 2.6)} ${f(w * 0.55)} ${f(63.5 + k * 2.6)}T${f(w + 2)} ${f(62 + k * 2.6)}`} strokeWidth={0.22} />);
  const lx = herd[3]![0] + 15.4 * herd[3]![2] + 8;
  return svgBox(m, b, 'caravan', (
    <g stroke={tone} fill="none">
      <circle cx={112} cy={12} r={7} strokeWidth={0.35} opacity={0.75} />
      <path d="M96 12h-10M128 12h8M100 16h-16" strokeWidth={0.2} opacity={0.6} />
      <path d={`M-2 46Q18 34 40 42T84 36T138 40`} strokeWidth={0.3} opacity={0.55} />
      <path d={`M-2 61Q30 52 58 56T104 52T138 50`} strokeWidth={0.4} />
      <path d={rope} strokeWidth={0.22} />
      {herd.map(([x, y, s], i) => camel(x, y, s, `c${i}`))}
      {guide(lx, 52.5)}
      {sand}
    </g>
  ), { el: 'deco:caravan', hide, ...MOTIF_FIT });
}

/** 山水亭台：遠山，溪上六角亭與欄杆，左側一株橫枝古松，右側拱橋，水紋。 */
function pavilion(m: Mapper, b: Box, tone: string, fill: Fill, hide: boolean): ReactNode {
  const { w } = MOTIF;
  // 古松：橫向的扁平松針叢，上緣是一排小弧，弧頂畫出放射的松針；樹幹是收窄的深色塊，枝幹橫伸
  const needles: ReactNode[] = [];
  const clump = (cx: number, cy: number, rx: number, k: string) => {
    const n = Math.max(3, Math.round(rx / 2.4));
    const step = (rx * 2) / n;
    let d = `M${f(cx - rx)} ${f(cy)}`;
    for (let i = 0; i < n; i++) d += `Q${f(cx - rx + step * (i + 0.5))} ${f(cy - rx * 0.75)} ${f(cx - rx + step * (i + 1))} ${f(cy)}`;
    d += `Q${f(cx)} ${f(cy + rx * 0.42)} ${f(cx - rx)} ${f(cy)}Z`;
    needles.push(<path key={k} d={d} strokeWidth={0.3} fill={fill.hull} />);
    for (let i = 0; i < n; i++) {
      const px = cx - rx + step * (i + 0.5);
      const py = cy - rx * 0.34;
      for (let a = -2; a <= 2; a++) needles.push(<line key={`${k}${i}${a}`} x1={f(px)} y1={f(py)} x2={f(px + a * step * 0.18)} y2={f(py - step * 0.4)} strokeWidth={0.18} />);
    }
  };
  clump(14, 24, 9, 'n1');
  clump(33, 17, 8, 'n2');
  clump(44, 27, 6.5, 'n3');
  clump(20, 35, 6, 'n4');
  const rails: ReactNode[] = [];
  for (let x = 52; x <= 84; x += 2.6) rails.push(<line key={x} x1={f(x)} y1={45.5} x2={f(x)} y2={50} strokeWidth={0.2} />);
  return svgBox(m, b, 'pavilion', (
    <g stroke={tone} fill="none">
      <g opacity={0.5} strokeWidth={0.3}>
        <path d="M60 40L72 22L78 28L88 12L98 26L104 22L116 38" />
        <path d="M84 20l2 6M90 18l1 5M100 28l-2 4" strokeWidth={0.2} />
      </g>
      <path d="M21 60Q20 50 23.5 40Q27 30 33 18L35 18.6Q30 30 27 40Q24.5 50 26 60Z" strokeWidth={0.35} fill={fill.hull} />
      <path d="M24 40Q18 36 14 25M26 33Q36 30 44 28M28 30Q26 26 21 35M30 25Q33 21 34 18" strokeWidth={0.8} />
      <path d="M22.5 52q1.5 -1 2.6 0.4M23.5 45q1.4 -0.8 2.4 0.4" strokeWidth={0.2} stroke={fill.sail} />
      {needles}
      <path d="M2 62Q4 54 10 55Q14 50 20 56Q24 54 30 62Z" strokeWidth={0.4} fill={fill.sail} />
      <path d="M8 58q3 -1 5 1M16 58q2 -1 4 1" strokeWidth={0.2} />
      <path d="M48 56Q50 52 56 53Q64 50 76 52Q84 51 88 56Z" strokeWidth={0.4} fill={fill.sail} />
      <rect x={50} y={50} width={36} height={3} strokeWidth={0.4} fill={fill.sail} />
      <path d="M50 45.5H86" strokeWidth={0.35} />
      {rails}
      {[56, 64, 72, 80].map((x) => <line key={x} x1={x} y1={34} x2={x} y2={50} strokeWidth={0.5} />)}
      <path d="M53 36.5H83" strokeWidth={0.3} />
      {roof(68, 48, 22, 35, fill.hull, 'pr')}
      <path d="M68 22V15" strokeWidth={0.4} />
      <circle cx={68} cy={14} r={1} strokeWidth={0.3} fill={fill.hull} />
      <path d="M94 60Q112 44 132 60" strokeWidth={0.5} />
      <path d="M100 60Q112 51 126 60" strokeWidth={0.35} />
      <path d="M95 57.5Q112 42.5 131 57.5" strokeWidth={0.25} />
      {[100, 106, 112, 118, 124].map((x) => <line key={x} x1={x} y1={f(52.2 + Math.abs(x - 112) * 0.22)} x2={x} y2={f(49.5 + Math.abs(x - 112) * 0.22)} strokeWidth={0.2} />)}
      {ripples(w, 61, 3, 1)}
    </g>
  ), { el: 'deco:pavilion', hide, ...MOTIF_FIT });
}

type Motif = 'ships' | 'gate' | 'caravan' | 'pavilion';

/**
 * 海帆變局下方的圖案隨書而定：書名、副書名或關鍵詞提到海船用帆船（「海上絲路」也算海），
 * 絲路西域用駝隊，城闕宮室用城樓，山水園林用亭台；都沒有就用帆船。
 */
const MOTIF_WORDS: [Motif, RegExp][] = [
  ['ships', /海|船|帆|航|港|洋|漕|舟/],
  ['caravan', /絲路|丝路|西域|駝|驼|沙漠|大漠|邊塞|边塞|敦煌|河西|商隊|商队|胡商/],
  ['gate', /城|京|宮|宫|闕|阙|樓|楼|關|关|帝都|王朝/],
  ['pavilion', /山水|園|园|亭|林泉|隱|隐|江南|詩|诗/],
];

function motifOf(c: Ctx): Motif {
  const src = [c.t.title, c.t.subtitle, ...c.t.keywords].join(' ');
  return MOTIF_WORDS.find(([, re]) => re.test(src))?.[0] ?? 'ships';
}

/** 四種可換的下方圖案疊在同一框裡，只顯示一種；其他預設隱藏，可在專業編輯打開。 */
function bottomMotifs(c: Ctx, m: Mapper, b: Box, tone: string, fill: Fill): ReactNode[] {
  const on = motifOf(c);
  return [
    junks(m, b, tone, fill, on !== 'ships'),
    cityGate(m, b, tone, fill, on !== 'gate'),
    caravan(m, b, tone, fill, on !== 'caravan'),
    pavilion(m, b, tone, fill, on !== 'pavilion'),
  ];
}

/**
 * 敦煌卷草紋：一條起伏的主藤橫過色帶，每個波峰向內捲出一圈漸收的渦卷，藤上點兩片葉、渦心一顆小花苞。
 * 全是程式算的細線，不取自任何壁畫圖檔。
 */
function juancao(m: Mapper, b: Box, tone: string, opacity: number, key: string): ReactNode {
  const { w, h } = b;
  const mid = h / 2;
  const A = h * 0.26;
  const P = h * 3;
  const stem: string[] = [];
  for (let x = 0; x <= w + 0.01; x += 0.6) stem.push(`${x === 0 ? 'M' : 'L'}${f(x)} ${f(mid - A * Math.sin((2 * Math.PI * x) / P))}`);
  const curls: ReactNode[] = [];
  for (let k = 0; P / 4 + (k * P) / 2 < w + P / 2; k++) {
    const xp = P / 4 + (k * P) / 2;
    const up = k % 2 === 0;
    const yp = mid + (up ? -A : A);
    const cx = xp + P * 0.17;
    const cy = mid + (up ? -A * 0.15 : A * 0.15);
    const R = h * 0.27;
    const pts: string[] = [];
    const a0 = Math.atan2(yp - cy, xp - cx);
    const turns = 1.55;
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const a = a0 + (up ? 1 : -1) * t * turns * 2 * Math.PI;
      const r = R * (1 - 0.82 * t);
      pts.push(`${i === 0 ? 'M' : 'L'}${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`);
    }
    const lx = xp - P * 0.14;
    const ly = mid - A * Math.sin((2 * Math.PI * lx) / P);
    const dir = up ? -1 : 1;
    const leaf = (sx: number, sy: number, ex: number, ey: number) => `M${f(sx)} ${f(sy)}Q${f((sx + ex) / 2 - (ey - sy) * 0.45)} ${f((sy + ey) / 2 + (ex - sx) * 0.45)} ${f(ex)} ${f(ey)}Q${f((sx + ex) / 2 + (ey - sy) * 0.45)} ${f((sy + ey) / 2 - (ex - sx) * 0.45)} ${f(sx)} ${f(sy)}Z`;
    curls.push(
      <g key={k}>
        <path d={pts.join('')} fill="none" />
        <path d={leaf(lx, ly, lx - h * 0.16, ly + dir * h * 0.3) + leaf(lx + h * 0.04, ly, lx + h * 0.22, ly + dir * h * 0.26)} strokeWidth={0.22} fill={tone} fillOpacity={0.25} />
        <circle cx={f(cx)} cy={f(cy)} r={f(h * 0.045)} fill={tone} stroke="none" />
      </g>,
    );
  }
  return svgBox(m, b, key, (
    <g stroke={tone} strokeWidth={0.32} fill="none" strokeLinecap="round" opacity={opacity}>
      <line x1={0} y1={0.25} x2={w} y2={0.25} strokeWidth={0.22} />
      <line x1={0} y1={h - 0.25} x2={w} y2={h - 0.25} strokeWidth={0.22} />
      <path d={stem.join('')} strokeWidth={0.42} />
      {curls}
    </g>
  ), { el: 'deco:vine', bleed: { l: true, r: true } });
}

/** 敦煌聯珠紋：上下兩道細線夾一列圓珠，珠內一點，珠間一顆小方勝。 */
function lianzhu(m: Mapper, b: Box, tone: string, opacity: number, key: string): ReactNode {
  const { w, h } = b;
  const r = (h - 1.4) / 2;
  const step = r * 2 + r * 0.9;
  const beads: ReactNode[] = [];
  for (let x = r + 0.4, i = 0; x < w; x += step, i++) {
    beads.push(<circle key={'b' + i} cx={f(x)} cy={f(h / 2)} r={f(r)} />);
    beads.push(<circle key={'d' + i} cx={f(x)} cy={f(h / 2)} r={f(r * 0.28)} fill={tone} stroke="none" />);
    const dx = x + step / 2;
    const d = r * 0.32;
    beads.push(<path key={'s' + i} d={`M${f(dx)} ${f(h / 2 - d)}L${f(dx + d)} ${f(h / 2)}L${f(dx)} ${f(h / 2 + d)}L${f(dx - d)} ${f(h / 2)}Z`} fill={tone} stroke="none" />);
  }
  return svgBox(m, b, key, (
    <g stroke={tone} strokeWidth={0.28} fill="none" opacity={opacity}>
      <line x1={0} y1={0.2} x2={w} y2={0.2} />
      <line x1={0} y1={h - 0.2} x2={w} y2={h - 0.2} />
      {beads}
    </g>
  ), { el: 'deco:pearl', bleed: { l: true, r: true } });
}

/**
 * 裂帛：面紙從右上撕到左緣，左上一片完整的面紙，撕口外露出底下一層紙：
 * 底紙上有界行與淡墨《千字文》字行（上半），下半透出館藏古畫。撕口一道淺色紙纖維與一道陰影。
 */
function tornReveal(c: Ctx, m: Mapper, under: string, fiber: string, seed: number): ReactNode {
  const r = rand(seed);
  const { w, h } = FULL;
  const pts: [number, number][] = [];
  const n = 40;
  const a: [number, number] = [w * 0.58, -4];
  const z: [number, number] = [-4, h * 0.7];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const bow = Math.sin(t * Math.PI) * 18;
    pts.push([a[0] + (z[0] - a[0]) * t - bow * 0.4 + (r() - 0.5) * 4, a[1] + (z[1] - a[1]) * t + bow * 0.6 + (r() - 0.5) * 4 + (i % 3 === 0 ? (r() - 0.5) * 5 : 0)]);
  }
  const edge = 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L');
  const sheet = edge + `L-8 -8Z`;
  const rest = edge + `L-8 ${f(h + 8)}L${f(w + 8)} ${f(h + 8)}L${f(w + 8)} -8Z`;
  const id = `${c.uid}-jtorn`;
  const cols: ReactNode[] = [];
  const text: ReactNode[] = [];
  const font = { fontFamily: SERIF, fontWeight: 500, textAnchor: 'middle', dominantBaseline: 'central' } as const;
  let k = 0;
  for (let x = w - 8; x > 0; x -= 11) {
    cols.push(<line key={x} x1={f(x)} y1={-4} x2={f(x)} y2={f(h * 0.62)} />);
    const s = 4.4;
    const n2 = 5 + Math.floor(r() * 8);
    for (let i = 0; i < n2; i++) text.push(<text key={`${x}-${i}`} x={f(x - 5.5)} y={f(8 + i * s * 1.15)} fontSize={s} {...font}>{QIANZI[k++ % QIANZI.length]}</text>);
  }
  const paper = svgBox(m, FULL, 'torn', (
    <>
      <defs><clipPath id={id}><path d={rest} /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        <rect x={-8} y={-8} width={w + 16} height={h + 16} fill={under} opacity={0.35} />
        <g stroke={fiber} strokeWidth={0.2} opacity={0.28}>{cols}</g>
        <g fill={fiber} opacity={0.13}>{text}</g>
        <path d={edge} fill="none" stroke="#000" strokeWidth={2.4} opacity={0.16} transform="translate(1.2 1.6)" />
      </g>
      <path d={sheet} fill={m.tone('paper')} />
    </>
  ), { el: 'deco:torn', bleed: ALL });
  // 撕口的纖維線獨立成一個元素：壓凹、燙金只取這道裂口，不會把整片面紙與底紙一起做進版
  const tear = svgBox(m, FULL, 'tear', (
    <g fill="none" stroke={fiber} strokeLinejoin="round">
      <path d={edge} strokeWidth={0.8} opacity={0.75} />
      <path d={edge} strokeWidth={0.25} opacity={0.45} transform="translate(-0.6 -0.9)" />
    </g>
  ), { el: 'deco:tear', bleed: ALL });
  return [paper, tear];
}

/* ───────── 版式 ───────── */

/**
 * J1 青布影字（人物傳記）：深青藍布面，左上叢書名，宋體書名橫排在左側中段，作者在下，出版社在左下；
 * 書名放大成淡淡的行書影字直排鋪在右半，天頭一抹淡墨山水。
 */
export const jYingzi: LayoutSpec = {
  id: 'j-yingzi', zh: '布面影字', note: '深青藍布面，宋體書名橫排在左，行書影字直排鋪右半',
  art: [{ box: { x: 60, y: 0, w: 116, h: 70 }, bleed: { t: true, r: true }, mineral: 'qing', opacity: 0.55, fade: 'xy' }],
  mark: { box: { x: 20, y: 24, w: 46, h: 6 }, text: '#dfe9f4' },
  text: { box: { x: 20, y: 84, w: 84, h: 112 }, align: 'left', valign: 'top', order: ['title', 'subtitle', 'authors'], titleLines: 4 },
  press: { x: 20, y: 228, w: 80, align: 'left', s: 5.5, pt: 7 },
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 600, titleSize: 40, gapTitle: 5, gapSub: 4, subSize: 10, subTracking: 0.12, authorSize: 10, authorTracking: 0.2 },
  decor: (c, m) => [
    cloth(c, m, '#0c1c2e', 0.16, 3),
    bigColumn(c, m, { x: 106, y: 66, w: 54, h: 162 }, 'ghost', { tone: '#cfe2f5', opacity: 0.2, font: MASA, weight: 400, el: 'deco:ghost', maxPer: 4, side: 'right' }),
    juancao(m, { x: 0, y: 212, w: 176, h: 8 }, '#d6bf86', 0.6, 'vine'),
  ],
  spineBand: 'mute',
};

/**
 * J2 輿圖題字（歷史地理）：亮綠紙面滿版密排古地圖（雙線寬河、支流、方城、直排小地名），
 * 金黃毛筆大字書名一欄直排居中偏左，副書名小字直排在書名左上，作者兩行直排在右，左上一方小印。
 */
export const jYutu: LayoutSpec = {
  id: 'j-yutu', zh: '輿圖題字', note: '綠底密排古地圖，金黃毛筆大字一欄直排，作者直排在右',
  shapes: [{ kind: 'rect', box: { x: 18, y: 20, w: 8, h: 8 }, tone: '#b8322a' }],
  glyph: { mode: 'cols', box: { x: 52, y: 34, w: 34, h: 176 }, scale: 1, maxLines: 1, min: 9, gap: 0.08, align: 'center', valign: 'top', tone: 'accent', fallback: { x: 40, y: 34, w: 64, h: 176 } },
  text: { box: { x: 36, y: 36, w: 12, h: 120 }, align: 'right', valign: 'top', dir: 'v', order: ['subtitle'], byline: { box: { x: 118, y: 40, w: 26, h: 120 }, align: 'right', valign: 'top', dir: 'v' } },
  press: { x: 18, y: 230, w: 140, align: 'center', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'bakudai', titleWeight: 400, titleSize: 76, gapTitle: 4, gapSub: 6, subSize: 10, subTracking: 0.2, authorSize: 10.5, authorTracking: 0.3 },
  decor: (c, m) => oldMap(c, m, { line: m.tone('mute'), band: '#5cb867', label: m.tone('mute'), hot: '#e8902e', seed: 11 }),
  spineBand: 'mute',
};

/**
 * J3 石刻金線（考古、邊疆）：深藍紙面滿版淺藍乾筆刷痕，中段一道橫過版面的金線石刻長卷，石面散落空心刻字；
 * 金色毛筆書名兩行橫排在左上，副書名一行小字在書名上方，作者直排在書名右側。
 */
export const jShike: LayoutSpec = {
  id: 'j-shike', zh: '石刻金線', note: '深藍刷痕底，橫過版面的金線石刻長卷，金色毛筆書名在左上',
  art: [{ box: { x: 0, y: 96, w: 176, h: 96 }, bleed: { l: true, r: true }, mineral: 'lu', opacity: 0.32, fade: 'xy' }],
  glyph: { mode: 'rows', box: { x: 22, y: 42, w: 70, h: 52 }, scale: 1, maxLines: 2, min: 9, gap: 0.06, align: 'left', valign: 'top', tone: 'accent', fallback: { x: 22, y: 42, w: 120, h: 52 } },
  text: { box: { x: 22, y: 30, w: 70, h: 10 }, align: 'center', valign: 'top', order: ['subtitle'], byline: { box: { x: 98, y: 44, w: 12, h: 52 }, align: 'left', valign: 'top', dir: 'v' } },
  press: { x: 18, y: 230, w: 140, align: 'center', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'bakudai', titleWeight: 400, titleSize: 64, gapTitle: 4, gapSub: 4, subSize: 12, subTracking: 0.3, authorSize: 10, authorTracking: 0.3 },
  decor: (c, m) => [
    dryBrush(m, m.tone('mute'), 23),
    stoneOutline(c, m, { x: 0, y: 96, w: 176, h: 110 }, m.tone('accent'), 5),
    lianzhu(m, { x: 0, y: 214, w: 176, h: 4.2 }, m.tone('accent'), 0.75, 'pearl'),
  ],
  spineBand: 'accent',
};

/**
 * J4 海帆變局（斷代史）：寶藍紙面滿版淡線山水，天際一抹淡墨長卷；金色毛筆書名兩行橫排、第二行往右錯開，
 * 副書名直排在書名左下，作者直排在右；下方一列設色帆船，出版社在底部置中。
 */
export const jBianju: LayoutSpec = {
  id: 'j-bianju', zh: '海帆變局', note: '寶藍淡線山水，金色書名兩行錯落橫排，下方設色帆船（可換城樓、駝隊、山水亭台）',
  art: [{ box: { x: 0, y: 118, w: 176, h: 70 }, bleed: { l: true, r: true }, mineral: 'qing', multiply: true, opacity: 0.6, fade: 'xy' }],
  glyph: { mode: 'rows', box: { x: 22, y: 40, w: 100, h: 66 }, scale: 1, maxLines: 2, minLines: 2, stagger: 1, min: 9, gap: 0.08, align: 'left', valign: 'top', tone: 'accent', fallback: { x: 22, y: 40, w: 100, h: 90 } },
  // 副書名直排在書名左下；框留兩欄寬、往下到底部紋帶，長副書名在 32 開也排得下（下方圖案因此靠右）
  text: { box: { x: 22, y: 108, w: 14, h: 100 }, align: 'left', valign: 'top', dir: 'v', order: ['subtitle'], byline: { box: { x: 130, y: 44, w: 14, h: 80 }, align: 'left', valign: 'top', dir: 'v' } },
  press: { x: 18, y: 230, w: 140, align: 'center', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'bakudai', titleWeight: 400, titleSize: 64, gapTitle: 4, gapSub: 6, subSize: 10, subTracking: 0.2, authorSize: 10.5, authorTracking: 0.3 },
  decor: (c, m) => [
    lineScape(m, m.tone('mute'), 51),
    ...bottomMotifs(c, m, { x: 38, y: 140, w: 120, h: 70 }, m.tone('accent'), { hull: '#3b2716', sail: '#efe4c6' }),
    juancao(m, { x: 0, y: 214, w: 176, h: 8 }, m.tone('accent'), 0.65, 'vine'),
  ],
  spineBand: 'accent',
};

/**
 * J5 拓字巨書（帝王傳記）：橘黃布面，書名放大成銀白拓片巨字直排佔左半，字裡有剝落斑點；
 * 小宋體書名與作者橫排在右上，出版社在底部置中。
 */
export const jTazi: LayoutSpec = {
  id: 'j-tazi', zh: '拓字巨書', note: '橘黃布面，銀白拓片巨字直排佔左半，小書名在右上',
  text: { box: { x: 92, y: 34, w: 64, h: 100 }, align: 'right', valign: 'top', order: ['title', 'subtitle', 'authors'], titleLines: 4 },
  press: { x: 18, y: 230, w: 140, align: 'center', s: 5.5, pt: 7 },
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 700, titleSize: 26, gapTitle: 4, gapSub: 4, subSize: 9.5, subTracking: 0.1, authorSize: 9.5, authorTracking: 0.2 },
  decor: (c, m) => [
    cloth(c, m, m.tone('ink'), 0.1, 7),
    bigColumn(c, m, { x: 18, y: 32, w: 52, h: 188 }, 'rubbing', { tone: '#ece6da', opacity: 0.95, font: MAOBI, weight: 400, el: 'deco:rubbing', maxPer: 4, side: 'left', rub: m.tone('paper'), seed: 13 }),
  ],
  spineBand: 'accent',
};

/**
 * J6 裂帛分題（亂世史）：朱紅面紙從右上撕到左緣，撕口外露出底紙的界行、淡墨字行與古畫；
 * 反白毛筆書名一分為二，前半在左上、後半在右中，金色副書名直排在後半左下，作者直排在左緣。
 */
export const jLiebo: LayoutSpec = {
  id: 'j-liebo', zh: '裂帛分題', note: '朱紅面紙右上撕到左緣，露出底紙字行與古畫，反白毛筆書名分題',
  art: [{ box: { x: 0, y: 140, w: 176, h: 110 }, bleed: { l: true, r: true, b: true }, multiply: true, mineral: 'zhu', opacity: 0.5, fade: 'y' }],
  glyph: { mode: 'split', box: { x: 34, y: 26, w: 124, h: 116 }, dir: 'v', scale: 1, min: 9, fallback: { x: 112, y: 26, w: 46, h: 180 } },
  text: { box: { x: 76, y: 142, w: 30, h: 80 }, align: 'right', valign: 'top', dir: 'v', order: ['subtitle'], byline: { box: { x: 18, y: 28, w: 12, h: 72 }, align: 'left', valign: 'top', dir: 'v' } },
  press: { x: 112, y: 230, w: 46, align: 'right', s: 5.5, pt: 7 },
  type: { ...BASE, titleFont: 'bakudai', titleWeight: 400, titleSize: 120, gapTitle: 4, gapSub: 6, subSize: 20, subTracking: 0.12, authorSize: 10, authorTracking: 0.3 },
  decor: (c, m) => tornReveal(c, m, m.tone('mute'), '#fbefdc', 19),
  spineBand: 'mute',
};

/**
 * J7 篆印巨字（人物傳記）：赭黃布面，書名放大成素白宋體巨字直排佔左半；
 * 小宋體書名與作者橫排在右上，出版社在底部置中。與 J5 同一套排法、換字體與底色，一套兩本並排時成對。
 */
export const jZhuanyin: LayoutSpec = {
  id: 'j-zhuanyin', zh: '素白巨字', note: '赭黃布面，素白宋體巨字直排佔左半，小書名在右上',
  text: { box: { x: 92, y: 34, w: 64, h: 100 }, align: 'right', valign: 'top', order: ['title', 'subtitle', 'authors'], titleLines: 4 },
  press: { x: 18, y: 230, w: 140, align: 'center', s: 5.5, pt: 7 },
  spine: { font: 'serif' },
  type: { ...BASE, titleFont: 'chironsung', titleWeight: 700, titleSize: 26, gapTitle: 4, gapSub: 4, subSize: 9.5, subTracking: 0.1, authorSize: 9.5, authorTracking: 0.2 },
  decor: (c, m) => [
    cloth(c, m, m.tone('ink'), 0.12, 17),
    bigColumn(c, m, { x: 16, y: 30, w: 60, h: 192 }, 'stamp', { tone: '#fbf8f0', opacity: 0.97, font: SERIF, weight: 400, el: 'deco:stamp', maxPer: 4, side: 'left' }),
  ],
  spineBand: 'accent',
};
