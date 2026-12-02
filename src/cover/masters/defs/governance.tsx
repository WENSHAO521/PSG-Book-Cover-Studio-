import { img } from '../artworks';
import { AuthorText, B, Fit, Pinyin, Plate, Press, rng, StdBack, StdFlapB, StdFlapF, StdSpine, TitleText } from '../kit';
import type { Ctx, MasterDef } from '../types';

/* ---------- 09 經世：12 欄可見網格＋制度方塊 ---------- */

function grid12(c: Ctx, x0: number, w: number) {
  const { H } = c.g;
  const m = 12;
  const cw = (w - 2 * m) / 12;
  const rh = (H - 2 * m) / 16;
  const out = [];
  for (let i = 0; i <= 12; i++) out.push(<line key={'v' + i} x1={x0 + m + i * cw} x2={x0 + m + i * cw} y1={m} y2={H - m} stroke={c.p.mute} strokeWidth={0.12} />);
  for (let j = 0; j <= 16; j++) out.push(<line key={'h' + j} x1={x0 + m} x2={x0 + w - m} y1={m + j * rh} y2={m + j * rh} stroke={c.p.mute} strokeWidth={0.12} />);
  return { out, cw, rh, m };
}

const BLOCKS: [number, number, number, number, 'ink' | 'accent'][] = [
  [7, 8, 2, 2, 'ink'], [9, 8, 1, 1, 'accent'], [9, 9, 3, 1, 'ink'], [6, 10, 3, 2, 'accent'], [9, 11, 2, 3, 'ink'], [7, 12, 2, 1, 'ink'], [11, 12, 1, 2, 'accent'], [4, 13, 3, 1, 'ink'], [7, 14, 1, 1, 'accent'],
];

export const jingshi: MasterDef = {
  id: 'pcm-jingshi', no: 9, zh: '經世', en: 'Statecraft', series: 'governance',
  pal: { paper: '#eeece6', ink: '#1c2430', accent: '#b33a2b', mute: '#bdb7aa' },
  refs: ['D09', 'W03', 'D03'],
  base: (c) => {
    const { W, H, S, x } = c.g;
    const f = grid12(c, x.front, W);
    const bk = grid12(c, x.back, W);
    const rh = (H - 24) / 16;
    return (
      <>
        {f.out}
        {bk.out}
        {Array.from({ length: 17 }, (_, j) => <line key={j} x1={x.spine} x2={x.spine + S} y1={12 + j * rh} y2={12 + j * rh} stroke={c.p.mute} strokeWidth={0.12} />)}
        {BLOCKS.map(([i, j, w, h, col], k) => <rect key={k} x={x.front + f.m + i * f.cw} y={f.m + j * f.rh} width={w * f.cw} height={h * f.rh} fill={c.p[col]} />)}
        {BLOCKS.slice(0, 4).map(([i, j, w, h, col], k) => <rect key={'b' + k} x={x.back + bk.m + (11 - i - w + 1) * bk.cw} y={bk.m + (j + 4) * bk.rh} width={w * bk.cw} height={h * bk.rh} fill={c.p[col]} opacity={0.35} />)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const cw = (W - 24) / 12;
    const rh = (H - 24) / 16;
    return (
      <>
        <Fit x={12 + 1.5} y={12 + 1.5} w={6 * cw - 3} h={3 * rh - 2} max={28} min={12} lines={3} font="sans" weight={900} color={c.p.ink} lh={1.12} field="title"><TitleText c={c} /></Fit>
        <Fit x={12 + 1.5} y={12 + 3 * rh + 1} w={6 * cw - 3} h={rh * 1 - 1} max={8.5} min={6} lines={2} font="sans" color={c.p.ink} lh={1.35} field="subtitle">{c.t.subtitle}</Fit>
        <Pinyin c={c} x={12 + 1.5} y={12 + 4 * rh + 1} w={6 * cw - 3} h={rh - 1.5} font="sans" color={c.p.ink} max={6} />
        <Fit x={12 + 1.5} y={12 + 14 * rh + 1.5} w={7 * cw} h={rh - 2} max={8.5} min={6} lines={2} font="sans" weight={600} color={c.p.ink} place="end" field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={12 + 1.5} y={12 + 15 * rh + (rh - 6) / 2} w={W - 27} s={6} layout="rowR" color={c.p.ink} size={6.6} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ clear: true, x: 12 + 1.5, w: (c.g.W - 24) / 2 - 3, y: 12 + 1.5, font: 'sans', size: 7.8, foot: { x: 13.5, w: c.g.W - 27 } }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 900 }} />,
};

/* ---------- 10 治道：資訊帶＋皮拉奈西《萬神殿》版畫 ---------- */

const PANTHEON = 348799;
const GOLD = '#b89a5e';

export const zhidao: MasterDef = {
  id: 'pcm-zhidao', no: 10, zh: '治道', en: 'Governance', series: 'governance',
  pal: { paper: '#f1efe9', ink: '#1b2a3a', accent: '#efe6cf', mute: '#7d8995' },
  refs: ['W03', 'D15', 'E10'], art: ['met-348799'],
  htmlBase: (c) => {
    const { H, b, total } = c.g;
    return (
      <>
        <B x={-b} y={-b} w={total + 2 * b} h={H * 0.3 + b} style={{ background: c.p.ink }} />
        <B x={-b} y={H * 0.3} w={total + 2 * b} h={1.6} style={{ background: GOLD }} />
      </>
    );
  },
  htmlDeco: (c) => {
    const { W, H, b, x } = c.g;
    const y = H * 0.38;
    return (
      <>
        <Plate id="main" src={img(PANTHEON)} x={x.front} y={y} w={W + b} h={H - y + b} pos="50% 30%" style={{ mixBlendMode: 'multiply' }} />
        <B x={x.front} y={y} w={W + b} h={0.5} style={{ background: c.p.ink }} />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Pinyin c={c} x={16} y={10} w={W - 32} h={8} font="sans" color={GOLD} max={6} join />
        <Fit x={16} y={20} w={W - 32} h={H * 0.3 - 36} max={30} min={13} lines={3} font="sans" weight={700} color={c.p.accent} lh={1.15} place="end" field="title"><TitleText c={c} /></Fit>
        <Fit x={16} y={H * 0.3 - 14} w={W - 32} h={11} max={9} min={6.5} lines={2} font="sans" color={c.p.accent} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={16} y={H * 0.3 + 3} w={W - 32} h={7} max={9.5} min={6.5} lines={1} font="sans" weight={600} color={c.p.ink} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={16} y={H * 0.3 + 11.5} w={W - 32} s={6} color={c.p.ink} size={6.6} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 40, y: c.g.H * 0.3 + 10, font: 'sans', size: 7.8, box: { background: 'rgba(241,239,233,.88)', padding: '3mm' } }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', logoColor: c.p.ink }} />,
  flapF: (c) => <StdFlapF c={c} o={{ font: 'sans', top: c.g.H * 0.3 + 8 }} />,
  flapB: (c) => <StdFlapB c={c} o={{ font: 'sans', top: c.g.H * 0.3 + 8 }} />,
};

/* ---------- 11 衡策：38% 縱切＋德布勒因《正義》版畫 ---------- */

const JUSTICE = 423841;

export const hengce: MasterDef = {
  id: 'pcm-hengce', no: 11, zh: '衡策', en: 'Policy Balance', series: 'governance',
  pal: { paper: '#efe8dc', ink: '#4a1f24', accent: '#c9a45c', mute: '#d9cdb8' },
  refs: ['D03', 'W06', 'D13'], art: ['met-423841'],
  spineBg: (c) => c.p.ink,
  htmlBase: (c) => {
    const { W, H, b, x } = c.g;
    const pw = W * 0.62 - 20;
    const ph = pw * (1400 / 1132);
    const px = x.front + W * 0.38 + 10;
    const py = (H - ph) / 2 - 6;
    return (
      <>
        <B x={x.back + W * 0.62} y={-b} w={W * 0.38 * 2 + c.g.S} h={H + 2 * b} style={{ background: c.p.ink }} />
        <B x={px - 2.4} y={py - 2.4} w={pw + 4.8} h={ph + 4.8} style={{ border: `0.35mm solid ${c.p.ink}` }} />
        <B x={px} y={py + ph + 6} w={pw} h={0.5} style={{ background: c.p.accent }} />
      </>
    );
  },
  htmlDeco: (c) => {
    const { W, H, x } = c.g;
    const pw = W * 0.62 - 20;
    const ph = pw * (1400 / 1132);
    return <Plate id="main" src={img(JUSTICE)} x={x.front + W * 0.38 + 10} y={(H - ph) / 2 - 6} w={pw} h={ph} style={{ mixBlendMode: 'multiply' }} />;
  },
  front: (c) => {
    const { W, H } = c.g;
    const lw = W * 0.38;
    // 精裝書殼：靠書脊一側讓出書槽
    const l = 10 + (c.g.hinge ?? 0);
    return (
      <>
        <Pinyin c={c} x={l} y={14} w={lw - 8 - l} h={H * 0.4 - 20} font="sans" color={c.p.accent} max={6} lines={6} />
        <Fit x={l} y={H * 0.4} w={lw - 6 - l} h={H * 0.34} max={26} min={11} lines={6} font="sans" weight={700} color={c.p.paper} lh={1.15} place="end" field="title"><TitleText c={c} /></Fit>
        <Fit x={l} y={H * 0.76} w={lw - 6 - l} h={H * 0.24 - 24} max={8} min={6} lines={5} font="sans" color={c.p.mute} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={l} y={H - 21} w={lw - 6 - l} h={10} max={8} min={5.5} lines={3} font="sans" weight={600} color={c.p.accent} place="end" field="authors"><AuthorText c={c} max={3} /></Fit>
        <Press c={c} x={lw + 10} y={H - 21} w={W - lw - 22} s={7} layout="rowR" color={c.p.ink} size={6.6} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 16, w: c.g.W * 0.62 - 26, font: 'sans', size: 7.8, code: 'bl', logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', color: c.p.paper, logoColor: c.p.paper, red: false }} />,
};

/* ---------- 12 鼎新：遞增旋轉的方塊 ---------- */

export const dingxin: MasterDef = {
  id: 'pcm-dingxin', no: 12, zh: '鼎新', en: 'Transformation', series: 'governance',
  pal: { paper: '#f3f0ea', ink: '#121212', accent: '#1f5fbf', mute: '#c7d3e6' },
  refs: ['D03', 'W13', 'D04'],
  deco: (c) => {
    const { W, H, S, x } = c.g;
    // 起點在封底右上，經書脊下段進入封面左下，再往封面右上展開
    const pts: [number, number][] = [
      [x.back + W * 0.55, H * 0.2], [x.back + W * 0.8, H * 0.45], [x.spine + S / 2, H * 0.72],
      [x.front + W * 0.16, H * 0.74], [x.front + W * 0.36, H * 0.54], [x.front + W * 0.62, H * 0.3], [x.front + W * 0.86, H * 0.08],
    ];
    const n = 15;
    const items = [];
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * (pts.length - 1);
      const k = Math.min(pts.length - 2, Math.floor(t));
      const f = t - k;
      const px = pts[k]![0] + (pts[k + 1]![0] - pts[k]![0]) * f;
      const py = pts[k]![1] + (pts[k + 1]![1] - pts[k]![1]) * f;
      const s = 3 + Math.pow(i / (n - 1), 1.9) * 62;
      const fill = i % 3 === 2 ? c.p.accent : i % 3 === 1 ? c.p.mute : 'none';
      items.push(<rect key={i} x={px - s / 2} y={py - s / 2} width={s} height={s} transform={`rotate(${i * 4} ${px} ${py})`} fill={fill} stroke={c.p.ink} strokeWidth={0.3} fillOpacity={0.9} />);
    }
    return <g>{items}</g>;
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Pinyin c={c} x={W * 0.3} y={H * 0.62 - 13} w={W * 0.7 - 14} h={10} font="sans" align="right" place="end" color={c.p.ink} max={6} />
        <Fit x={W * 0.3} y={H * 0.62} w={W * 0.7 - 14} h={H * 0.22} max={30} min={12} lines={4} font="sans" weight={800} color={c.p.ink} lh={1.12} align="right" place="end" field="title"><TitleText c={c} /></Fit>
        <Fit x={W * 0.3} y={H * 0.85} w={W * 0.7 - 14} h={H * 0.15 - 19} max={8.5} min={6} lines={2} font="sans" color={c.p.ink} align="right" lh={1.35} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={W * 0.42} y={H - 18} w={W * 0.58 - 14} h={8} max={8.5} min={6} lines={2} font="sans" weight={600} color={c.p.accent} align="right" place="end" field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={14} y={H - 21} w={W * 0.42 - 18} s={7} color={c.p.ink} size={6.2} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ clear: true, x: 18, w: c.g.W * 0.5, y: c.g.H * 0.48, font: 'sans', size: 7.6, head: false, foot: { x: 18, w: c.g.W - 36 } }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 800 }} />,
};

/* ---------- 13 宏規：規劃圖＋實色模組 ---------- */

function planMap(c: Ctx) {
  const { H, b, total } = c.g;
  const items = [];
  const centers: [number, number, number][] = [
    [c.g.x.front + c.g.W * 0.3, H * 0.62, 1], [c.g.x.back + c.g.W * 0.35, H * 0.35, 2], [c.g.x.spine, H * 0.85, 3], [c.g.x.front + c.g.W * 0.9, H * 0.2, 4],
  ];
  for (const [cx, cy, seed] of centers) {
    const r = rng(seed * 97);
    const ph = [r() * 6, r() * 6, r() * 6];
    for (let k = 1; k <= 14; k++) {
      const R = k * 6.5;
      let d = '';
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const rr = R * (1 + 0.12 * Math.sin(3 * a + ph[0]!) + 0.07 * Math.sin(5 * a + ph[1]!) + 0.05 * Math.sin(2 * a + ph[2]! + k * 0.2));
        d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(2) + ',' + (cy + rr * 0.8 * Math.sin(a)).toFixed(2);
      }
      items.push(<path key={seed + '-' + k} d={d} fill="none" stroke={c.p.mute} strokeWidth={k % 5 === 0 ? 0.3 : 0.12} />);
    }
  }
  const roads = [
    `M${-b},${H * 0.55} C${total * 0.2},${H * 0.45} ${total * 0.35},${H * 0.8} ${total * 0.55},${H * 0.7} S${total * 0.85},${H * 0.4} ${total + b},${H * 0.5}`,
    `M${total * 0.62},${-b} L${total * 0.58},${H * 0.4} L${total * 0.66},${H + b}`,
    `M${total * 0.25},${-b} C${total * 0.3},${H * 0.3} ${total * 0.2},${H * 0.6} ${total * 0.28},${H + b}`,
  ];
  roads.forEach((d, i) => {
    items.push(<path key={'r' + i} d={d} fill="none" stroke={c.p.paper} strokeWidth={2.4} />);
    items.push(<path key={'rr' + i} d={d} fill="none" stroke={c.p.ink} strokeWidth={0.25} />);
  });
  const fx = c.g.x.front;
  items.push(
    <g key="scale" stroke={c.p.ink} strokeWidth={0.25} fill={c.p.ink}>
      {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={fx + 14 + i * 8} y={H - 30} width={8} height={1.4} fill={i % 2 ? c.p.paper : c.p.ink} />)}
      <text x={fx + 14} y={H - 32} fontSize={2.3} stroke="none" fontFamily="'IBM Plex Mono', monospace">0{'\u3000'}{'\u3000'}{'\u3000'}{'\u3000'}{'\u3000'}{'\u3000'}{'\u3000'}{'\u3000'} 2 km</text>
      <path d={`M${fx + 66},${H - 26} l3,-9 l3,9 l-3,-2.5 z`} />
      <text x={fx + 69} y={H - 37} fontSize={2.6} stroke="none" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace">N</text>
    </g>,
  );
  return items;
}

export const honggui: MasterDef = {
  id: 'pcm-honggui', no: 13, zh: '宏規', en: 'Grand Design', series: 'governance',
  pal: { paper: '#e9ede6', ink: '#20302a', accent: '#2b4c3f', mute: '#8fa89a' },
  refs: ['D09', 'D13', 'E10'],
  spineBg: (c) => c.p.accent,
  spineBand: (c) => c.p.mute,
  base: (c) => <rect x={c.g.x.spine + 3} y={-c.g.b} width={c.g.S - 6} height={c.g.H + 2 * c.g.b} fill={c.p.accent} />,
  deco: (c) => <g>{planMap(c)}</g>,
  front: (c) => {
    const { W } = c.g;
    const x0 = W * 0.38;
    const bw = W * 0.62 - 12;
    const iw = bw - 12;
    return (
      <>
        <B x={x0} y={22} w={bw} h={86} style={{ background: c.p.accent }} />
        <Pinyin c={c} x={x0 + 6} y={27} w={iw} h={8} font="sans" color={c.p.mute} max={6} />
        <Fit x={x0 + 6} y={36} w={iw} h={34} max={22} min={11} lines={4} font="sans" weight={700} color="#f2f4ef" lh={1.18} field="title"><TitleText c={c} /></Fit>
        <Fit x={x0 + 6} y={72} w={iw} h={14} max={8} min={6} lines={3} font="sans" color="#d6dfd8" lh={1.45} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={x0 + 6} y={89} w={iw} h={14} max={8.5} min={6} lines={3} font="sans" weight={600} color="#f2f4ef" place="end" field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={x0} y={c.g.H - 22} w={bw} s={7} layout="rowR" color={c.p.ink} size={6.8} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ clear: true, x: 16, y: 22, w: c.g.W * 0.62, color: '#eef2ec', info: c.p.ink, font: 'sans', size: 7.8, box: { background: c.p.accent, padding: '6mm' }, foot: { x: 16, w: c.g.W - 32 } }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', color: '#f2f4ef', logoColor: '#f2f4ef', red: false }} />,
};

/* ---------- 14 守正：四條全寬細線 ---------- */

const LINES14 = [0.2, 0.42, 0.64, 0.82];
export const shouzheng: MasterDef = {
  id: 'pcm-shouzheng', no: 14, zh: '守正', en: 'Principles', series: 'governance',
  pal: { paper: '#1b2440', ink: '#eef0f3', accent: '#c8a964', mute: '#8d97ad' },
  refs: ['D11', 'W01', 'D05'],
  base: (c) => (
    <>
      {LINES14.map((k) => <line key={k} x1={-c.g.b} x2={c.g.total + c.g.b} y1={c.g.H * k} y2={c.g.H * k} stroke={c.p.accent} strokeWidth={0.3} />)}
    </>
  ),
  front: (c) => {
    const { W, H } = c.g;
    const y0 = H * 0.42;
    const y1 = H * 0.64;
    return (
      <>
        <Pinyin c={c} x={18} y={y0 - 12} w={W - 36} h={9} color={c.p.mute} place="end" max={6.5} />
        <Fit x={18} y={y0 + 4} w={W - 36} h={(y1 - y0) * 0.66} max={24} min={11} lines={4} weight={600} color={c.p.ink} lh={1.2} place="center" field="title"><TitleText c={c} /></Fit>
        <Fit x={18} y={y0 + 4 + (y1 - y0) * 0.66} w={W - 36} h={(y1 - y0) * 0.34 - 6} max={10} min={7} lines={2} color={c.p.mute} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={18} y={H * 0.82 + 4} w={W - 36} h={9} max={9} min={6.5} lines={2} color={c.p.ink} tracking={0.1} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={18} y={H - 19} w={W - 36} s={6} color={c.p.accent} red={false} size={7} tracking={0.3} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 40, y: c.g.H * 0.42 + 5, color: c.p.ink, head: false, size: 7.8, clear: true }} />,
  spine: (c) => <StdSpine c={c} o={{ color: c.p.ink, logoColor: c.p.accent, red: false }} />,
};

/* ---------- 15 鴻策：四段模組＋箭頭 ---------- */

const BANDS15 = [0.2, 0.35, 0.15, 0.2, 0.1];
/** 封底：整面紙色，左緣一條直立的色帶欄（同封面五段比例），右上一枚上升箭頭；內容提要排在乾淨的紙面上 */
function hongceBack(c: Ctx, fills: string[]) {
  const { W, H, b, x, F } = c.g;
  const x0 = x.back - (F > 0 ? 0 : b);
  const col = 14;
  let y = 0;
  return (
    <>
      <rect x={x0} y={-b} width={x.back + W - x0} height={H + 2 * b} fill={c.p.paper} />
      {BANDS15.map((k, i) => {
        const top = i === 0 ? -b : y;
        const h = k * H + (i === 0 || i === 4 ? b : 0);
        y += k * H;
        return <rect key={'c' + i} x={x0} y={top} width={x.back + col - x0} height={h} fill={fills[i]} />;
      })}
      <g stroke={c.p.accent} strokeWidth={0.6} fill="none" strokeLinecap="round">
        <line x1={x.back + W - 52} y1={30} x2={x.back + W - 20} y2={12} />
        <path d={`M${x.back + W - 20},12 l-5.4,0.4 M${x.back + W - 20},12 l-2.2,4.9`} />
      </g>
    </>
  );
}
export const hongce: MasterDef = {
  id: 'pcm-hongce', no: 15, zh: '鴻策', en: 'Strategy', series: 'governance',
  pal: { paper: '#e6e1d6', ink: '#141414', accent: '#c4552e', mute: '#213b5c' },
  refs: ['W03', 'D04', 'W13'],
  spineBg: (c) => c.p.mute,
  base: (c) => {
    const { H, b, total } = c.g;
    const fills = [c.p.paper, c.p.mute, c.p.accent, '#d6cfbf', c.p.ink];
    let y = 0;
    return (
      <>
        {BANDS15.map((k, i) => {
          const top = i === 0 ? -b : y;
          const h = k * H + (i === 0 || i === 4 ? b : 0);
          y += k * H;
          return <rect key={i} x={-b} y={top} width={total + 2 * b} height={h} fill={fills[i]} />;
        })}
        {hongceBack(c, fills)}
      </>
    );
  },
  deco: (c) => {
    const { H, x, W } = c.g;
    const arrows = [];
    const marks = [0.2, 0.55, 0.7, 0.9];
    // 封底另有設計（hongceBack），散落的箭頭只留在封面
    for (const fx of [x.front]) {
      for (let i = 0; i < marks.length; i++) {
        const y = H * marks[i]!;
        const ax = fx + W * (0.2 + 0.18 * i);
        arrows.push(
          <g key={fx + '-' + i} stroke={i === 1 ? c.p.paper : c.p.ink} strokeWidth={0.4} fill="none">
            <line x1={ax} y1={y + 9} x2={ax + 16} y2={y - 9} />
            <path d={`M${ax + 16},${y - 9} l-4.2,0.8 M${ax + 16},${y - 9} l-0.8,4.2`} />
          </g>,
        );
      }
    }
    return <>{arrows}</>;
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Pinyin c={c} x={16} y={14} w={W - 32} h={H * 0.2 - 18} font="sans" color={c.p.ink} place="end" max={6.5} />
        <Fit x={16} y={H * 0.2 + 7} w={W - 32} h={H * 0.35 - 24} max={30} min={12} lines={4} font="sans" weight={800} color="#f3efe6" lh={1.12} field="title"><TitleText c={c} /></Fit>
        <Fit x={16} y={H * 0.55 - 15} w={W - 32} h={11} max={9} min={6.5} lines={2} font="sans" color="#d3d9e2" lh={1.35} field="subtitle">{c.t.subtitle}</Fit>
        <Press c={c} x={16} y={H * 0.7 + 4} w={W - 32} s={6} color={c.p.ink} size={6.6} font="sans" />
        <Fit x={16} y={H * 0.9 + 3} w={W - 32} h={H * 0.1 - 6} max={9} min={6} lines={2} font="sans" weight={600} color="#f3efe6" place="center" field="authors"><AuthorText c={c} /></Fit>
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 28, w: c.g.W - 46, y: 36, font: 'sans', size: 9, quote: true, color: c.p.ink, foot: { x: 28, w: c.g.W - 46 } }} />,
  flapF: (c) => <StdFlapF c={c} o={{ font: 'sans', top: 16, box: { background: c.p.paper, padding: '2mm' } }} />,
  flapB: (c) => <StdFlapB c={c} o={{ font: 'sans', top: 16, box: { background: c.p.paper, padding: '2mm' } }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 800, color: '#f3efe6', logoColor: '#f3efe6', red: false, volColor: '#f3efe6' }} />,
};
